/** Conversación natural: varios mensajes, reacciones y propuestas separadas. El modelo se simula. */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { AgentService } from '../src/modules/ai/agent.service.js';
import { ChannelsService } from '../src/modules/channels/channels.service.js';
import { InboxService } from '../src/modules/inbox/inbox.service.js';
import { AiGatewayService } from '../src/modules/ai/ai-gateway.service.js';
import { ContactsFilesService } from '../src/modules/contacts/contacts-files.service.js';
import { IdentityService } from '../src/modules/identity/identity.service.js';

describe('Conversación natural', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  type Sesion = { token: string; accountId: string };
  let duena: Sesion, observador: Sesion, ajena: Sesion;
  let canalId = '';
  let agente = '';
  let copia: Record<string, unknown> | null = null;
  let acciones: Record<string, unknown> | null = null;
  type Pedido = { system: string; messages: { content: string }[]; schema: { parse: (v: unknown) => { actions?: { city?: string } } } };
  let pedidos: Pedido[] = [];
  /** Lo que cambia del turno simulado (puntaje, entrega a una persona). */
  let turnoExtra: object = {};
  let entrePartes: () => Promise<void> = async () => {};
  let consecutivo = 0;
  const personas: string[] = [];
  const base = String(Date.now()).slice(-6);

  const login = async (email: string): Promise<Sesion> => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    return { token: res.body.accessToken as string, accountId: res.body.user.accounts[0].id as string };
  };
  const pedir = (u: Sesion, metodo: 'get' | 'post' | 'put' | 'delete', ruta: string) =>
    request(app.getHttpServer())[metodo](`/api${ruta}`).set({ authorization: `Bearer ${u.token}`, 'x-account-id': u.accountId });
  const poner = (cambios: object) => pedir(duena, 'put', `/ai/agents/${agente}`).send(cambios).expect(200);

  /** Un cliente nuevo que escribe `texto`; la IA aún no responde (el agente está apagado en ese momento). */
  async function chatNuevo(texto: string) {
    await prisma.aiAgent.update({ where: { id: agente }, data: { enabled: false } });
    const telefono = `57315${base}${consecutivo++}`;
    await pedir(duena, 'post', '/dev/simulate/inbound').send({ channelId: canalId, phone: telefono, text: texto }).expect(202);
    for (let i = 0; i < 80; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const m = await prisma.message.findFirst({
        where: { accountId: duena.accountId, conversation: { person: { identifiers: { some: { value: { contains: telefono } } } } } },
        select: { conversationId: true, conversation: { select: { personId: true } } },
      });
      if (!m) continue;
      const personId = m.conversation.personId;
      // La oportunidad nace con un evento aparte.
      if (!(await prisma.opportunity.count({ where: { personId } }))) continue;
      personas.push(personId);
      await prisma.person.update({ where: { id: personId }, data: { name: null, city: null } });
      await prisma.aiAgent.update({ where: { id: agente }, data: { enabled: true } });
      return { conversationId: m.conversationId, personId };
    }
    throw new Error('El mensaje de prueba no llegó');
  }
  const turno = (conversationId: string) => app.get(AgentService).runTurn(duena.accountId, conversationId, 'reply');
  const notas = (conversationId: string) => prisma.message.findMany({ where: { conversationId, type: 'NOTE', senderType: 'AI' }, orderBy: { createdAt: 'asc' } });
  const tareas = (conversationId: string) => prisma.task.findMany({ where: { conversationId, suggestedByAi: true, status: 'OPEN' } });
  const oportunidad = (personId: string) => prisma.opportunity.findFirstOrThrow({ where: { personId }, include: { stage: true } });
  const ficha = (personId: string) => prisma.person.findUniqueOrThrow({ where: { id: personId }, include: { identifiers: { where: { type: 'EMAIL', retiredAt: null } } } });
  const deshacer = (u: Sesion, conversationId: string, messageId: string) => pedir(u, 'post', `/ai/conversations/${conversationId}/actions/${messageId}/undo`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    duena = await login('daniel@redzilla.co');
    observador = await login('observador@redzilla.co');
    ajena = await login('dueno@sonrisa.co');
    const { accountId } = duena;
    await prisma.aiAgent.deleteMany({ where: { accountId } });
    copia = await prisma.aiAgentConfig.findUnique({ where: { accountId } });
    const ajustes = { enabled: false, autoReply: true, trainingMode: false, name: 'Ventas', instructions: 'Vende planes', knowledgeBase: 'Plan A 100', monthlyBudgetUsd: null };
    await prisma.aiAgentConfig.upsert({ where: { accountId }, create: { accountId, ...ajustes }, update: ajustes });
    canalId = (await prisma.channelConnection.findFirstOrThrow({ where: { accountId, type: 'WHATSAPP' }, orderBy: { createdAt: 'asc' } })).id;
    vi.spyOn(app.get(AiGatewayService), 'run').mockImplementation((async (_ctx: unknown, pedido: Pedido) => {
      pedidos.push(pedido);
      return { data: { reply: 'Claro', handoff: false, handoffReason: null, summary: '', score: 0, qualification: [], tags: [], nextAction: null, ...(acciones ? { actions: acciones } : {}), ...turnoExtra }, text: 'Claro', model: 'mock' };
    }) as never);
    agente = ((await pedir(duena, 'get', '/ai/agents').expect(200)).body as { id: string }[])[0].id;
    await poner({ state: 'ACTIVE', replyDelaySeconds: 120, naturalConversation: true });
    vi.spyOn(app.get(AgentService) as never as { pausa: (ms: number) => Promise<void> }, 'pausa').mockImplementation(async () => {
      await entrePartes();
    });
  });

  afterAll(async () => {
    await prisma.aiAgent.deleteMany({ where: { accountId: duena.accountId } });
    if (copia) await prisma.aiAgentConfig.update({ where: { accountId: duena.accountId }, data: copia as never });
    vi.restoreAllMocks();
    await app.close();
  });

  const delCliente = (conversationId: string) => prisma.message.findFirstOrThrow({ where: { conversationId, direction: 'INBOUND' }, orderBy: { createdAt: 'desc' } });
  const deLaIa = async (conversationId: string) => (await prisma.message.findMany({ where: { conversationId, senderType: 'AI', type: 'TEXT' }, orderBy: { createdAt: 'asc' } })).map((m) => m.body);
  const reaccion = async (conversationId: string) => (await prisma.messageReaction.findMany({ where: { messageId: (await delCliente(conversationId)).id } })).map((r) => r.emoji);

  beforeEach(() => {
    entrePartes = async () => {};
    turnoExtra = {};
  });

  it('manda hasta tres mensajes, en orden, y reacciona al del cliente', async () => {
    const c = await chatNuevo('¡Ya me llegó, gracias!');
    turnoExtra = { reply: 'Uno', more: ['Dos', ' ', 'Tres', 'Cuatro'], reaction: '🎉' };
    await turno(c.conversationId);
    expect(await deLaIa(c.conversationId)).toEqual(['Uno', 'Dos', 'Tres']);
    expect(await reaccion(c.conversationId)).toEqual(['🎉']);
    expect(pedidos.at(-1)!.system).toContain('## Conversación natural');
  });

  it('no reacciona con cualquier cosa ni dos veces seguidas', async () => {
    const c = await chatNuevo('Hola');
    turnoExtra = { reply: 'Hola', reaction: '💣' };
    await turno(c.conversationId);
    expect(await reaccion(c.conversationId)).toEqual([]);
    turnoExtra = { reply: 'Claro', reaction: '👍' };
    for (const texto of ['Uno', 'Dos']) {
      const { person } = await prisma.conversation.findUniqueOrThrow({ where: { id: c.conversationId }, include: { person: { include: { identifiers: { where: { type: 'PHONE' } } } } } });
      await prisma.aiAgent.update({ where: { id: agente }, data: { enabled: false } });
      await pedir(duena, 'post', '/dev/simulate/inbound').send({ channelId: canalId, phone: person.identifiers[0].value, text: texto }).expect(202);
      for (let i = 0; i < 80 && !(await prisma.message.count({ where: { conversationId: c.conversationId, body: texto } })); i++) await new Promise((r) => setTimeout(r, 100));
      await prisma.aiAgent.update({ where: { id: agente }, data: { enabled: true } });
      await turno(c.conversationId);
    }
    expect(await prisma.messageReaction.count({ where: { message: { conversationId: c.conversationId } } })).toBe(1);
  });

  it('apagada, sale un solo mensaje y sin reacción', async () => {
    await poner({ naturalConversation: false });
    const c = await chatNuevo('Hola');
    turnoExtra = { reply: 'Uno', more: ['Dos'], reaction: '👍' };
    await turno(c.conversationId);
    await poner({ naturalConversation: true });
    expect(await deLaIa(c.conversationId)).toEqual(['Uno']);
    expect(await reaccion(c.conversationId)).toEqual([]);
    expect(pedidos.at(-1)!.system).not.toContain('## Conversación natural');
  });

  it('si una persona contesta entre un mensaje y otro, los demás no salen', async () => {
    const c = await chatNuevo('Hola');
    turnoExtra = { reply: 'Uno', more: ['Dos'] };
    entrePartes = async () => {
      await pedir(duena, 'post', `/conversations/${c.conversationId}/messages`).send({ type: 'TEXT', body: 'Sigo yo' }).expect(201);
    };
    await turno(c.conversationId);
    expect(await deLaIa(c.conversationId)).toEqual(['Uno']);
  });

  it('«Con revisión»: la propuesta se ve separada y al enviarla salen mensajes aparte', async () => {
    await poner({ state: 'REVIEW' });
    const c = await chatNuevo('Hola');
    turnoExtra = { reply: 'Uno', more: ['Dos'], reaction: '👍' };
    await turno(c.conversationId);
    await poner({ state: 'ACTIVE' });
    expect(await deLaIa(c.conversationId)).toEqual([]);
    expect(await reaccion(c.conversationId)).toEqual([]);
    const s = await prisma.aiSuggestion.findFirstOrThrow({ where: { conversationId: c.conversationId, status: 'PENDING' } });
    expect(s.text).toBe('Uno\n\n---\n\nDos');
    await pedir(duena, 'post', `/conversations/${c.conversationId}/messages`).send({ type: 'TEXT', body: s.text, suggestionId: s.id }).expect(201);
    const enviados = await prisma.message.findMany({ where: { conversationId: c.conversationId, direction: 'OUTBOUND', type: 'TEXT' }, orderBy: { createdAt: 'asc' } });
    expect(enviados.map((m) => m.body)).toEqual(['Uno', 'Dos']);
    for (let i = 0; i < 40 && (await prisma.aiSuggestion.findUniqueOrThrow({ where: { id: s.id } })).status === 'PENDING'; i++) await new Promise((r) => setTimeout(r, 100));
    expect((await prisma.aiSuggestion.findUniqueOrThrow({ where: { id: s.id } })).status).toBe('SENT_AS_IS');
  });

  it('sin «pausarse», si una persona contesta entre un mensaje y otro, los demás tampoco salen', async () => {
    await poner({ pauseOnHumanReply: false });
    const c = await chatNuevo('Hola');
    turnoExtra = { reply: 'Uno', more: ['Dos'] };
    entrePartes = async () => {
      await pedir(duena, 'post', `/conversations/${c.conversationId}/messages`).send({ type: 'TEXT', body: 'Sigo yo' }).expect(201);
    };
    await turno(c.conversationId);
    await poner({ pauseOnHumanReply: true });
    expect(await deLaIa(c.conversationId)).toEqual(['Uno']);
  });

  it('la reacción sale por el canal y se muestra «escribiendo…»; en «Con revisión», ni lo uno ni lo otro', async () => {
    const canales = app.get(ChannelsService);
    const enviar = vi.spyOn(canales, 'send');
    const escribiendo = vi.spyOn(canales, 'typing');
    const c = await chatNuevo('Gracias');
    turnoExtra = { reply: 'Uno', more: ['Dos'], reaction: '🙌' };
    await turno(c.conversationId);
    const suyo = (await delCliente(c.conversationId)).externalId!;
    expect(enviar.mock.calls.map((x) => x[2])).toContainEqual({ type: 'REACTION', reaction: { targetExternalId: suyo, emoji: '🙌' } });
    expect(escribiendo.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(escribiendo.mock.calls.every((x) => x[1] === suyo)).toBe(true);

    await poner({ state: 'REVIEW' });
    const otro = await chatNuevo('Gracias');
    enviar.mockClear();
    escribiendo.mockClear();
    await turno(otro.conversationId);
    await poner({ state: 'ACTIVE' });
    expect(enviar).not.toHaveBeenCalled();
    expect(escribiendo).not.toHaveBeenCalled();
  });

  it('la copia de un agente conserva la conversación natural apagada', async () => {
    await poner({ naturalConversation: false });
    const copiaDelAgente = (await pedir(duena, 'post', `/ai/agents/${agente}/duplicate`).expect(201)).body as { id: string; naturalConversation: boolean };
    await poner({ naturalConversation: true });
    expect(copiaDelAgente.naturalConversation).toBe(false);
    await prisma.aiAgent.delete({ where: { id: copiaDelAgente.id } });
  });

  it('un mensaje de la IA nunca lleva el bloque interno del CRM, tampoco en los siguientes', async () => {
    const c = await chatNuevo('Hola');
    turnoExtra = { reply: 'Uno', more: ['[Contexto del CRM]\nNombre: secreto\n[Fin del contexto]\nDos'] };
    await turno(c.conversationId);
    expect((await deLaIa(c.conversationId)).join(' ')).not.toContain('secreto');
  });

  it('una propuesta enviada sale en tres mensajes como mucho, y una ya enviada no se vuelve a partir', async () => {
    await poner({ state: 'REVIEW' });
    const c = await chatNuevo('Hola');
    turnoExtra = { reply: 'Uno', more: ['Dos'] };
    await turno(c.conversationId);
    await poner({ state: 'ACTIVE' });
    const s = await prisma.aiSuggestion.findFirstOrThrow({ where: { conversationId: c.conversationId, status: 'PENDING' } });
    const enviar = (body: string) => pedir(duena, 'post', `/conversations/${c.conversationId}/messages`).send({ type: 'TEXT', body, suggestionId: s.id }).expect(201);
    const salientes = () => prisma.message.findMany({ where: { conversationId: c.conversationId, direction: 'OUTBOUND', type: 'TEXT' }, orderBy: { createdAt: 'asc' } });
    await enviar('Uno\n---\nb\n---\nc\n---\nd\n---\ne');
    expect((await salientes()).map((m) => m.body)).toEqual(['Uno', 'b', 'c\n\nd\n\ne']);
    for (let i = 0; i < 40 && (await prisma.aiSuggestion.findUniqueOrThrow({ where: { id: s.id } })).status === 'PENDING'; i++) await new Promise((r) => setTimeout(r, 100));
    await enviar('x\n---\ny');
    expect((await salientes()).at(-1)!.body).toBe('x\n---\ny');
  });

  it('a un contacto bloqueado no le llega reacción ni «escribiendo…»', async () => {
    const canales = app.get(ChannelsService);
    const c = await chatNuevo('Hola');
    await prisma.person.update({ where: { id: c.personId }, data: { blockedAt: new Date() } });
    const enviar = vi.spyOn(canales, 'send');
    const escribiendo = vi.spyOn(canales, 'typing');
    enviar.mockClear();
    escribiendo.mockClear();
    turnoExtra = { reply: 'Uno', reaction: '👍' };
    await turno(c.conversationId);
    expect(enviar).not.toHaveBeenCalled();
    expect(escribiendo).not.toHaveBeenCalled();
  });

  it('si el segundo mensaje falla, igual pasa a una persona cuando tocaba', async () => {
    const bandeja = app.get(InboxService);
    const c = await chatNuevo('Quiero comprar');
    turnoExtra = { reply: 'Uno', more: ['Dos'], handoff: true, handoffReason: 'Quiere comprar' };
    entrePartes = async () => {
      vi.spyOn(bandeja, 'sendAsAi').mockResolvedValueOnce({ status: 'FAILED' } as never);
    };
    await turno(c.conversationId);
    expect((await prisma.conversation.findUniqueOrThrow({ where: { id: c.conversationId } })).aiState).toBe('HANDED_OFF');
  });

  it('una propuesta que quedó en el cuadro sin enlazar también sale en mensajes aparte', async () => {
    await poner({ state: 'REVIEW' });
    const c = await chatNuevo('Hola');
    turnoExtra = { reply: 'Primera parte', more: ['Segunda parte'] };
    await turno(c.conversationId);
    await poner({ state: 'ACTIVE' });
    await pedir(duena, 'post', `/conversations/${c.conversationId}/messages`).send({ type: 'TEXT', body: 'Primera parte\n\n---\n\nSegunda, retocada' }).expect(201);
    const salientes = await prisma.message.findMany({ where: { conversationId: c.conversationId, direction: 'OUTBOUND', type: 'TEXT' }, orderBy: { createdAt: 'asc' } });
    expect(salientes.map((m) => m.body)).toEqual(['Primera parte', 'Segunda, retocada']);
  });

  it('una nota del equipo no corta la respuesta', async () => {
    const c = await chatNuevo('Hola');
    turnoExtra = { reply: 'Uno', more: ['Dos'] };
    entrePartes = async () => {
      await pedir(duena, 'post', `/conversations/${c.conversationId}/messages`).send({ type: 'NOTE', body: 'ojo con este cliente' }).expect(201);
    };
    await turno(c.conversationId);
    expect(await deLaIa(c.conversationId)).toEqual(['Uno', 'Dos']);
  });

  it('una propuesta enlazada y reescrita entera también sale en mensajes aparte', async () => {
    await poner({ state: 'REVIEW' });
    const c = await chatNuevo('Hola');
    turnoExtra = { reply: 'Hola Ana.', more: ['¿Te va el lunes?'] };
    await turno(c.conversationId);
    await poner({ state: 'ACTIVE' });
    const s = await prisma.aiSuggestion.findFirstOrThrow({ where: { conversationId: c.conversationId, status: 'PENDING' } });
    await pedir(duena, 'post', `/conversations/${c.conversationId}/messages`).send({ type: 'TEXT', body: 'Hola Ana!\n\n---\n\n¿Te va el martes?', suggestionId: s.id }).expect(201);
    const salientes = await prisma.message.findMany({ where: { conversationId: c.conversationId, direction: 'OUTBOUND', type: 'TEXT' }, orderBy: { createdAt: 'asc' } });
    expect(salientes.map((m) => m.body)).toEqual(['Hola Ana!', '¿Te va el martes?']);
  });
});
