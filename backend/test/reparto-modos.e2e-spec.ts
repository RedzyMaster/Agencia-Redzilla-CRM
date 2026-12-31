/** Equipo · Las formas de reparto elegidas por cada cuenta, contra la base de pruebas. */
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { RoutingService } from '../src/modules/routing/routing.service.js';
import { UsersService } from '../src/modules/users/users.service.js';
import { InboxService } from '../src/modules/inbox/inbox.service.js';
import { TenantContext } from '../src/common/context/tenant-context.js';
import type { AccountRole, Presence } from '../src/generated/prisma/client.js';

import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { SLA_QUEUE } from '../src/modules/routing/routing.service.js';
import { SlaProcessor } from '../src/modules/routing/sla.processor.js';
import { REGLAS_POR_DEFECTO, type ReglasDeReparto } from '../src/modules/routing/reglas-de-reparto.js';

describe('Formas de reparto (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let routing: RoutingService;
  const cuentas: string[] = [];
  const usuarios: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = app.get(PrismaService);
    routing = app.get(RoutingService);
  });

  afterAll(async () => {
    await prisma.account.deleteMany({ where: { id: { in: cuentas } } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { id: { in: usuarios } } }).catch(() => undefined);
    await app.close();
  });

  type Miembro = { nombre: string; rol: AccountRole; presencia?: Presence };

  async function cuenta(miembros: Miembro[], plan = 'Profesional') {
    const marca = randomUUID().slice(0, 8);
    const agency = await prisma.agency.findFirstOrThrow({ select: { id: true } });
    const account = await prisma.account.create({ data: { agencyId: agency.id, name: `Reparto ${marca}`, slug: `reparto-${marca}`, plan } });
    cuentas.push(account.id);
    const ids: Record<string, string> = {};
    for (const m of miembros) {
      const user = await prisma.user.create({ data: { email: `${m.nombre.toLowerCase()}-${marca}@reparto.test`, name: m.nombre, passwordHash: 'x' } });
      usuarios.push(user.id);
      ids[m.nombre] = user.id;
      await prisma.membership.create({ data: { accountId: account.id, userId: user.id, role: m.rol, presence: m.presencia ?? 'ONLINE' } });
    }
    const channel = await prisma.channelConnection.create({
      data: { accountId: account.id, type: 'WHATSAPP', name: 'WhatsApp', externalId: `rep-${marca}`, displayIdentifier: '+57 300 000 0000' },
    });
    let n = 0;
    const chat = async (assigneeId: string | null = null) => {
      const person = await prisma.person.create({ data: { accountId: account.id, name: `Cliente ${++n}` } });
      const c = await prisma.conversation.create({
        data: { accountId: account.id, personId: person.id, channelId: channel.id, status: 'OPEN', aiState: 'HANDED_OFF', assigneeId },
      });
      return c.id;
    };
    return { accountId: account.id, ids, chat };
  }

  const dueno = async (conversationId: string) => (await prisma.conversation.findUniqueOrThrow({ where: { id: conversationId } })).assigneeId;
  const notas = async (conversationId: string) =>
    (await prisma.message.findMany({ where: { conversationId, type: 'NOTE' }, orderBy: { createdAt: 'asc' } })).map((m) => m.body ?? '');
  const seguimientos = (accountId: string) => prisma.task.count({ where: { accountId } });

  /** Deja el chat esperando desde hace un rato y dispara la revisión del tiempo vencido. */
  async function vencer(accountId: string, conversationId: string) {
    const awaitingSince = new Date(Date.now() - 10 * 60_000);
    await prisma.conversation.update({ where: { id: conversationId }, data: { awaitingSince, slaDueAt: new Date(Date.now() - 5 * 60_000) } });
    await routing.checkSla(accountId, conversationId, awaitingSince.toISOString());
  }

  const EQUIPO: Miembro[] = [
    { nombre: 'Ana', rol: 'ADVISOR' },
    { nombre: 'Beto', rol: 'ADVISOR' },
    { nombre: 'Olga', rol: 'OWNER' },
  ];
  const con = (accountId: string, reglas: Partial<ReglasDeReparto>) => prisma.account.update({ where: { id: accountId }, data: { routingRules: { ...REGLAS_POR_DEFECTO, ...reglas } } });
  const entregar = async (c: { accountId: string; chat: () => Promise<string> }) => {
    const id = await c.chat();
    await routing.handoff(c.accountId, id, { reason: 'Quiere hablar con alguien' });
    return id;
  };
  const escribe = async (accountId: string, conversationId: string) => {
    const c = await prisma.conversation.findUniqueOrThrow({ where: { id: conversationId } });
    await app.get(InboxService).ingestInbound({ accountId, channelId: c.channelId, externalMessageId: randomUUID(), timestamp: new Date(), type: 'TEXT', body: 'Hola' } as never, c.personId);
  };

  it('por turnos alterna aunque uno tenga mucha más carga', async () => {
    const c = await cuenta(EQUIPO);
    await con(c.accountId, { modo: 'turnos' });
    for (let i = 0; i < 3; i++) await c.chat(c.ids.Ana);
    const quienes = [await dueno(await entregar(c)), await dueno(await entregar(c))];
    expect(new Set(quienes)).toEqual(new Set([c.ids.Ana, c.ids.Beto]));
  });

  it('el tope y quien se quitó del reparto se saltan', async () => {
    const c = await cuenta(EQUIPO);
    await c.chat(c.ids.Ana);
    await con(c.accountId, { tope: 1 });
    expect(await dueno(await entregar(c))).toBe(c.ids.Beto);
    expect(await dueno(await entregar(c))).toBeNull();
    await con(c.accountId, { noReciben: [c.ids.Beto] });
    expect(await dueno(await entregar(c))).toBe(c.ids.Ana);
  });

  it('fuera de horario espera y lo dice', async () => {
    const c = await cuenta(EQUIPO);
    const hoy = ((new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' })).getDay() + 6) % 7) + 1;
    await con(c.accountId, { horario: { dias: [(hoy % 7) + 1], desde: '00:00', hasta: '23:59' } });
    const id = await entregar(c);
    expect(await dueno(id)).toBeNull();
    expect(await notas(id)).toContain('🕓 Fuera del horario del equipo: el chat quedó sin asignar.');
  });

  it.each([
    ['primero', '🙋 El chat quedó sin asignar: lo toma quien responda primero.'],
    ['mano', '✋ El chat quedó sin asignar: espera a que alguien lo asigne.'],
  ] as const)('«%s» no asigna y lo dice', async (modo, nota) => {
    const c = await cuenta(EQUIPO);
    await con(c.accountId, { modo });
    const id = await entregar(c);
    expect(await dueno(id)).toBeNull();
    expect(await notas(id)).toContain(nota);
  });

  it('con «el primero que responde» un asesor ve el chat sin responsable, contesta y se lo queda; con otra forma no lo ve', async () => {
    const http = () => request(app.getHttpServer());
    const sesion = (await http().post('/auth/login').send({ email: 'daniel@redzilla.co', password: 'Redzy2026!' }).expect(200)).body.accessToken as string;
    const yo = await prisma.membership.findFirstOrThrow({ where: { user: { email: 'daniel@redzilla.co' }, role: 'OWNER' } });
    const antes = (await prisma.account.findUniqueOrThrow({ where: { id: yo.accountId } })).routingRules;
    const canal = await prisma.channelConnection.findFirstOrThrow({ where: { accountId: yo.accountId, type: 'WHATSAPP' } });
    const person = await prisma.person.create({ data: { accountId: yo.accountId, name: 'Cliente del primero', identifiers: { create: [{ accountId: yo.accountId, type: 'PHONE', value: `+57300${String(Date.now()).slice(-7)}`, scope: '', method: 'EXACT' }] } } });
    const chat = await prisma.conversation.create({ data: { accountId: yo.accountId, personId: person.id, channelId: canal.id, status: 'OPEN', aiState: 'HANDED_OFF', lastInboundAt: new Date(), awaitingSince: new Date() } });
    const con_ = (m: 'get' | 'post', ruta: string) => http()[m](ruta).set('authorization', `Bearer ${sesion}`).set('x-account-id', yo.accountId);
    await prisma.membership.update({ where: { id: yo.id }, data: { role: 'ADVISOR' } });
    try {
      await con(yo.accountId, { modo: 'menos' });
      await con_('get', `/conversations/${chat.id}`).expect(404);
      await con(yo.accountId, { modo: 'primero' });
      // Quitado del reparto no lo ve; y un chat que lleva Redzy (nadie espera) tampoco.
      await con(yo.accountId, { modo: 'primero', noReciben: [yo.userId] });
      await con_('get', `/conversations/${chat.id}`).expect(404);
      await con(yo.accountId, { modo: 'primero' });
      await prisma.conversation.update({ where: { id: chat.id }, data: { awaitingSince: null } });
      await con_('get', `/conversations/${chat.id}`).expect(404);
      await prisma.conversation.update({ where: { id: chat.id }, data: { awaitingSince: new Date() } });
      await con_('get', `/conversations/${chat.id}`).expect(200);
      await con_('post', `/conversations/${chat.id}/messages`).send({ type: 'TEXT', body: 'Hola, te atiendo yo' }).expect((r) => expect(r.status, JSON.stringify(r.body)).toBe(201));
      await new Promise((r) => setTimeout(r, 800));
      expect(await dueno(chat.id)).toBe(yo.userId);
      expect(await prisma.assignmentLog.count({ where: { conversationId: chat.id, toUserId: yo.userId } })).toBe(1);
    } finally {
      await prisma.membership.update({ where: { id: yo.id }, data: { role: 'OWNER' } });
      await prisma.account.update({ where: { id: yo.accountId }, data: { routingRules: antes ?? REGLAS_POR_DEFECTO } });
      await prisma.conversation.delete({ where: { id: chat.id } }).catch(() => undefined);
      await prisma.person.delete({ where: { id: person.id } }).catch(() => undefined);
    }
  });

  it('el historial trae los nombres', async () => {
    const c = await cuenta(EQUIPO);
    const id = await entregar(c);
    const filas = await TenantContext.run({ accountId: c.accountId, userId: c.ids.Olga, role: 'OWNER', isPlatformAdmin: false }, async () => await routing.assignmentLog(id));
    expect(['Ana', 'Beto']).toContain(filas[0]!.toName);
  });

  it('quien vuelve a escribir va a la misma persona, o se reparte de nuevo si la cuenta lo pide', async () => {
    const c = await cuenta(EQUIPO);
    const vuelve = async () => {
      const viejo = await c.chat(c.ids.Ana);
      await prisma.conversation.update({ where: { id: viejo }, data: { status: 'RESOLVED' } });
      for (let i = 0; i < 2; i++) await c.chat(c.ids.Ana);
      const { personId } = await prisma.conversation.findUniqueOrThrow({ where: { id: viejo } });
      await escribe(c.accountId, viejo);
      await new Promise((r) => setTimeout(r, 800));
      return (await prisma.conversation.findFirstOrThrow({ where: { personId, status: { not: 'RESOLVED' } } })).assigneeId;
    };
    expect(await vuelve()).toBe(c.ids.Ana);
    await con(c.accountId, { alVolver: 'repartir' });
    expect(await vuelve()).toBe(c.ids.Beto);
  });

  it('el chat nuevo repartido queda abierto y con reloj; si Redzy contesta o propone, no se le quita', async () => {
    const c = await cuenta(EQUIPO);
    await con(c.accountId, { repartirNuevos: true });
    const nuevo = async (redzy: { enabled: boolean; autoReply: boolean; trainingMode: boolean }) => {
      await prisma.aiAgentConfig.upsert({ where: { accountId: c.accountId }, create: { accountId: c.accountId, ...redzy }, update: redzy });
      const person = await prisma.person.create({ data: { accountId: c.accountId, name: 'Cliente nuevo' } });
      const canal = await prisma.channelConnection.findFirstOrThrow({ where: { accountId: c.accountId } });
      await app.get(InboxService).ingestInbound({ accountId: c.accountId, channelId: canal.id, externalMessageId: randomUUID(), timestamp: new Date(), type: 'TEXT', body: 'Hola' } as never, person.id);
      await new Promise((r) => setTimeout(r, 800));
      return prisma.conversation.findFirstOrThrow({ where: { personId: person.id } });
    };
    const sinRedzy = await nuevo({ enabled: false, autoReply: false, trainingMode: false });
    expect(sinRedzy.status).toBe('OPEN');
    expect(sinRedzy.slaDueAt).not.toBeNull();
    const contesta = await nuevo({ enabled: true, autoReply: true, trainingMode: false });
    expect(contesta.assigneeId).toBeNull();
    const propone = await nuevo({ enabled: true, autoReply: true, trainingMode: true });
    expect(propone.assigneeId).not.toBeNull();
    expect(propone.status).toBe('BOT');
  });

  it('sin exigir conexión, con todo el equipo desconectado igual se reparte', async () => {
    const c = await cuenta([{ nombre: 'Ana', rol: 'ADVISOR', presencia: 'OFFLINE' }]);
    await con(c.accountId, { soloConectados: false });
    expect(await dueno(await entregar(c))).toBe(c.ids.Ana);
  });

  it('desconectarse programa el paso de chats y volver lo cancela', async () => {
    const c = await cuenta(EQUIPO);
    await con(c.accountId, { alDesconectarse: 'pasa' });
    const cola = app.get<Queue>(getQueueToken(SLA_QUEUE));
    const poner = async (presence: Presence) => {
      await TenantContext.run({ accountId: c.accountId, userId: c.ids.Ana, role: 'ADVISOR', isPlatformAdmin: false }, async () => await app.get(UsersService).setPresence(presence));
      await new Promise((r) => setTimeout(r, 500));
      return (await cola.getJob(`ausente_${c.accountId}_${c.ids.Ana}`)) ?? null;
    };
    const trabajo = await poner('OFFLINE');
    expect(trabajo?.name).toBe('ausente');
    expect(await poner('ONLINE')).toBeNull();
    // Lo que hará la cola cuando venza: el trabajo llega a pasar los chats.
    const esperando = await c.chat(c.ids.Ana);
    await prisma.conversation.update({ where: { id: esperando }, data: { awaitingSince: new Date(Date.now() - 600_000), slaDueAt: new Date(Date.now() - 60_000) } });
    await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: c.ids.Ana }, data: { presence: 'OFFLINE' } });
    await app.get(SlaProcessor).process({ name: 'ausente', data: { accountId: c.accountId, userId: c.ids.Ana } } as never);
    expect(await dueno(esperando)).toBe(c.ids.Beto);
    // El reloj empieza de cero para quien lo recibe.
    expect((await prisma.conversation.findUniqueOrThrow({ where: { id: esperando } })).slaDueAt!.getTime()).toBeGreaterThan(Date.now());
    // Con los tiempos apagados pasa igual, y el cliente sigue contando como «sin responder».
    await prisma.account.update({ where: { id: c.accountId }, data: { slaEnabled: false } });
    const otro = await c.chat(c.ids.Ana);
    await prisma.conversation.update({ where: { id: otro }, data: { awaitingSince: new Date(), slaDueAt: new Date() } });
    await routing.pasarPorAusencia(c.accountId, c.ids.Ana);
    expect(await dueno(otro)).toBe(c.ids.Beto);
    expect((await prisma.conversation.findUniqueOrThrow({ where: { id: otro } })).awaitingSince).not.toBeNull();
  });

  it('los chats nuevos sin Redzy solo se reparten si la cuenta lo pide', async () => {
    const c = await cuenta(EQUIPO);
    // Redzy apagado: a estos clientes les contesta una persona.
    await prisma.aiAgentConfig.upsert({ where: { accountId: c.accountId }, create: { accountId: c.accountId, enabled: false }, update: { enabled: false } });
    const nuevo = async () => {
      const person = await prisma.person.create({ data: { accountId: c.accountId, name: 'Cliente nuevo' } });
      const canal = await prisma.channelConnection.findFirstOrThrow({ where: { accountId: c.accountId } });
      await app.get(InboxService).ingestInbound({ accountId: c.accountId, channelId: canal.id, externalMessageId: randomUUID(), timestamp: new Date(), type: 'TEXT', body: 'Hola' } as never, person.id);
      // El reparto corre como aviso interno, después de guardar el mensaje.
      await new Promise((r) => setTimeout(r, 800));
      const chat = await prisma.conversation.findFirstOrThrow({ where: { personId: person.id } });
      return chat.assigneeId;
    };
    expect(await nuevo()).toBeNull();
    await con(c.accountId, { repartirNuevos: true });
    expect([c.ids.Ana, c.ids.Beto]).toContain(await nuevo());
  });

  it('quien sigue ausente pierde los chats que esperan, solo si la cuenta lo pide', async () => {
    const c = await cuenta(EQUIPO);
    const esperando = await c.chat(c.ids.Ana);
    const atendido = await c.chat(c.ids.Ana);
    await prisma.conversation.update({ where: { id: esperando }, data: { awaitingSince: new Date() } });
    await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: c.ids.Ana }, data: { presence: 'OFFLINE' } });
    await routing.pasarPorAusencia(c.accountId, c.ids.Ana);
    expect(await dueno(esperando)).toBe(c.ids.Ana);
    await con(c.accountId, { alDesconectarse: 'pasa' });
    await routing.pasarPorAusencia(c.accountId, c.ids.Ana);
    expect(await dueno(esperando)).toBe(c.ids.Beto);
    expect(await dueno(atendido)).toBe(c.ids.Ana);
  });

  it('solo propietario y administrador leen y cambian el ajuste de su cuenta', async () => {
    app.getHttpServer();
    const http = () => request(app.getHttpServer());
    const sesion = (await http().post('/auth/login').send({ email: 'daniel@redzilla.co', password: 'Redzy2026!' }).expect(200)).body.accessToken as string;
    const yo = await prisma.membership.findFirstOrThrow({ where: { user: { email: 'daniel@redzilla.co' }, role: 'OWNER' } });
    const antes = (await prisma.account.findUniqueOrThrow({ where: { id: yo.accountId } })).routingRules;
    const pedir = (m: 'get' | 'put') => http()[m]('/routing/rules').set('authorization', `Bearer ${sesion}`).set('x-account-id', yo.accountId);
    await pedir('put').send({ ...REGLAS_POR_DEFECTO, modo: 'turnos' }).expect(200);
    expect((await pedir('get').expect(200)).body.modo).toBe('turnos');
    await pedir('put').send({ ...REGLAS_POR_DEFECTO, modo: 'otro' }).expect(400);
    await prisma.membership.update({ where: { id: yo.id }, data: { role: 'ADVISOR' } });
    try {
      await pedir('get').expect(403);
      await pedir('put').send(REGLAS_POR_DEFECTO).expect(403);
    } finally {
      await prisma.membership.update({ where: { id: yo.id }, data: { role: 'OWNER' } });
      await prisma.account.update({ where: { id: yo.accountId }, data: { routingRules: antes ?? REGLAS_POR_DEFECTO } });
    }
  });
});
