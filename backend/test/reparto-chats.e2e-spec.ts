/**
 * J3 · Reparto de chats entre el equipo, contra la base de pruebas: entrega de Redzy, tiempo vencido y nadie disponible.
 * Cada caso usa una cuenta recién creada, así no toca los datos de la demo.
 */
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { RoutingService } from '../src/modules/routing/routing.service.js';
import type { AccountRole, Presence } from '../src/generated/prisma/client.js';

describe('Reparto de chats (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let routing: RoutingService;
  const cuentas: string[] = [];
  const usuarios: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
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

  it('entrega de Redzy: reparte parejo entre los dos asesores, sin el dueño', async () => {
    const c = await cuenta(EQUIPO);
    const recibidos: string[] = [];
    for (let i = 0; i < 4; i++) {
      const id = await c.chat();
      await routing.handoff(c.accountId, id, { reason: 'Quiere hablar con alguien' });
      recibidos.push((await dueno(id))!);
    }
    expect(recibidos.filter((u) => u === c.ids.Ana)).toHaveLength(2);
    expect(recibidos.filter((u) => u === c.ids.Beto)).toHaveLength(2);
  });

  it('tiempo vencido en un chat sin dueño: lo asigna y la nota no dice «otro asesor»', async () => {
    const c = await cuenta(EQUIPO);
    const id = await c.chat();
    await vencer(c.accountId, id);
    const nuevo = await dueno(id);
    expect([c.ids.Ana, c.ids.Beto]).toContain(nuevo);
    expect(await notas(id)).toEqual([`⏱️ El chat se asignó a ${nuevo === c.ids.Ana ? 'Ana' : 'Beto'} por demora en responder.`]);
  });

  it('tiempo vencido en un chat con dueño: pasa al otro y deja una sola nota', async () => {
    const c = await cuenta(EQUIPO);
    const id = await c.chat(c.ids.Ana);
    await vencer(c.accountId, id);
    expect(await dueno(id)).toBe(c.ids.Beto);
    expect(await notas(id)).toEqual(['⏱️ El chat pasó de Ana a Beto por demora en responder.']);
  });

  it('ocupado y desconectado no reciben', async () => {
    const c = await cuenta([
      { nombre: 'Ana', rol: 'ADVISOR', presencia: 'BUSY' },
      { nombre: 'Beto', rol: 'ADVISOR', presencia: 'OFFLINE' },
      { nombre: 'Caro', rol: 'MANAGER' },
    ]);
    const id = await c.chat();
    await routing.handoff(c.accountId, id, { reason: 'Quiere hablar con alguien' });
    expect(await dueno(id)).toBe(c.ids.Caro);
  });

  it('nadie disponible en la entrega de Redzy: queda sin asignar y el chat lo dice', async () => {
    const c = await cuenta([
      { nombre: 'Ana', rol: 'ADVISOR', presencia: 'OFFLINE' },
      { nombre: 'Olga', rol: 'OWNER' },
    ]);
    const id = await c.chat();
    await routing.handoff(c.accountId, id, { reason: 'Quiere hablar con alguien' });
    expect(await dueno(id)).toBeNull();
    expect(await notas(id)).toContain('🕓 No había nadie disponible: el chat quedó sin asignar.');
    expect(await seguimientos(c.accountId)).toBe(0);
  });

  it('nadie disponible al vencer el tiempo: sigue sin asignar y el chat lo dice', async () => {
    const c = await cuenta([{ nombre: 'Ana', rol: 'ADVISOR', presencia: 'BUSY' }]);
    const id = await c.chat();
    await vencer(c.accountId, id);
    expect(await dueno(id)).toBeNull();
    expect(await notas(id)).toEqual(['⏱️ Respuesta vencida y no hay nadie disponible: el chat sigue sin asignar.']);
  });

  it('cuenta sin asesores ni gerentes: recibe el dueño conectado', async () => {
    const c = await cuenta([{ nombre: 'Olga', rol: 'OWNER' }]);
    const id = await c.chat();
    await routing.handoff(c.accountId, id, { reason: 'Quiere hablar con alguien' });
    expect(await dueno(id)).toBe(c.ids.Olga);
  });

  it('cada cuenta reparte solo entre su equipo', async () => {
    await cuenta([{ nombre: 'Ajeno', rol: 'ADVISOR' }]);
    const c = await cuenta([{ nombre: 'Ana', rol: 'ADVISOR', presencia: 'OFFLINE' }]);
    const id = await c.chat();
    await routing.handoff(c.accountId, id, { reason: 'Quiere hablar con alguien' });
    expect(await dueno(id)).toBeNull();
  });

  it.each([
    ['Básico', 0],
    ['Profesional', 1],
  ])('plan %s: Redzy deja %i seguimiento al entregar', async (plan, cuantos) => {
    const c = await cuenta(EQUIPO, plan);
    const id = await c.chat();
    await routing.handoff(c.accountId, id, { reason: 'Quiere hablar con alguien' });
    expect(await dueno(id)).not.toBeNull();
    expect(await seguimientos(c.accountId)).toBe(cuantos);
  });
});
