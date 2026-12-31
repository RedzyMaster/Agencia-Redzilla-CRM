/** «Pausarse cuando responde una persona»: encendido (de fábrica) Redzy se pausa; apagado sigue atendiendo. El modelo se simula. */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { AgentService } from '../src/modules/ai/agent.service.js';
import { AiGatewayService } from '../src/modules/ai/ai-gateway.service.js';
import { InboxService } from '../src/modules/inbox/inbox.service.js';

describe('Redzy cuando responde una persona', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let token = '';
  let accountId = '';
  let canalId = '';
  let agente = '';
  let copia: Record<string, unknown> | null = null;
  let consecutivo = 0;
  const personas: string[] = [];
  const base = String(Date.now()).slice(-6);

  const pedir = (metodo: 'get' | 'post' | 'put', ruta: string) => request(app.getHttpServer())[metodo](`/api${ruta}`).set({ authorization: `Bearer ${token}`, 'x-account-id': accountId });
  const turno = (id: string) => app.get(AgentService).runTurn(accountId, id, 'reply');
  const chat = (id: string) => prisma.conversation.findUniqueOrThrow({ where: { id }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
  const deRedzy = async (id: string) => (await chat(id)).messages.filter((m) => m.senderType === 'AI' && m.type !== 'NOTE').length;
  const cliente = (conversationId: string, body: string) => prisma.message.create({ data: { accountId, conversationId, direction: 'INBOUND', senderType: 'CONTACT', body, status: 'DELIVERED' } });
  const asesor = async (id: string) => {
    const res = await pedir('post', `/conversations/${id}/messages`).send({ type: 'TEXT', body: 'Hola, soy del equipo' });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
  };

  async function chatNuevo() {
    await prisma.aiAgent.update({ where: { id: agente }, data: { enabled: false } });
    const telefono = `57318${base}${consecutivo++}`;
    await pedir('post', '/dev/simulate/inbound').send({ channelId: canalId, phone: telefono, text: '¿Cuánto vale?' }).expect(202);
    for (let i = 0; i < 80; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const c = await prisma.conversation.findFirst({ where: { accountId, person: { identifiers: { some: { value: { contains: telefono } } } } } });
      if (!c?.lastInboundAt) continue; // el mensaje ya quedó guardado: antes, la ventana de 24 h aún está cerrada
      personas.push(c.personId);
      await prisma.aiAgent.update({ where: { id: agente }, data: { enabled: true } });
      return c.id;
    }
    throw new Error('El mensaje de prueba no llegó');
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'daniel@redzilla.co', password: 'Redzy2026!' }).expect(200);
    token = res.body.accessToken as string;
    accountId = res.body.user.accounts[0].id as string;
    await prisma.aiAgent.deleteMany({ where: { accountId } });
    copia = await prisma.aiAgentConfig.findUnique({ where: { accountId } });
    const ajustes = { enabled: false, autoReply: true, trainingMode: false, name: 'Ventas', instructions: 'Vende', knowledgeBase: 'Plan A 100', monthlyBudgetUsd: null };
    await prisma.aiAgentConfig.upsert({ where: { accountId }, create: { accountId, ...ajustes }, update: ajustes });
    canalId = (await prisma.channelConnection.findFirstOrThrow({ where: { accountId, type: 'WHATSAPP' }, orderBy: { createdAt: 'asc' } })).id;
    vi.spyOn(app.get(AiGatewayService), 'run').mockImplementation((async () => ({ data: { reply: 'Claro', handoff: false, handoffReason: null, summary: '', score: 0, qualification: [], tags: [], nextAction: null }, text: 'Claro', model: 'mock' })) as never);
    agente = ((await pedir('get', '/ai/agents').expect(200)).body as { id: string }[])[0].id;
    await pedir('put', `/ai/agents/${agente}`).send({ state: 'ACTIVE', replyDelaySeconds: 120 }).expect(200);
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    const chats = (await prisma.conversation.findMany({ where: { accountId, personId: { in: personas } }, select: { id: true } })).map((c) => c.id);
    await prisma.task.deleteMany({ where: { accountId, conversationId: { in: chats } } });
    await prisma.opportunity.deleteMany({ where: { personId: { in: personas } } });
    await prisma.message.deleteMany({ where: { conversationId: { in: chats } } });
    await prisma.conversation.deleteMany({ where: { id: { in: chats } } });
    await prisma.person.deleteMany({ where: { id: { in: personas } } });
    await prisma.aiAgent.deleteMany({ where: { accountId } });
    if (copia) await prisma.aiAgentConfig.update({ where: { accountId }, data: copia as never });
    await app.close();
  });

  it('viene encendido: la respuesta de un asesor pausa a Redzy en ese chat', async () => {
    expect((await pedir('get', `/ai/agents/${agente}`).expect(200)).body.pauseOnHumanReply).toBe(true);
    const id = await chatNuevo();
    await asesor(id);
    expect((await chat(id)).aiState).toBe('PAUSED');
  });

  const delTelefono = async (id: string) => {
    const c = await prisma.conversation.findUniqueOrThrow({ where: { id } });
    await app.get(InboxService).ingestFromPhone({ accountId, channelId: c.channelId, externalMessageId: `eco-${id}`, direction: 'OUTBOUND', type: 'TEXT', body: 'Desde el celular', timestamp: new Date().toISOString() } as never, c.personId, { sinEsperar: true });
  };

  it('apagado y el agente sin contestar solo: la respuesta de la persona deja el chat abierto', async () => {
    await pedir('put', `/ai/agents/${agente}`).send({ pauseOnHumanReply: false }).expect(200);
    const id = await chatNuevo();
    await pedir('put', `/ai/agents/${agente}`).send({ state: 'OFF' }).expect(200);
    await asesor(id);
    expect((await chat(id)).status).toBe('OPEN');
    await pedir('put', `/ai/agents/${agente}`).send({ state: 'ACTIVE' }).expect(200);
  });

  it('apagado: responder desde el teléfono tampoco pausa; encendido sí', async () => {
    await pedir('put', `/ai/agents/${agente}`).send({ pauseOnHumanReply: false }).expect(200);
    const sigue = await chatNuevo();
    await delTelefono(sigue);
    expect(await chat(sigue)).toMatchObject({ aiState: 'ATTENDING', status: 'BOT' });
    await pedir('put', `/ai/agents/${agente}`).send({ pauseOnHumanReply: true }).expect(200);
    const para = await chatNuevo();
    await delTelefono(para);
    expect((await chat(para)).aiState).toBe('PAUSED');
  });

  it('al duplicar el agente se copia el ajuste', async () => {
    await pedir('put', `/ai/agents/${agente}`).send({ pauseOnHumanReply: false }).expect(200);
    const copiaDe = (await pedir('post', `/ai/agents/${agente}/duplicate`).send({}).expect(201)).body as { id: string; pauseOnHumanReply: boolean };
    expect(copiaDe.pauseOnHumanReply).toBe(false);
    await pedir('delete', `/ai/agents/${copiaDe.id}`).expect(200);
  });

  it('apagado: Redzy sigue, no contesta al asesor y contesta lo siguiente del cliente', async () => {
    expect((await pedir('put', `/ai/agents/${agente}`).send({ pauseOnHumanReply: false }).expect(200)).body.pauseOnHumanReply).toBe(false);
    const id = await chatNuevo();
    await asesor(id);
    expect(await chat(id)).toMatchObject({ aiState: 'ATTENDING', status: 'BOT' });
    expect((await chat(id)).messages.filter((m) => m.type === 'NOTE')).toEqual([]);
    // La respuesta que estaba agendada para el primer mensaje ya no sale: lo contestó el asesor.
    await turno(id);
    expect(await deRedzy(id)).toBe(0);
    await cliente(id, '¿Y envían a Cali?');
    await turno(id);
    expect(await deRedzy(id)).toBe(1);
  });
});
