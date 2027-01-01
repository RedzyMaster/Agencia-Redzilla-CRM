/**
 * Ajustes, de punta a punta contra la base de pruebas: invitar con permisos, cancelar y reenviar invitaciones
 * (solo propietario y administrador, solo de su cuenta) y el conteo de contactos por etiqueta.
 */
import { sinCodigoDeInvitacion } from './sin-codigo.js';
import { createHash } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { InboxService } from '../src/modules/inbox/inbox.service.js';
import { RoutingService } from '../src/modules/routing/routing.service.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';

interface Session { token: string; accountId: string }

describe('Ajustes: invitaciones y etiquetas', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let dueno: Session;
  let gerente: Session;
  let ajeno: Session;
  const marca = Date.now();
  // La cuenta de la demo ya está llena: mientras dura la prueba usa un plan propio con cupo.
  const plan = `Prueba ajustes ${marca}`;
  let planAnterior: string;
  const correo = (n: string) => `ajustes-${n}-${marca}@example.co`;

  const http = () => request(app.getHttpServer());
  async function login(email: string): Promise<Session> {
    const res = await http().post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    const token = res.body.accessToken as string;
    const yo = await http().get('/api/auth/me').set('authorization', `Bearer ${token}`).expect(200);
    return { token, accountId: (yo.body.accounts ?? yo.body.memberships)[0].accountId ?? (yo.body.accounts ?? yo.body.memberships)[0].id };
  }
  const como = (s: Session, m: 'get' | 'post' | 'patch' | 'delete', ruta: string) => http()[m](`/api${ruta}`).set('authorization', `Bearer ${s.token}`).set('x-account-id', s.accountId);
  const invitar = (s: Session, body: Record<string, unknown>) => como(s, 'post', '/members/invite').send(body);
  const pendientes = async (email: string) => ((await como(dueno, 'get', '/members').expect(200)).body.invitations as { id: string; email: string; canManageTemplates: boolean; canSendBroadcasts: boolean }[]).filter((i) => i.email === email);
  const tokenDe = (url: string) => url.split('/').pop()!;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    sinCodigoDeInvitacion(app);
    prisma = moduleRef.get(PrismaService);
    dueno = await login('daniel@redzilla.co');
    gerente = await login('gerente@redzilla.co');
    ajeno = await login('dueno@sonrisa.co');
    await prisma.planLimit.create({ data: { plan, maxUsers: 100, maxChannels: 10, maxActiveContacts: 100000 } });
    planAnterior = (await prisma.account.findUniqueOrThrow({ where: { id: dueno.accountId } })).plan;
    await prisma.account.update({ where: { id: dueno.accountId }, data: { plan } });
  });

  afterAll(async () => {
    const usuarios = { email: { startsWith: 'ajustes-', contains: String(marca) } };
    await prisma.invitation.deleteMany({ where: usuarios });
    await prisma.membership.deleteMany({ where: { user: usuarios } });
    await prisma.refreshToken.deleteMany({ where: { user: usuarios } });
    await prisma.user.deleteMany({ where: usuarios });
    await prisma.account.update({ where: { id: dueno.accountId }, data: { plan: planAnterior } });
    await prisma.planLimit.delete({ where: { plan } });
    await app.close();
  });

  it('los permisos elegidos al invitar quedan puestos al aceptar; el observador no los recibe', async () => {
    for (const [n, role, esperado] of [['asesor', 'ADVISOR', true], ['observa', 'VIEWER', false]] as const) {
      const res = await invitar(dueno, { email: correo(n), role, canManageTemplates: true, canSendBroadcasts: true }).expect(201);
      expect((await pendientes(correo(n)))[0]).toMatchObject({ canManageTemplates: esperado, canSendBroadcasts: esperado });
      await http().post('/api/auth/invitations/accept').send({ codigo: '000000', token: tokenDe(res.body.inviteUrl), name: 'Persona Nueva', password: 'Redzy2026!nueva' }).expect((r) => expect(r.status).toBeLessThan(300));
      const miembro = await prisma.membership.findFirstOrThrow({ where: { accountId: dueno.accountId, user: { email: correo(n) } } });
      expect(miembro).toMatchObject({ role, canManageTemplates: esperado, canSendBroadcasts: esperado });
    }
  });

  it('volver a invitar deja una sola pendiente y el enlace anterior no sirve; cancelar tampoco deja entrar', async () => {
    const email = correo('dos');
    const primera = await invitar(dueno, { email, role: 'ADVISOR' }).expect(201);
    const segunda = await invitar(dueno, { email, role: 'MANAGER' }).expect(201);
    expect(await pendientes(email)).toHaveLength(1);
    await http().post('/api/auth/invitations/preview').send({ token: tokenDe(primera.body.inviteUrl) }).expect(400);

    const [{ id }] = await pendientes(email);
    // El gerente solo cancela las que hizo.
    await como(gerente, 'delete', `/members/invitations/${id}`).expect(404);
    await como(ajeno, 'delete', `/members/invitations/${id}`).expect(404);
    await como(dueno, 'delete', `/members/invitations/${id}`).expect(204);
    expect(await pendientes(email)).toHaveLength(0);
    await http().post('/api/auth/invitations/accept').send({ codigo: '000000', token: tokenDe(segunda.body.inviteUrl), name: 'No Entra', password: 'Redzy2026!nueva' }).expect(400);
    await como(dueno, 'delete', `/members/invitations/${id}`).expect(404);
    // La fila se conserva: el tope de correos por hora la sigue contando.
    expect(await prisma.invitation.count({ where: { email } })).toBe(2);
  });

  it('el gerente invita asesores, y solo cancela sus invitaciones', async () => {
    const email = correo('del-gerente');
    await invitar(gerente, { email, role: 'ADVISOR' }).expect(201);
    for (const role of ['ADMIN', 'MANAGER', 'VIEWER']) await invitar(gerente, { email: correo(`no-${role}`), role }).expect(403);
    await invitar(gerente, { email: correo('no-propio'), role: 'ADVISOR', permisos: { acciones: ['invitar'], ve: 'todos' } }).expect(403);
    const [{ id }] = await pendientes(email);
    await como(gerente, 'delete', `/members/invitations/${id}`).expect(204);
    expect(await pendientes(email)).toHaveLength(0);
  });

  it('canales por miembro: solo ve y recibe los chats de sus canales', async () => {
    const email = correo('canales');
    const uno = await prisma.channelConnection.findFirstOrThrow({ where: { accountId: dueno.accountId }, orderBy: { createdAt: 'asc' } });
    const otro = await prisma.channelConnection.create({ data: { accountId: dueno.accountId, type: 'WHATSAPP', name: 'Segunda línea', externalId: `canales-${marca}` } });
    const ajenoCanal = await prisma.channelConnection.findFirst({ where: { accountId: ajeno.accountId } });
    const persona = await prisma.person.create({ data: { accountId: dueno.accountId, name: `Canales ${marca}` } });
    const chat = (channelId: string) => prisma.conversation.create({ data: { accountId: dueno.accountId, personId: persona.id, channelId, status: 'OPEN' } });
    const [enUno, enOtro] = [await chat(uno.id), await chat(otro.id)];
    try {
      if (ajenoCanal) await invitar(dueno, { email, role: 'MANAGER', channelIds: [ajenoCanal.id] }).expect(400);
      const res = await invitar(dueno, { email, role: 'MANAGER', channelIds: [uno.id] }).expect(201);
      await http().post('/api/auth/invitations/accept').send({ token: tokenDe(res.body.inviteUrl), name: 'Con Un Canal', password: 'Redzy2026!nueva' }).expect((r) => expect(r.status).toBeLessThan(300));
      const miembro = await prisma.membership.findFirstOrThrow({ where: { accountId: dueno.accountId, user: { email } } });
      expect(miembro.channelIds).toEqual([uno.id]);
      const sesion = { accountId: dueno.accountId, token: (await http().post('/api/auth/login').send({ email, password: 'Redzy2026!nueva' }).expect(200)).body.accessToken as string };

      const lista = (await como(sesion, 'get', `/conversations?personId=${persona.id}`).expect(200)).body;
      expect((lista.items as { id: string }[]).map((c) => c.id)).toEqual([enUno.id]);
      await como(sesion, 'get', `/conversations/${enOtro.id}`).expect(404);
      // Nadie le puede pasar un chat de un canal que no ve.
      await como(dueno, 'patch', `/conversations/${enOtro.id}/assignee`).send({ userId: miembro.userId }).expect(400);
      // Quien tiene canales limitados solo reparte los suyos.
      await invitar(sesion, { email: correo('de-limitado'), role: 'ADVISOR', channelIds: [otro.id] }).expect(403);
      await invitar(sesion, { email: correo('de-limitado'), role: 'ADVISOR' }).expect(201);
      expect((await prisma.invitation.findFirstOrThrow({ where: { email: correo('de-limitado') } })).channelIds).toEqual([uno.id]);

      // Abrir el chat desde la ficha, anotar, y pedirlo para un canal de otra cuenta.
      await como(sesion, 'post', `/conversations/open`).send({ personId: persona.id, channelId: otro.id }).expect((r) => expect([403, 404]).toContain(r.status));
      if (ajenoCanal) await como(dueno, 'patch', `/members/${miembro.id}`).send({ channelIds: [ajenoCanal.id] }).expect(400);
      const nota = await prisma.message.create({ data: { accountId: dueno.accountId, conversationId: enOtro.id, direction: 'OUTBOUND', type: 'NOTE', senderType: 'USER', body: 'privada' } });
      await como(sesion, 'patch', `/conversations/${enOtro.id}/messages/${nota.id}`).send({ body: 'cambiada' }).expect(404);
      await como(sesion, 'delete', `/conversations/${enOtro.id}/messages/${nota.id}`).expect(404);

      // Ni mensajes destacados, archivos o llamadas de la otra línea en la ficha del contacto.
      await prisma.message.create({ data: { accountId: dueno.accountId, conversationId: enOtro.id, direction: 'INBOUND', type: 'TEXT', senderType: 'CONTACT', body: 'mira https://secreto.example.co', starredAt: new Date() } });
      const llamada = await prisma.call.create({ data: { accountId: dueno.accountId, channelId: otro.id, conversationId: enOtro.id, personId: persona.id, externalId: `canales-call-${marca}`, startedAt: new Date() } });
      for (const ruta of [`/contacts/${persona.id}/starred`, `/contacts/${persona.id}/media`, `/calls/persona/${persona.id}`]) {
        const visto = JSON.stringify((await como(sesion, 'get', ruta).expect(200)).body);
        expect(visto).not.toContain('secreto');
        expect(visto).not.toContain(llamada.id);
        expect(JSON.stringify((await como(dueno, 'get', ruta).expect(200)).body)).toMatch(new RegExp(`secreto|${llamada.id}`));
      }
      await como(sesion, 'post', `/calls/${llamada.id}/rechazar`).expect(404);
      await prisma.call.delete({ where: { id: llamada.id } });

      // Un cliente suyo escribe por la otra línea: el chat nuevo no se le hereda.
      await prisma.conversation.update({ where: { id: enUno.id }, data: { assigneeId: miembro.userId } });
      await prisma.conversation.delete({ where: { id: enOtro.id } });
      const llega = await app.get(InboxService).ingestInbound({ accountId: dueno.accountId, channelId: otro.id, channelType: 'WHATSAPP', externalMessageId: `canales-in-${marca}`, from: { name: persona.name, identifiers: [{ type: 'PHONE', value: '573009990001' }] }, type: 'TEXT', body: 'hola', timestamp: new Date().toISOString() } as never, persona.id).catch((e: Error) => e);
      expect(llega).not.toBeInstanceOf(Error);
      const nuevo = await prisma.conversation.findFirstOrThrow({ where: { personId: persona.id, channelId: otro.id } });
      expect(nuevo.assigneeId).not.toBe(miembro.userId);

      // Al quitarle la línea donde tiene un chat, lo suelta.
      await como(dueno, 'patch', `/members/${miembro.id}`).send({ channelIds: [otro.id] }).expect(200);
      expect((await prisma.conversation.findUniqueOrThrow({ where: { id: enUno.id } })).assigneeId).not.toBe(miembro.userId);
      // La IA pide a esa persona para un chat que no ve: se reparte sin romperse.
      await app.get(RoutingService).handoff(dueno.accountId, enUno.id, { reason: 'pide a alguien', toUserId: miembro.userId });
      const pasado = await prisma.conversation.findUniqueOrThrow({ where: { id: enUno.id } });
      expect(pasado.assigneeId).not.toBe(miembro.userId);
      expect(pasado.aiState).toBe('HANDED_OFF');

      // Aceptar otra invitación con su cuenta ya creada también cambia sus canales.
      const conChat = await prisma.conversation.update({ where: { id: nuevo.id }, data: { assigneeId: miembro.userId, status: 'OPEN' } });
      // Quien ya es miembro activo no se vuelve a invitar por la app: la invitación pendiente se crea a mano.
      const token = `canales-${marca}`;
      await prisma.invitation.create({ data: { accountId: dueno.accountId, email, role: 'MANAGER', channelIds: [uno.id], invitedById: (await prisma.user.findUniqueOrThrow({ where: { email: 'daniel@redzilla.co' } })).id, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 86_400_000) } });
      await http().post('/api/auth/invitations/accept').send({ token, name: 'Con Un Canal', password: 'Redzy2026!nueva' }).expect((r) => expect(r.status).toBeLessThan(300));
      expect((await prisma.membership.findUniqueOrThrow({ where: { id: miembro.id } })).channelIds).toEqual([uno.id]);
      expect((await prisma.conversation.findUniqueOrThrow({ where: { id: conChat.id } })).assigneeId).not.toBe(miembro.userId);

      // El propietario le abre todos.
      await como(dueno, 'patch', `/members/${miembro.id}`).send({ channelIds: [] }).expect(200);
      await como(sesion, 'get', `/conversations/${nuevo.id}`).expect(200);
    } finally {
      await prisma.person.delete({ where: { id: persona.id } });
      await prisma.channelConnection.delete({ where: { id: otro.id } });
    }
  });

  it('quien acepta pasar a observador suelta sus chats', async () => {
    const email = correo('suelta');
    const aceptar = async (role: string) => {
      const url = (await invitar(dueno, { email, role }).expect(201)).body.inviteUrl as string;
      await http().post('/api/auth/invitations/accept').send({ codigo: '000000', token: tokenDe(url), name: 'Persona Nueva', password: 'Redzy2026!nueva' }).expect((r) => expect(r.status).toBeLessThan(300));
    };
    await aceptar('ADVISOR');
    const { userId } = await prisma.membership.findFirstOrThrow({ where: { accountId: dueno.accountId, user: { email } } });
    const canal = await prisma.channelConnection.findFirstOrThrow({ where: { accountId: dueno.accountId } });
    const persona = await prisma.person.create({ data: { accountId: dueno.accountId, name: `Cliente ${marca}` } });
    const chat = await prisma.conversation.create({ data: { accountId: dueno.accountId, personId: persona.id, channelId: canal.id, status: 'OPEN', assigneeId: userId } });
    try {
      await aceptar('VIEWER');
      expect((await prisma.conversation.findUniqueOrThrow({ where: { id: chat.id } })).assigneeId).not.toBe(userId);
    } finally {
      await prisma.person.delete({ where: { id: persona.id } });
    }
  });

  it('cada permiso va por separado; volver a invitar a un desactivado solo le deja los de la invitación', async () => {
    const email = correo('gerente');
    const aceptar = (url: string) => http().post('/api/auth/invitations/accept').send({ codigo: '000000', token: tokenDe(url), name: 'Persona Nueva', password: 'Redzy2026!nueva' }).expect((r) => expect(r.status).toBeLessThan(300));
    const miembro = () => prisma.membership.findFirstOrThrow({ where: { accountId: dueno.accountId, user: { email } } });
    await aceptar((await invitar(dueno, { email, role: 'MANAGER', canManageTemplates: false, canSendBroadcasts: true }).expect(201)).body.inviteUrl);
    expect(await miembro()).toMatchObject({ role: 'MANAGER', canManageTemplates: false, canSendBroadcasts: true });
    // Activo: se suma el permiso nuevo sin quitar el que tenía.
    await aceptar((await invitar(dueno, { email, role: 'ADVISOR', canManageTemplates: true, canSendBroadcasts: false }).expect(201)).body.inviteUrl);
    expect(await miembro()).toMatchObject({ role: 'ADVISOR', canManageTemplates: true, canSendBroadcasts: true });
    await prisma.membership.update({ where: { id: (await miembro()).id }, data: { isActive: false } });
    await aceptar((await invitar(dueno, { email, role: 'ADVISOR', canManageTemplates: true, canSendBroadcasts: false }).expect(201)).body.inviteUrl);
    expect(await miembro()).toMatchObject({ isActive: true, canManageTemplates: true, canSendBroadcasts: false });

    // Activo que pasa a observador: pierde los permisos.
    await aceptar((await invitar(dueno, { email, role: 'VIEWER' }).expect(201)).body.inviteUrl);
    expect(await miembro()).toMatchObject({ role: 'VIEWER', canManageTemplates: false, canSendBroadcasts: false });

    const admin = correo('admin');
    await invitar(dueno, { email: admin, role: 'ADMIN', canManageTemplates: true, canSendBroadcasts: true }).expect(201);
    expect((await pendientes(admin))[0]).toMatchObject({ canManageTemplates: false, canSendBroadcasts: false });
  });

  it('el asesor y el observador no cancelan invitaciones ni ven cuántos contactos tiene cada etiqueta', async () => {
    const email = correo('tres');
    await invitar(dueno, { email, role: 'ADVISOR' }).expect(201);
    const [{ id }] = await pendientes(email);
    for (const quien of ['asesor1@redzilla.co', 'observador@redzilla.co']) {
      const s = await login(quien);
      await como(s, 'delete', `/members/invitations/${id}`).expect(403);
      const tags = (await como(s, 'get', '/tags').expect(200)).body as { contactos?: number }[];
      expect(tags.length).toBeGreaterThan(0);
      expect(tags.every((t) => t.contactos === undefined)).toBe(true);
    }
    expect(await pendientes(email)).toHaveLength(1);
  });

  it('cancelar en una cuenta no toca la invitación del mismo correo en otra', async () => {
    const email = correo('dos-cuentas');
    const enOtra = await prisma.invitation.create({ data: { accountId: ajeno.accountId, email, role: 'ADVISOR', tokenHash: `otra-${marca}`, invitedById: (await prisma.user.findUniqueOrThrow({ where: { email: 'dueno@sonrisa.co' } })).id, expiresAt: new Date(Date.now() + 86_400_000) } });
    await invitar(dueno, { email, role: 'ADVISOR' }).expect(201);
    const [{ id }] = await pendientes(email);
    await como(dueno, 'delete', `/members/invitations/${id}`).expect(204);
    expect((await prisma.invitation.findUniqueOrThrow({ where: { id: enOtra.id } })).expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('al propietario no se le invita, y una invitación que ya estuviera pendiente no le quita el rango', async () => {
    const email = 'daniel@redzilla.co';
    await invitar(dueno, { email: 'Daniel@redzilla.co', role: 'ADVISOR' }).expect(400);
    const token = `propietario-${marca}`;
    const { userId } = await prisma.membership.findFirstOrThrow({ where: { accountId: dueno.accountId, role: 'OWNER' } });
    const invitacion = await prisma.invitation.create({ data: { accountId: dueno.accountId, email, role: 'ADVISOR', tokenHash: createHash('sha256').update(token).digest('hex'), invitedById: userId, expiresAt: new Date(Date.now() + 86_400_000) } });
    try {
      await http().post('/api/auth/invitations/accept').send({ codigo: '000000', token, name: 'Daniel', password: 'Redzy2026!' }).expect(400);
      expect((await prisma.membership.findUniqueOrThrow({ where: { accountId_userId: { accountId: dueno.accountId, userId } } })).role).toBe('OWNER');
    } finally {
      await prisma.membership.update({ where: { accountId_userId: { accountId: dueno.accountId, userId } }, data: { role: 'OWNER' } });
      await prisma.invitation.deleteMany({ where: { OR: [{ id: invitacion.id }, { accountId: dueno.accountId, email }] } });
    }
  });

  it('cancelar libera el cupo', async () => {
    const activos = await prisma.membership.count({ where: { accountId: dueno.accountId, isActive: true } });
    const porAceptar = await prisma.invitation.count({ where: { accountId: dueno.accountId, acceptedAt: null, expiresAt: { gt: new Date() } } });
    await prisma.planLimit.update({ where: { plan }, data: { maxUsers: activos + porAceptar + 1 } });
    // Los límites del plan se leen con caché corta en otros módulos: se prueba contra el tope real de la base.
    const email = correo('cupo');
    await invitar(dueno, { email, role: 'ADVISOR' }).expect(201);
    await invitar(dueno, { email: correo('sobra'), role: 'ADVISOR' }).expect(403);
    const [{ id }] = await pendientes(email);
    await como(dueno, 'delete', `/members/invitations/${id}`).expect(204);
    await invitar(dueno, { email: correo('sobra'), role: 'ADVISOR' }).expect(201);
    await prisma.planLimit.update({ where: { plan }, data: { maxUsers: 100 } });
  });

  it('cada etiqueta dice cuántos contactos tiene, sin contar fichas fusionadas', async () => {
    const tag = await prisma.tag.create({ data: { accountId: dueno.accountId, name: `Conteo ${marca}` } });
    const [a, b] = await prisma.person.findMany({ where: { accountId: dueno.accountId, mergedIntoId: null }, take: 2 });
    const fusionada = await prisma.person.create({ data: { accountId: dueno.accountId, mergedIntoId: a.id } });
    await prisma.personTag.createMany({ data: [a, b, fusionada].map((p) => ({ accountId: dueno.accountId, personId: p.id, tagId: tag.id })) });
    const res = await como(dueno, 'get', '/tags').expect(200);
    expect((res.body as { id: string; contactos: number }[]).find((t) => t.id === tag.id)?.contactos).toBe(2);
    await prisma.tag.delete({ where: { id: tag.id } });
    await prisma.person.delete({ where: { id: fusionada.id } });
  });
});
