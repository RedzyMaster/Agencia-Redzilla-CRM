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
import { UsersService } from '../src/modules/users/users.service.js';
import { InboxService } from '../src/modules/inbox/inbox.service.js';
import { TenantContext } from '../src/common/context/tenant-context.js';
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

  describe('quien ya no atiende', () => {
    /** Ejecuta como el dueño de la cuenta, como lo haría una petición suya. */
    const comoDueno = <T>(c: { accountId: string; ids: Record<string, string> }, fn: () => Promise<T>) =>
      TenantContext.run({ accountId: c.accountId, userId: c.ids.Olga, role: 'OWNER', isPlatformAdmin: false }, async () => await fn());
    const cambiar = async (c: { accountId: string; ids: Record<string, string> }, nombre: string, cambio: { isActive?: boolean; role?: AccountRole }) => {
      const m = await prisma.membership.findUniqueOrThrow({ where: { accountId_userId: { accountId: c.accountId, userId: c.ids[nombre] } } });
      await comoDueno(c, () => app.get(UsersService).updateMember(m.id, cambio));
    };

    it('no deja asignar a un desactivado, a un observador ni a alguien de otra cuenta', async () => {
      const c = await cuenta([...EQUIPO, { nombre: 'Vera', rol: 'VIEWER' }]);
      const otra = await cuenta([{ nombre: 'Zoe', rol: 'ADVISOR' }]);
      const id = await c.chat(c.ids.Ana);
      await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: c.ids.Beto }, data: { isActive: false } });
      for (const destino of [c.ids.Beto, c.ids.Vera, otra.ids.Zoe]) {
        await expect(comoDueno(c, () => routing.assignManual(id, destino))).rejects.toThrow('no puede recibir chats');
      }
      expect(await dueno(id)).toBe(c.ids.Ana);
    });

    it('al desactivar, sus chats sin resolver pasan a quien está conectado y los resueltos no cambian', async () => {
      const c = await cuenta(EQUIPO);
      const abierto = await c.chat(c.ids.Ana);
      const resuelto = await c.chat(c.ids.Ana);
      await prisma.conversation.update({ where: { id: resuelto }, data: { status: 'RESOLVED' } });
      await cambiar(c, 'Ana', { isActive: false });
      expect(await dueno(abierto)).toBe(c.ids.Beto);
      expect(await dueno(resuelto)).toBe(c.ids.Ana);
      expect(await notas(abierto)).toEqual(['🔁 El chat pasó de Ana a Beto por cobertura.']);
    });

    it('al pasar a observador sin nadie conectado, el chat queda sin asignar con su nota', async () => {
      const c = await cuenta([{ nombre: 'Ana', rol: 'ADVISOR' }, { nombre: 'Beto', rol: 'ADVISOR', presencia: 'OFFLINE' }, { nombre: 'Olga', rol: 'OWNER' }]);
      const id = await c.chat(c.ids.Ana);
      await cambiar(c, 'Ana', { role: 'VIEWER' });
      expect(await dueno(id)).toBeNull();
      expect(await notas(id)).toEqual(['↩️ El chat quedó sin asignar: Ana ya no atiende chats.']);
    });

    it('la entrega de Redzy no deja el chat con quien está desactivado', async () => {
      const c = await cuenta(EQUIPO);
      const id = await c.chat(c.ids.Ana);
      await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: c.ids.Ana }, data: { isActive: false } });
      await routing.handoff(c.accountId, id, { reason: 'Quiere hablar con alguien' });
      expect(await dueno(id)).toBe(c.ids.Beto);
    });

    it('un mensaje de un cliente tampoco lo deja con quien está desactivado', async () => {
      const c = await cuenta(EQUIPO);
      const id = await c.chat(c.ids.Ana);
      await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: c.ids.Ana }, data: { isActive: false } });
      await routing.onMessageReceived({ accountId: c.accountId, payload: { conversationId: id, humanHandling: true, isNewConversation: true } } as never);
      expect(await dueno(id)).toBe(c.ids.Beto);
    });

    /** El cliente del chat vuelve a escribir, por el mismo camino que un mensaje real. */
    async function escribeOtraVez(conversationId: string) {
      const c = await prisma.conversation.findUniqueOrThrow({ where: { id: conversationId } });
      await app.get(InboxService).ingestInbound({ accountId: c.accountId, channelId: c.channelId, externalMessageId: randomUUID(), timestamp: new Date(), type: 'TEXT', body: 'Hola otra vez' } as never, c.personId);
      return prisma.conversation.findFirstOrThrow({ where: { personId: c.personId, status: { not: 'RESOLVED' } } });
    }

    it.each([['desactivada', { isActive: false }], ['observadora', { role: 'VIEWER' as const }]])('un cliente antiguo que vuelve a escribir no cae en una persona %s', async (_nombre, cambio) => {
      const c = await cuenta(EQUIPO);
      const viejo = await c.chat(c.ids.Ana);
      await prisma.conversation.update({ where: { id: viejo }, data: { status: 'RESOLVED' } });
      await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: c.ids.Ana }, data: cambio });
      const nuevo = await escribeOtraVez(viejo);
      expect(nuevo.id).not.toBe(viejo);
      expect(nuevo.assigneeId).toBeNull();
    });

    it('quien sigue atendiendo conserva a su cliente cuando vuelve a escribir', async () => {
      const c = await cuenta(EQUIPO);
      const viejo = await c.chat(c.ids.Ana);
      await prisma.conversation.update({ where: { id: viejo }, data: { status: 'RESOLVED' } });
      expect((await escribeOtraVez(viejo)).assigneeId).toBe(c.ids.Ana);
    });

    it('la respuesta a una difusión reabre el chat sin dárselo a quien está desactivado', async () => {
      const c = await cuenta(EQUIPO);
      const viejo = await c.chat(c.ids.Ana);
      const { personId, channelId } = await prisma.conversation.update({ where: { id: viejo }, data: { status: 'RESOLVED', lastMessageAt: new Date(Date.now() - 60_000) } });
      const silencioso = await prisma.conversation.create({ data: { accountId: c.accountId, personId, channelId, status: 'RESOLVED' } });
      await prisma.message.create({
        data: { accountId: c.accountId, conversationId: silencioso.id, direction: 'OUTBOUND', senderType: 'SYSTEM', type: 'TEXT', body: 'Promo', status: 'SENT', clientId: `bc:${randomUUID()}`, payload: { broadcast: { id: 'difusion-prueba', name: 'Promo' } } },
      });
      await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: c.ids.Ana }, data: { isActive: false } });
      const reabierto = await escribeOtraVez(viejo);
      expect(reabierto.id).toBe(silencioso.id);
      expect(reabierto.assigneeId).toBeNull();
    });

    it('quien responde en un chat de una persona desactivada se queda con él', async () => {
      const c = await cuenta(EQUIPO);
      const id = await c.chat(c.ids.Ana);
      await prisma.conversation.update({ where: { id }, data: { status: 'RESOLVED' } });
      const { personId } = await prisma.conversation.update({ where: { id }, data: { lastInboundAt: new Date() } });
      await prisma.personIdentifier.create({ data: { accountId: c.accountId, personId, type: 'PHONE', value: `57300${Date.now()}` } });
      await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: c.ids.Ana }, data: { isActive: false } });
      await TenantContext.run({ accountId: c.accountId, userId: c.ids.Beto, role: 'MANAGER', isPlatformAdmin: false }, async () => await app.get(InboxService).sendFromUser(id, { type: 'TEXT', body: 'Hola' }));
      expect(await dueno(id)).toBe(c.ids.Beto);
    });

    it('al desactivar se sueltan todos sus chats sin resolver, también los de Redzy, y solo los de esa cuenta', async () => {
      const c = await cuenta(EQUIPO);
      const otra = await cuenta([{ nombre: 'Zoe', rol: 'ADVISOR' }]);
      await prisma.membership.create({ data: { accountId: otra.accountId, userId: c.ids.Ana, role: 'ADVISOR' } });
      const ids = [await c.chat(c.ids.Ana), await c.chat(c.ids.Ana), await c.chat(c.ids.Ana)];
      await prisma.conversation.update({ where: { id: ids[2] }, data: { status: 'BOT' } });
      const ajeno = await otra.chat(c.ids.Ana);
      await cambiar(c, 'Ana', { isActive: false });
      for (const id of ids) expect(await dueno(id)).toBe(c.ids.Beto);
      expect(await dueno(ajeno)).toBe(c.ids.Ana);
      // Desactivada en una cuenta, en la otra sigue atendiendo: la entrega no le quita el chat.
      await routing.handoff(otra.accountId, ajeno, { reason: 'Quiere hablar con alguien' });
      expect(await dueno(ajeno)).toBe(c.ids.Ana);
    });

    it('la entrega de Redzy no deja el chat ni el seguimiento con quien pasó a observador', async () => {
      const c = await cuenta(EQUIPO);
      const id = await c.chat(c.ids.Ana);
      await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: c.ids.Ana }, data: { role: 'VIEWER' } });
      await routing.handoff(c.accountId, id, { reason: 'Quiere hablar con alguien' });
      expect(await dueno(id)).toBe(c.ids.Beto);
      expect(await prisma.task.count({ where: { accountId: c.accountId, assigneeId: c.ids.Ana } })).toBe(0);
    });

    it('quien entra como agencia puede tomar un chat y lo conserva', async () => {
      const c = await cuenta(EQUIPO);
      const agencia = await prisma.user.create({ data: { email: `agencia-${randomUUID().slice(0, 8)}@reparto.test`, name: 'Agencia', passwordHash: 'x' } });
      usuarios.push(agencia.id);
      const { agencyId } = await prisma.account.findUniqueOrThrow({ where: { id: c.accountId }, select: { agencyId: true } });
      await prisma.agencyMember.create({ data: { agencyId, userId: agencia.id } });
      const id = await c.chat();
      await TenantContext.run({ accountId: c.accountId, userId: agencia.id, role: 'ADMIN', isPlatformAdmin: false }, async () => await routing.assignManual(id, agencia.id));
      await routing.handoff(c.accountId, id, { reason: 'Quiere hablar con alguien' });
      expect(await dueno(id)).toBe(agencia.id);
    });

    it('un permiso que se quitó no vuelve al cambiar entre gerente y asesor ni al pedirlo apagado', async () => {
      const c = await cuenta([...EQUIPO, { nombre: 'Vera', rol: 'VIEWER' }]);
      const permisos = (nombre: string) => prisma.membership.findFirstOrThrow({ where: { accountId: c.accountId, userId: c.ids[nombre] } });
      await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: c.ids.Ana }, data: { canSendBroadcasts: false } });
      await cambiar(c, 'Ana', { role: 'MANAGER' });
      expect(await permisos('Ana')).toMatchObject({ canSendBroadcasts: false });
      await cambiar(c, 'Vera', { role: 'ADVISOR', canSendBroadcasts: false } as never);
      expect(await permisos('Vera')).toMatchObject({ canManageTemplates: true, canSendBroadcasts: false });
    });

    it('gerente y asesor invitados quedan con plantillas y difusiones; el observador no', async () => {
      for (const [rol, esperado] of [['ADVISOR', true], ['MANAGER', true], ['VIEWER', false]] as const) {
        // Una cuenta por cargo: así no se llega al tope de personas del plan.
        const c = await cuenta([{ nombre: 'Olga', rol: 'OWNER' }]);
        const email = `${rol.toLowerCase()}-${randomUUID().slice(0, 8)}@reparto.test`;
        await comoDueno(c, () => app.get(UsersService).invite(email, rol));
        expect(await prisma.invitation.findFirstOrThrow({ where: { accountId: c.accountId, email } })).toMatchObject({ canManageTemplates: esperado, canSendBroadcasts: esperado });
      }
    });

    it('quien deja de ser observador recibe los permisos de envío', async () => {
      const c = await cuenta([...EQUIPO, { nombre: 'Vera', rol: 'VIEWER' }]);
      await cambiar(c, 'Vera', { role: 'ADVISOR' });
      expect(await prisma.membership.findFirstOrThrow({ where: { accountId: c.accountId, userId: c.ids.Vera } })).toMatchObject({ canManageTemplates: true, canSendBroadcasts: true });
    });
  });

});
