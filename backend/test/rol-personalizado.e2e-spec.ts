/** Rol «Personalizado»: cada interruptor se cumple en el servidor y cada quien ve su alcance, contra la base de pruebas. */
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { JwtService } from '@nestjs/jwt';
import { env } from '../src/config/env.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { RoutingService } from '../src/modules/routing/routing.service.js';
import { PERMISOS, type Permiso, type PermisosPropios } from '../src/common/context/permisos.js';
import type { AccountRole } from '../src/generated/prisma/client.js';

describe('Rol Personalizado (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const cuentas: string[] = [];
  const usuarios: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.account.deleteMany({ where: { id: { in: cuentas } } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { id: { in: usuarios } } }).catch(() => undefined);
    await app.close();
  });

  const GENTE: Record<string, AccountRole> = { Olga: 'OWNER', Ada: 'ADMIN', Ana: 'ADVISOR', Beto: 'ADVISOR', Caro: 'ADVISOR' };

  async function cuenta() {
    const marca = randomUUID().slice(0, 8);
    const agency = await prisma.agency.findFirstOrThrow({ select: { id: true } });
    const account = await prisma.account.create({ data: { agencyId: agency.id, name: `Permisos ${marca}`, slug: `permisos-${marca}`, plan: 'Profesional' } });
    cuentas.push(account.id);
    const ids: Record<string, string> = {};
    const miembro: Record<string, string> = {};
    const correo: Record<string, string> = {};
    for (const [nombre, rol] of Object.entries(GENTE)) {
      correo[nombre] = `${nombre.toLowerCase()}-${marca}@permisos.test`;
      const user = await prisma.user.create({ data: { email: correo[nombre]!, name: nombre, passwordHash: 'x' } });
      usuarios.push(user.id);
      ids[nombre] = user.id;
      miembro[nombre] = (await prisma.membership.create({ data: { accountId: account.id, userId: user.id, role: rol, presence: 'ONLINE' } })).id;
    }
    const canal = (await prisma.channelConnection.create({ data: { accountId: account.id, type: 'WHATSAPP', name: 'principal', externalId: `rp-${marca}`, displayIdentifier: '+57 300 000 0000' } })).id;
    let n = 0;
    const chat = async (assigneeId?: string, datos: { teamId?: string } = {}) => {
      const person = await prisma.person.create({ data: { accountId: account.id, name: `Cliente ${++n}`, ownerId: assigneeId } });
      const c = await prisma.conversation.create({ data: { accountId: account.id, personId: person.id, channelId: canal, status: 'OPEN', aiState: 'HANDED_OFF', assigneeId, ...datos } });
      return { id: c.id, personId: person.id };
    };
    const como = async (nombre: string) => {
      const token = await app.get(JwtService).signAsync({ sub: ids[nombre], aud: 'cliente' }, { secret: env().JWT_ACCESS_SECRET, expiresIn: 600 });
      return (m: 'get' | 'post' | 'patch' | 'put' | 'delete', ruta: string) => request(app.getHttpServer())[m](ruta).set('authorization', `Bearer ${token}`).set('x-account-id', account.id);
    };
    const personalizar = async (quien: string, acciones: Permiso[], ve: PermisosPropios['ve'] = 'suyos') =>
      (await como('Olga'))('patch', `/members/${miembro[quien]}`).send({ permisos: { acciones, ve } }).expect(200);
    return { accountId: account.id, ids, miembro, correo, canal, chat, como, personalizar };
  }

  const niega = (status: number) => expect(status).toBe(403);
  const deja = (status: number) => expect(status).not.toBe(403);

  it('cada interruptor abre o cierra su acción', async () => {
    const c = await cuenta();
    const ana = await c.como('Ana');
    const { id: chatId, personId } = await c.chat(c.ids.Ana);
    const etiqueta = (await prisma.tag.create({ data: { accountId: c.accountId, name: 'VIP', color: '#000000' } })).id;
    const acciones: [Permiso, () => request.Test][] = [
      ['responder', () => ana('post', `/conversations/${chatId}/messages`).send({ type: 'TEXT', body: 'Hola' })],
      ['asignar', () => ana('patch', `/conversations/${chatId}/team`).send({ teamId: null })],
      ['etiquetas', () => ana('post', `/tags/persons/${personId}/${etiqueta}`)],
      ['eliminarContactos', () => ana('post', '/contacts/delete').send({ ids: ['no-existe'] })],
      ['verAsesores', () => ana('get', '/members/workload')],
      ['invitar', () => ana('delete', '/members/invitations/no-existe')],
      ['bot', () => ana('get', '/ai/config')],
      ['auditoria', () => ana('get', '/audit')],
    ];
    await c.personalizar('Ana', []);
    for (const [, pedir] of acciones) niega((await pedir()).status);
    await c.personalizar('Ana', [...PERMISOS]);
    for (const [, pedir] of acciones) deja((await pedir()).status);
    // Los dos de siempre quedan igual que el interruptor.
    expect(await prisma.membership.findUniqueOrThrow({ where: { id: c.miembro.Ana } })).toMatchObject({ canManageTemplates: true, canSendBroadcasts: true });
    await c.personalizar('Ana', []);
    expect(await prisma.membership.findUniqueOrThrow({ where: { id: c.miembro.Ana } })).toMatchObject({ canManageTemplates: false, canSendBroadcasts: false });
  });

  it('sin «responder» escribe notas pero nada hacia el cliente, y no recibe chats del reparto', async () => {
    const c = await cuenta();
    const ana = await c.como('Ana');
    await c.personalizar('Ana', []);
    const { id } = await c.chat(c.ids.Ana);
    await ana('post', `/conversations/${id}/messages`).send({ type: 'NOTE', body: 'Anotado' }).expect(201);
    niega((await ana('post', `/conversations/${id}/sticker-messages`).send({ stickerId: 'x' })).status);
    niega((await ana('put', `/conversations/${id}/next-message`).send({ body: 'Luego', runAt: new Date(Date.now() + 3_600_000).toISOString() })).status);
    await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: { in: [c.ids.Beto!, c.ids.Caro!] } }, data: { presence: 'OFFLINE' } });
    const libre = await c.chat();
    await app.get(RoutingService).handoff(c.accountId, libre.id, { reason: 'Pide persona' });
    expect((await prisma.conversation.findUniqueOrThrow({ where: { id: libre.id } })).assigneeId).not.toBe(c.ids.Ana);
  });

  it('asignar: sin el permiso solo se lo queda; con él lo pasa a quien quiera', async () => {
    const c = await cuenta();
    const ana = await c.como('Ana');
    const { id } = await c.chat(c.ids.Ana);
    await c.personalizar('Ana', []);
    await ana('patch', `/conversations/${id}/assignee`).send({ userId: c.ids.Beto }).expect(200);
    expect((await prisma.conversation.findUniqueOrThrow({ where: { id } })).assigneeId).toBe(c.ids.Ana);
    await c.personalizar('Ana', ['asignar']);
    await ana('patch', `/conversations/${id}/assignee`).send({ userId: c.ids.Beto }).expect(200);
    expect((await prisma.conversation.findUniqueOrThrow({ where: { id } })).assigneeId).toBe(c.ids.Beto);
  });

  it('cada alcance muestra lo suyo en bandeja y contactos', async () => {
    const c = await cuenta();
    const olga = await c.como('Olga');
    const equipo = (await olga('post', '/teams').send({ name: 'Ventas', userIds: [c.ids.Ana, c.ids.Beto] }).expect(201)).body.id as string;
    const mio = await c.chat(c.ids.Ana);
    const delCompa = await c.chat(c.ids.Beto);
    const delEquipo = await c.chat(undefined, { teamId: equipo });
    const ajeno = await c.chat(c.ids.Caro);
    const ver = async () => {
      const ana = await c.como('Ana');
      const chats = ((await ana('get', '/conversations').expect(200)).body.items as { id: string }[]).map((x) => x.id).sort();
      const contactos = ((await ana('get', '/contacts').expect(200)).body.items as { id: string }[]).map((x) => x.id).sort();
      return { chats, contactos, ajeno: (await ana('get', `/conversations/${ajeno.id}`)).status, ficha: (await ana('get', `/contacts/${ajeno.personId}`)).status };
    };
    const de = (...x: { id: string; personId: string }[]) => ({ chats: x.map((y) => y.id).sort(), contactos: x.map((y) => y.personId).sort() });
    await c.personalizar('Ana', [], 'suyos');
    expect(await ver()).toMatchObject({ ...de(mio), ajeno: 404, ficha: 404 });
    await c.personalizar('Ana', [], 'equipos');
    const conEquipo = await ver();
    expect(conEquipo.chats).toEqual(de(mio, delCompa, delEquipo).chats);
    expect(conEquipo.contactos).toEqual(de(mio, delCompa, delEquipo).contactos);
    expect(conEquipo.ajeno).toBe(404);
    await c.personalizar('Ana', [], 'todos');
    expect(await ver()).toMatchObject({ ...de(mio, delCompa, delEquipo, ajeno), ajeno: 200, ficha: 200 });
  });

  it('nunca cambia roles ni permisos; invitando no da más de lo que tiene; el rol fijo borra lo propio', async () => {
    const c = await cuenta();
    const ana = await c.como('Ana');
    await c.personalizar('Ana', [...PERMISOS], 'todos');
    niega((await ana('patch', `/members/${c.miembro.Beto}`).send({ role: 'ADMIN' })).status);
    niega((await ana('patch', `/members/${c.miembro.Ana}`).send({ permisos: { acciones: [], ve: 'todos' } })).status);
    niega((await ana('post', `/members/${c.miembro.Olga}/password-reset`)).status);
    await c.personalizar('Ana', ['invitar', 'etiquetas']);
    for (const role of ['ADMIN', 'MANAGER']) niega((await ana('post', '/members/invite').send({ email: `x-${randomUUID()}@permisos.test`, role })).status);
    niega((await ana('post', '/members/invite').send({ email: `x-${randomUUID()}@permisos.test`, role: 'ADVISOR', permisos: { acciones: ['auditoria'], ve: 'todos' } })).status);
    niega((await ana('post', '/members/invite').send({ email: c.correo.Ada, role: 'VIEWER' })).status);
    const nuevo = `nuevo-${randomUUID().slice(0, 8)}@permisos.test`;
    // Se libera cupo del plan: si no, el tope de personas lo frena antes.
    await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: { in: [c.ids.Ada!, c.ids.Beto!, c.ids.Caro!] } }, data: { isActive: false } });
    await ana('post', '/members/invite').send({ email: nuevo, role: 'ADVISOR' }).expect((r) => expect(r.status, JSON.stringify(r.body)).toBeLessThan(300));
    expect(await prisma.invitation.findFirstOrThrow({ where: { accountId: c.accountId, email: nuevo } })).toMatchObject({ role: 'ADVISOR', canManageTemplates: false, canSendBroadcasts: false, permisos: { acciones: ['etiquetas'], ve: 'suyos' } });

    await (await c.como('Olga'))('patch', `/members/${c.miembro.Ana}`).send({ role: 'MANAGER' }).expect(200);
    expect((await prisma.membership.findUniqueOrThrow({ where: { id: c.miembro.Ana } })).permisos).toBeNull();
  });

  it('otra cuenta no puede ponerlos ni leerlos, y los demás miembros no ven los ajenos', async () => {
    const c = await cuenta();
    const otra = await cuenta();
    await c.personalizar('Ana', ['auditoria']);
    await (await otra.como('Olga'))('patch', `/members/${c.miembro.Ana}`).send({ permisos: { acciones: [], ve: 'todos' } }).expect(404);
    const lista = async (quien: string) => ((await (await c.como(quien))('get', '/members').expect(200)).body.members as { userId: string; permisos: PermisosPropios | null }[]).find((m) => m.userId === c.ids.Ana)!.permisos;
    expect(await lista('Olga')).toEqual({ acciones: ['auditoria'], ve: 'suyos' });
    expect(await lista('Ana')).toEqual({ acciones: ['auditoria'], ve: 'suyos' });
    expect(await lista('Beto')).toBeNull();
  });
});
