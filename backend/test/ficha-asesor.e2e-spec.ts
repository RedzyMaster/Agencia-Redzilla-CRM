/** La ficha de una persona del equipo: quién la puede ver, qué cuenta y qué puede cambiar otro. */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { UsersService } from '../src/modules/users/users.service.js';
import { vi } from 'vitest';
import { RealtimeService } from '../src/infrastructure/realtime/realtime.service.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';

interface Session { token: string; accountId: string; userId: string }

describe('Equipo: la ficha de una persona', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let dueno: Session;
  let gerente: Session;
  let ajeno: Session;
  let asesor: { id: string; userId: string; email: string; nombre: string };
  const marca = Date.now();
  const http = () => request(app.getHttpServer());
  const hace = (min: number) => new Date(Date.now() - min * 60_000);
  const rango = (desde: Date, hasta = new Date(Date.now() + 60_000)) => `?from=${desde.toISOString()}&to=${hasta.toISOString()}`;

  async function login(email: string): Promise<Session> {
    const res = await http().post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    const token = res.body.accessToken as string;
    const yo = await http().get('/api/auth/me').set('authorization', `Bearer ${token}`).expect(200);
    const primera = (yo.body.accounts ?? yo.body.memberships)[0];
    const userId = (await prisma.user.findUniqueOrThrow({ where: { email } })).id;
    return { token, userId, accountId: primera.accountId ?? primera.id };
  }
  const como = (s: Session, m: 'get' | 'post' | 'patch', ruta: string) => http()[m](`/api${ruta}`).set('authorization', `Bearer ${s.token}`).set('x-account-id', s.accountId);
  const ficha = (s: Session, id: string, q = rango(hace(24 * 60))) => como(s, 'get', `/members/${id}/profile${q}`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    dueno = await login('daniel@redzilla.co');
    gerente = await login('gerente@redzilla.co');
    ajeno = await login('dueno@sonrisa.co');
    const email = `ficha-${marca}@example.co`;
    const user = await prisma.user.create({ data: { email, name: 'Persona De Ficha', passwordHash: 'huella-secreta' } });
    const m = await prisma.membership.create({ data: { accountId: dueno.accountId, userId: user.id, role: 'ADVISOR' } });
    asesor = { id: m.id, userId: user.id, email, nombre: user.name };
  });

  afterAll(async () => {
    await prisma.person.deleteMany({ where: { name: { contains: `ficha ${marca}` } } });
    await prisma.presenceLog.deleteMany({ where: { userId: asesor.userId } });
    await prisma.membership.deleteMany({ where: { userId: asesor.userId } });
    await prisma.passwordReset.deleteMany({ where: { userId: asesor.userId } });
    await prisma.user.delete({ where: { id: asesor.userId } });
    await app.close();
  });

  it('solo propietario y administrador de esa cuenta ven la ficha y piden el enlace o cambian el nombre', async () => {
    await ficha(gerente, asesor.id).expect(403);
    await como(gerente, 'post', `/members/${asesor.id}/password-reset`).expect(403);
    await como(gerente, 'patch', `/members/${asesor.id}/name`).send({ name: 'Otro Nombre' }).expect(403);
    await ficha(ajeno, asesor.id).expect(404);
    await como(ajeno, 'post', `/members/${asesor.id}/password-reset`).expect(404);
    await como(ajeno, 'patch', `/members/${asesor.id}/name`).send({ name: 'Otro Nombre' }).expect(404);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: asesor.userId } })).name).toBe(asesor.nombre);
  });

  it('dice con qué entra sin entregar la contraseña ni su huella', async () => {
    const res = await ficha(dueno, asesor.id).expect(200);
    expect(res.body.access).toEqual({ password: true, google: null, facebook: null });
    expect(res.body.member).toMatchObject({ name: asesor.nombre, email: asesor.email, role: 'ADVISOR' });
    expect(JSON.stringify(res.body)).not.toContain('huella-secreta');
    expect(res.body.nameEditable).toBe(true);
  });

  it('cuenta chats abiertos, sin responder y conexiones dentro de las fechas elegidas', async () => {
    const canal = await prisma.channelConnection.findFirstOrThrow({ where: { accountId: dueno.accountId } });
    const chat = async (extra: Record<string, unknown>) => {
      const p = await prisma.person.create({ data: { accountId: dueno.accountId, name: `Cliente ficha ${marca}` } });
      return prisma.conversation.create({ data: { accountId: dueno.accountId, personId: p.id, channelId: canal.id, assigneeId: asesor.userId, status: 'OPEN', ...extra } });
    };
    await chat({ awaitingSince: hace(5) });
    const contestado = await chat({ createdAt: hace(60), firstResponseAt: hace(50) });
    await chat({ status: 'RESOLVED' });
    await prisma.message.create({ data: { accountId: dueno.accountId, conversationId: contestado.id, direction: 'OUTBOUND', type: 'TEXT', body: 'hola', senderType: 'USER', senderUserId: asesor.userId, createdAt: hace(50) } });
    await prisma.presenceLog.create({ data: { accountId: dueno.accountId, userId: asesor.userId, presence: 'BUSY', createdAt: hace(3 * 24 * 60) } });
    await prisma.presenceLog.create({ data: { accountId: dueno.accountId, userId: asesor.userId, presence: 'ONLINE', createdAt: hace(30) } });

    // Nada de esto debe sumar: una nota, otra respuesta en el mismo chat, una de hace tres días y lo de otra cuenta.
    const msg = (conversationId: string, extra: Record<string, unknown> = {}) =>
      prisma.message.create({ data: { accountId: dueno.accountId, conversationId, direction: 'OUTBOUND', type: 'TEXT', body: 'x', senderType: 'USER', senderUserId: asesor.userId, createdAt: hace(40), ...extra } });
    await msg(contestado.id);
    const viejo = await chat({ status: 'RESOLVED', createdAt: hace(3 * 24 * 60), firstResponseAt: hace(3 * 24 * 60 - 100) });
    await msg(viejo.id, { createdAt: hace(3 * 24 * 60) });
    const soloNota = await chat({ status: 'RESOLVED' });
    await msg(soloNota.id, { type: 'NOTE' });
    const otroCanal = await prisma.channelConnection.findFirstOrThrow({ where: { accountId: ajeno.accountId } });
    const otraPersona = await prisma.person.create({ data: { accountId: ajeno.accountId, name: `Cliente ficha ${marca}` } });
    const otroChat = await prisma.conversation.create({ data: { accountId: ajeno.accountId, personId: otraPersona.id, channelId: otroCanal.id, assigneeId: asesor.userId, status: 'OPEN', awaitingSince: hace(5), firstResponseAt: new Date() } });
    await prisma.message.create({ data: { accountId: ajeno.accountId, conversationId: otroChat.id, direction: 'OUTBOUND', type: 'TEXT', body: 'x', senderType: 'USER', senderUserId: asesor.userId } });
    await prisma.presenceLog.create({ data: { accountId: ajeno.accountId, userId: asesor.userId, presence: 'OFFLINE', createdAt: hace(10) } });

    const hoy = (await ficha(dueno, asesor.id).expect(200)).body;
    expect(hoy.figures).toEqual({ open: 2, waiting: 1, answered: 1, responseMinutes: 10 });
    expect(hoy.channels).toEqual([{ type: canal.type, count: 2 }]);
    expect(hoy.connections.before).toBe('BUSY');
    expect(hoy.connections.changes.map((c: { presence: string }) => c.presence)).toEqual(['ONLINE']);

    const carga = (await como(dueno, 'get', '/members/workload').expect(200)).body as { userId: string }[];
    expect(carga.find((c) => c.userId === asesor.userId)).toEqual({ userId: asesor.userId, open: 2, waiting: 1 });
    await como(gerente, 'get', '/members/workload').expect(403);

    // Un rango viejo no trae lo de ahora.
    const antes = (await ficha(dueno, asesor.id, rango(hace(10 * 24 * 60), hace(5 * 24 * 60))).expect(200)).body;
    expect(antes.figures).toMatchObject({ answered: 0, responseMinutes: null });
    expect(antes.connections).toEqual({ before: null, changes: [] });
  });

  it('rechaza fechas al revés o que no son fechas', async () => {
    await ficha(dueno, asesor.id, rango(new Date(), hace(60))).expect(400);
    await ficha(dueno, asesor.id, '?from=ayer&to=hoy').expect(400);
  });

  it('el enlace de contraseña se crea para esa persona y la respuesta no trae nada', async () => {
    const res = await como(dueno, 'post', `/members/${asesor.id}/password-reset`).expect(204);
    expect(res.text).toBe('');
    expect(await prisma.auditLog.count({ where: { accountId: dueno.accountId, action: 'member.password_link_sent', entityId: asesor.id } })).toBe(1);
    expect(await prisma.passwordReset.count({ where: { userId: asesor.userId } })).toBe(1);
  });

  it('cambia el nombre, salvo que la persona esté también en otra cuenta; al propietario no lo cambia otro', async () => {
    await como(dueno, 'patch', `/members/${asesor.id}/name`).send({ name: 'Nombre Nuevo' }).expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: asesor.userId } })).name).toBe('Nombre Nuevo');
    await como(dueno, 'patch', `/members/${asesor.id}/name`).send({ name: 'x' }).expect(400);
    expect((await prisma.auditLog.findFirstOrThrow({ where: { action: 'member.renamed', entityId: asesor.id } })).diff).toEqual({ from: asesor.nombre, name: 'Nombre Nuevo' });

    // Un administrador sí puede, pero no con el propietario.
    const propietario = await prisma.membership.findFirstOrThrow({ where: { accountId: dueno.accountId, role: 'OWNER' } });
    const suId = { accountId_userId: { accountId: gerente.accountId, userId: gerente.userId } };
    await prisma.membership.update({ where: suId, data: { role: 'ADMIN' } });
    try {
      await como(gerente, 'patch', `/members/${asesor.id}/name`).send({ name: 'Nombre Nuevo' }).expect(200);
      await como(gerente, 'patch', `/members/${propietario.id}/name`).send({ name: 'No Pasa' }).expect(400);
    } finally {
      await prisma.membership.update({ where: suId, data: { role: 'MANAGER' } });
    }

    await prisma.membership.create({ data: { accountId: ajeno.accountId, userId: asesor.userId, role: 'ADVISOR' } });
    const res = await como(dueno, 'patch', `/members/${asesor.id}/name`).send({ name: 'No Pasa' }).expect(409);
    expect(res.body.message).toContain('otra cuenta');
    expect((await ficha(dueno, asesor.id).expect(200)).body.nameEditable).toBe(false);

  });

  it('las cifras se acotan a un tipo de canal o a un número, y un canal ajeno no cuenta nada', async () => {
    const todo = (await ficha(dueno, asesor.id).expect(200)).body;
    const canales = todo.canales as { id: string; type: string }[];
    expect(canales.length).toBeGreaterThan(0);
    const usado = await prisma.channelConnection.findFirstOrThrow({ where: { accountId: dueno.accountId } });
    const deUno = (await ficha(dueno, asesor.id, `${rango(hace(24 * 60))}&channelId=${usado.id}`).expect(200)).body;
    expect(deUno.figures).toEqual(todo.figures);
    const otroTipo = (await ficha(dueno, asesor.id, `${rango(hace(24 * 60))}&channelType=TIKTOK`).expect(200)).body;
    expect(otroTipo.figures).toEqual({ open: 0, waiting: 0, answered: 0, responseMinutes: null });
    const ajenoCanal = await prisma.channelConnection.findFirstOrThrow({ where: { accountId: ajeno.accountId } });
    const deOtro = (await ficha(dueno, asesor.id, `${rango(hace(24 * 60))}&channelId=${ajenoCanal.id}`).expect(200)).body;
    expect(deOtro.figures).toEqual({ open: 0, waiting: 0, answered: 0, responseMinutes: null });
    expect(deOtro.canales.map((c: { id: string }) => c.id)).not.toContain(ajenoCanal.id);
  });

  it('elimina a una persona del equipo: ni el gerente ni otra cuenta pueden; el propietario y uno mismo no se eliminan', async () => {
    const borrar = (s: Session, id: string) => http().delete(`/api/members/${id}`).set('authorization', `Bearer ${s.token}`).set('x-account-id', s.accountId);
    const email = `fuera-${marca}@example.co`;
    const user = await prisma.user.create({ data: { email, name: 'Persona Que Sale', passwordHash: 'x' } });
    const m = await prisma.membership.create({ data: { accountId: dueno.accountId, userId: user.id, role: 'ADVISOR' } });
    const canal = await prisma.channelConnection.findFirstOrThrow({ where: { accountId: dueno.accountId } });
    const p = await prisma.person.create({ data: { accountId: dueno.accountId, name: `Cliente ficha ${marca}` } });
    const chat = await prisma.conversation.create({ data: { accountId: dueno.accountId, personId: p.id, channelId: canal.id, assigneeId: user.id, status: 'OPEN' } });
    await prisma.invitation.create({ data: { accountId: dueno.accountId, email, role: 'ADVISOR', tokenHash: `t-${marca}`, invitedById: dueno.userId, expiresAt: new Date(Date.now() + 86_400_000) } });
    // La que ella hizo para otro correo suyo, y un chat que ya había resuelto.
    await prisma.invitation.create({ data: { accountId: dueno.accountId, email: `otro-${email}`, role: 'ADMIN', tokenHash: `h-${marca}`, invitedById: user.id, expiresAt: new Date(Date.now() + 86_400_000) } });
    const cortes = vi.spyOn(app.get(RealtimeService), 'cortarOtrasConexiones');
    await como(dueno, 'patch', `/members/${m.id}`).send({ isActive: false }).expect(200);
    expect(cortes).toHaveBeenCalledWith({ userId: user.id });
    const propietario = await prisma.membership.findFirstOrThrow({ where: { accountId: dueno.accountId, role: 'OWNER' } });
    try {
      await borrar(gerente, m.id).expect(403);
      await borrar(ajeno, m.id).expect(404);
      await borrar(dueno, propietario.id).expect(400);
      cortes.mockClear();
      await borrar(dueno, m.id).expect(204);
      expect(await prisma.membership.findUnique({ where: { id: m.id } })).toBeNull();
      const hechas = { accountId: dueno.accountId, tokenHash: { in: [`t-${marca}`, `h-${marca}`] } };
      expect(await prisma.invitation.count({ where: { ...hechas, expiresAt: { gt: new Date() } } })).toBe(0);
      expect(await prisma.invitation.count({ where: hechas })).toBe(2);
      expect(cortes).toHaveBeenCalledWith({ userId: user.id });
      expect(await app.get(UsersService).yaNoAtiende(dueno.accountId, user.id)).toBe(true);
      expect(await app.get(UsersService).yaNoAtiende(dueno.accountId, dueno.userId)).toBe(false);
      expect((await prisma.conversation.findUniqueOrThrow({ where: { id: chat.id } })).assigneeId).not.toBe(user.id);
      expect(await prisma.user.findUnique({ where: { id: user.id } })).not.toBeNull();
      const historial = await como(dueno, 'get', '/audit?page=1&take=20').expect(200);
      expect(historial.body.total).toBeGreaterThan(0);
      const textos = historial.body.items.map((i: { text: string }) => i.text);
      expect(textos).toContain('eliminó a «Persona Que Sale» del equipo');
      expect(textos).toContain('desactivó a «Persona Que Sale»');
      await borrar(dueno, m.id).expect(404);
    } finally {
      await prisma.invitation.deleteMany({ where: { tokenHash: { in: [`t-${marca}`, `h-${marca}`] } } });
      await prisma.membership.deleteMany({ where: { userId: user.id } });
      await prisma.person.delete({ where: { id: p.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});
