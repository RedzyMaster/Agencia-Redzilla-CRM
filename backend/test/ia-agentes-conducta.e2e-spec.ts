/**
 * Cómo se porta la IA cuando la cuenta ya tiene agentes guardados (todas, después de actualizar): turno, cola, bandeja,
 * análisis nocturno, entrenamiento, canal nuevo y la pantalla de siempre. El modelo se simula.
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { AgentService } from '../src/modules/ai/agent.service.js';
import { AiGatewayService } from '../src/modules/ai/ai-gateway.service.js';
import { AiInsightsService } from '../src/modules/ai/ai-insights.service.js';

describe('Conducta con varios agentes', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  type Sesion = { token: string; accountId: string };
  let duena: Sesion, asesor: Sesion, observador: Sesion, gerente: Sesion, ajena: Sesion;
  let canalId = '';
  let conversationId = '';
  let ventas = '';
  let copia: Record<string, unknown> | null = null;
  const telefono = `57311${String(Date.now()).slice(-7)}`;
  let pedidos: string[] = [];
  const canalesCreados: string[] = [];

  const login = async (email: string): Promise<Sesion> => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    return { token: res.body.accessToken as string, accountId: res.body.user.accounts[0].id as string };
  };
  const pedir = (u: Sesion, metodo: 'get' | 'post' | 'put' | 'delete', ruta: string) =>
    request(app.getHttpServer())[metodo](`/api${ruta}`).set({ authorization: `Bearer ${u.token}`, 'x-account-id': u.accountId });
  const agentes = async () => (await pedir(duena, 'get', '/ai/agents').expect(200)).body as { id: string; name: string; state: string; channelIds: string[] }[];
  const poner = (id: string, cambios: object) => pedir(duena, 'put', `/ai/agents/${id}`).send(cambios).expect(200);
  const mensajesDeIa = () => prisma.message.count({ where: { conversationId, senderType: 'AI' } });
  const propuestas = () => prisma.aiSuggestion.count({ where: { conversationId } });
  const turno = () => app.get(AgentService).runTurn(duena.accountId, conversationId, 'reply');

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    duena = await login('daniel@redzilla.co');
    asesor = await login('asesor1@redzilla.co');
    observador = await login('observador@redzilla.co');
    gerente = await login('gerente@redzilla.co');
    ajena = await login('dueno@sonrisa.co');
    const { accountId } = duena;
    await prisma.aiAgent.deleteMany({ where: { accountId } });
    copia = await prisma.aiAgentConfig.findUnique({ where: { accountId } });
    const ajustes = { enabled: false, autoReply: true, trainingMode: false, name: 'Ventas', instructions: 'Vende planes', tone: 'Cercano', knowledgeBase: 'Plan A 100', monthlyBudgetUsd: null };
    await prisma.aiAgentConfig.upsert({ where: { accountId }, create: { accountId, ...ajustes }, update: ajustes });
    canalId = (await prisma.channelConnection.findFirstOrThrow({ where: { accountId, type: 'WHATSAPP' }, orderBy: { createdAt: 'asc' } })).id;
    vi.spyOn(app.get(AiGatewayService), 'run').mockImplementation((async (_ctx: unknown, pedido: { system: string }) => {
      pedidos.push(pedido.system);
      return { data: { reply: 'Claro', handoff: false, handoffReason: null, summary: '', score: 0, qualification: [], tags: [], animo: 'NEUTRO', problema: null, seguimiento: null, sugerencia: null, promesa: null, promesaPara: null, promesaCumplida: false }, model: 'mock' };
    }) as never);
    // Con la cuenta apagada entra el mensaje sin que nada se agende.
    await pedir(duena, 'post', '/dev/simulate/inbound').send({ channelId: canalId, phone: telefono, text: '¿Cuánto vale?' }).expect(202);
    for (let i = 0; i < 80 && !conversationId; i++) {
      await new Promise((r) => setTimeout(r, 100));
      conversationId = (await prisma.message.findFirst({ where: { accountId, conversation: { person: { identifiers: { some: { value: { contains: telefono } } } } } }, select: { conversationId: true } }))?.conversationId ?? '';
    }
    expect(conversationId).not.toBe('');
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    const { accountId } = duena;
    const chat = await prisma.conversation.findUnique({ where: { id: conversationId }, select: { personId: true } });
    if (chat) {
      await prisma.aiSuggestion.deleteMany({ where: { conversationId } });
      await prisma.conversationInsight.deleteMany({ where: { conversationId } });
      await prisma.message.deleteMany({ where: { conversationId } });
      await prisma.conversation.delete({ where: { id: conversationId } });
      await prisma.person.delete({ where: { id: chat.personId } });
    }
    await prisma.aiAgent.deleteMany({ where: { accountId } });
    await prisma.aiAgent.deleteMany({ where: { accountId: ajena.accountId } });
    for (const id of canalesCreados) await prisma.channelConnection.delete({ where: { id } });
    if (copia) await prisma.aiAgentConfig.update({ where: { accountId }, data: copia as never });
    await app.close();
  });

  it('el primer agente copia estado, tono y conocimiento de la cuenta', async () => {
    const [a] = await agentes();
    ventas = a.id;
    expect(a).toMatchObject({ name: 'Ventas', state: 'OFF', tone: 'Cercano', knowledgeBase: 'Plan A 100', instructions: 'Vende planes' });
  });

  it('un turno que quedó en cola no llama al modelo si el agente ya está apagado', async () => {
    pedidos = [];
    await turno();
    expect(pedidos).toEqual([]);
    expect(await mensajesDeIa()).toBe(0);
  });

  it('en pruebas, el análisis nocturno no manda el chat de un número sin registrar', async () => {
    await poner(ventas, { state: 'TEST', testPhones: ['573000000000'] });
    await prisma.conversationInsight.deleteMany({ where: { accountId: duena.accountId, conversationId } });
    const soloEste = vi.spyOn(app.get(AiGatewayService), 'run');
    soloEste.mock.calls.length = 0;
    await app.get(AiInsightsService).analizar(duena.accountId);
    expect(soloEste.mock.calls).toEqual([]);
  });

  it('en «con revisión» el turno propone con las instrucciones del agente y no envía', async () => {
    await poner(ventas, { state: 'REVIEW' });
    pedidos = [];
    await turno();
    expect(pedidos[0]).toContain('Vende planes');
    expect(await propuestas()).toBe(1);
    expect(await mensajesDeIa()).toBe(0);
  });

  it('en «con revisión», que una persona escriba no pausa a la IA', async () => {
    await pedir(duena, 'post', `/conversations/${conversationId}/messages`).send({ type: 'TEXT', body: 'Hola' }).expect(201);
    expect((await prisma.conversation.findUniqueOrThrow({ where: { id: conversationId } })).aiState).toBe('ATTENDING');
  });

  it('el entrenamiento devuelve cada agente a como estaba, y «encendido» es que todos revisan', async () => {
    const revision = (await pedir(duena, 'post', '/ai/agents').send({ name: 'Revisado' }).expect(201)).body as { id: string };
    await poner(revision.id, { state: 'REVIEW' });
    await poner(ventas, { state: 'ACTIVE' });
    expect((await pedir(duena, 'get', '/ai/training').expect(200)).body).toMatchObject({ trainingMode: false });
    const estados = async () => (await agentes()).map((a) => a.state);
    await pedir(duena, 'put', '/ai/training-mode').send({ enabled: true }).expect(200);
    expect(await estados()).toEqual(['REVIEW', 'REVIEW']);
    await pedir(duena, 'put', '/ai/training-mode').send({ enabled: false }).expect(200);
    expect(await estados()).toEqual(['ACTIVE', 'REVIEW']);
  });

  it('con agentes guardados, un asesor no los suelta a responder solos', async () => {
    await poner(ventas, { state: 'REVIEW' });
    await pedir(asesor, 'put', '/ai/training-mode').send({ enabled: false }).expect(403);
    expect((await agentes())[0].state).toBe('REVIEW');
  });

  it('asesor y observador no crean, cambian, duplican ni borran', async () => {
    for (const u of [asesor, observador]) {
      await pedir(u, 'get', `/ai/agents/${ventas}`).expect(403);
      await pedir(u, 'post', '/ai/agents').send({ name: 'X' }).expect(403);
      await pedir(u, 'put', `/ai/agents/${ventas}`).send({ state: 'ACTIVE' }).expect(403);
      await pedir(u, 'put', `/ai/agents/${ventas}/channels`).send({ channelIds: [] }).expect(403);
      await pedir(u, 'post', `/ai/agents/${ventas}/duplicate`).expect(403);
      await pedir(u, 'delete', `/ai/agents/${ventas}`).expect(403);
    }
  });

  it('la pantalla de siempre lee y guarda en el primer agente, y el tope mensual en la cuenta', async () => {
    await poner(ventas, { instructions: 'Solo del agente' });
    expect((await pedir(duena, 'get', '/ai/config').expect(200)).body).toMatchObject({ instructions: 'Solo del agente' });
    await pedir(duena, 'put', '/ai/config').send({ monthlyBudgetUsd: 7 }).expect(200);
    expect((await pedir(duena, 'get', '/ai/config').expect(200)).body).toMatchObject({ monthlyBudgetUsd: 7 });
  });

  it('el chat de prueba usa las instrucciones de ese agente y recuerda lo anterior', async () => {
    const otro = (await agentes())[1].id;
    await poner(otro, { instructions: 'Atiende soporte' });
    pedidos = [];
    const res = await pedir(gerente, 'post', `/ai/agents/${otro}/preview`)
      .send({ message: '¿Y el segundo?', history: [{ role: 'user', content: 'Hola' }, { role: 'assistant', content: '¡Hola!' }] })
      .expect(200);
    expect(res.body.reply).toBe('Claro');
    expect(pedidos[0]).toContain('Atiende soporte');
    expect(vi.mocked(app.get(AiGatewayService).run).mock.lastCall![1].messages.map((m) => m.content)).toEqual(['Hola', '¡Hola!', '¿Y el segundo?']);
    await pedir(asesor, 'post', `/ai/agents/${otro}/preview`).send({ message: 'x' }).expect(403);
    await pedir(ajena, 'post', `/ai/agents/${otro}/preview`).send({ message: 'x' }).expect(404);
  });

  it('en pruebas responde al número registrado y a ningún otro', async () => {
    await poner(ventas, { state: 'TEST', testPhones: [telefono] });
    await prisma.conversation.update({ where: { id: conversationId }, data: { aiState: 'ATTENDING', status: 'BOT', aiEnabled: true, assigneeId: null } });
    await prisma.message.create({ data: { accountId: duena.accountId, conversationId, direction: 'INBOUND', senderType: 'CONTACT', type: 'TEXT', body: '¿Siguen ahí?' } });
    const antes = await mensajesDeIa();
    await turno();
    expect(await mensajesDeIa()).toBe(antes + 1);
    await poner(ventas, { testPhones: ['573000000000'] });
    await prisma.message.create({ data: { accountId: duena.accountId, conversationId, direction: 'INBOUND', senderType: 'CONTACT', type: 'TEXT', body: '¿Y ahora?' } });
    pedidos = [];
    await turno();
    expect(pedidos).toEqual([]);
    expect(await mensajesDeIa()).toBe(antes + 1);
  });

  it('el chat de prueba lee un archivo como en un chat real, sin guardar nada', async () => {
    const leer = vi.spyOn(app.get(AiGatewayService), 'readFile').mockResolvedValue('Un comprobante [por 100]');
    const contar = async () => [await prisma.message.count({ where: { accountId: duena.accountId } }), await prisma.messageAttachment.count({ where: { accountId: duena.accountId } })];
    const antes = await contar();
    const subir = (u: Sesion, tipo: string) => pedir(u, 'post', `/ai/agents/${ventas}/preview/file`).set('content-type', tipo).send(Buffer.from('datos'));
    const res = await subir(gerente, 'image/png').expect(200);
    expect(res.body).toEqual({ ok: true, content: '[El cliente envió una imagen. Lo que se ve: «Un comprobante (por 100)»]' });
    expect((await subir(duena, 'video/mp4').expect(200)).body).toEqual({ ok: true, content: '[El cliente envió un video. Lo que se ve y se oye: «Un comprobante (por 100)»]' });
    expect((await subir(duena, 'video/x-matroska').expect(200)).body).toMatchObject({ ok: false, reason: expect.stringMatching(/formato/) });
    expect(leer).toHaveBeenCalledTimes(2);
    expect(await contar()).toEqual(antes);
    await subir(asesor, 'image/png').expect(403);
    await subir(ajena, 'image/png').expect(404);
    expect(leer).toHaveBeenCalledTimes(2);
  });

  it('el chat de prueba entiende una ubicación', async () => {
    const res = await pedir(duena, 'post', `/ai/agents/${ventas}/preview`).send({ location: { lat: 1.2136, lng: -77.2811 } }).expect(200);
    expect(res.body.sent).toBe('[El cliente envió una ubicación: 1.2136, -77.2811]');
    expect(vi.mocked(app.get(AiGatewayService).run).mock.lastCall![1].messages.at(-1)!.content).toBe(res.body.sent);
    await pedir(duena, 'post', `/ai/agents/${ventas}/preview`).send({}).expect(400);
    await pedir(duena, 'post', `/ai/agents/${ventas}/preview`).send({ location: { lat: 200, lng: 0 } }).expect(400);
  });

  it('quitarle los canales a un agente lo deja sin ellos', async () => {
    await pedir(duena, 'put', `/ai/agents/${ventas}/channels`).send({ channelIds: [] }).expect(200);
    expect((await agentes()).find((a) => a.id === ventas)!.channelIds).toEqual([]);
  });

  it('un canal nuevo queda con el agente cuando solo hay uno', async () => {
    for (const a of (await agentes()).slice(1)) await pedir(duena, 'delete', `/ai/agents/${a.id}`).expect(200);
    const res = await pedir(duena, 'post', '/channels').send({ type: 'WEBCHAT', name: 'Web de prueba', externalId: `e2e-${telefono}`, simulated: true }).expect(201);
    canalesCreados.push(res.body.id as string);
    expect((await agentes())[0].channelIds).toContain(res.body.id);
  });

  const entrena = (u: Sesion, enabled: boolean) => pedir(u, 'put', '/ai/training-mode').send({ enabled }).expect(200);
  const estadoDelAgente = async (id: string) => (await agentes()).find((a) => a.id === id)!.state;

  it('cada canal contesta con las instrucciones de su agente, no con las del primero', async () => {
    const soporte = (await pedir(duena, 'post', '/ai/agents').send({ name: 'Soporte B' }).expect(201)).body as { id: string };
    await poner(soporte.id, { state: 'ACTIVE', instructions: 'Atiende el canal B', knowledgeBase: 'Garantía de un año' });
    await poner(ventas, { state: 'ACTIVE' });
    await pedir(duena, 'put', `/ai/agents/${soporte.id}/channels`).send({ channelIds: [canalId] }).expect(200);
    await prisma.conversation.update({ where: { id: conversationId }, data: { aiState: 'ATTENDING', status: 'BOT', aiEnabled: true, assigneeId: null } });
    await prisma.message.create({ data: { accountId: duena.accountId, conversationId, direction: 'INBOUND', senderType: 'CONTACT', type: 'TEXT', body: '¿Tiene garantía?' } });
    pedidos = [];
    await turno();
    expect(pedidos[0]).toContain('Atiende el canal B');
    expect(pedidos[0]).toContain('Garantía de un año');
    expect(pedidos[0]).not.toContain('Solo del agente');
    await pedir(duena, 'delete', `/ai/agents/${soporte.id}`).expect(200);
    await pedir(duena, 'put', `/ai/agents/${ventas}/channels`).send({ channelIds: [canalId] }).expect(200);
  });

  it('en pruebas, el número sin registrar queda esperando a una persona', async () => {
    // Los ajustes viejos dicen «responde sola»: con agentes guardados no deben contar.
    await prisma.aiAgentConfig.update({ where: { accountId: duena.accountId }, data: { enabled: true, autoReply: true, trainingMode: false } });
    await poner(ventas, { state: 'TEST', testPhones: ['573000000000'] });
    await prisma.conversation.update({ where: { id: conversationId }, data: { aiState: 'ATTENDING', status: 'BOT', aiEnabled: true, assigneeId: null, awaitingSince: null } });
    await pedir(duena, 'post', '/dev/simulate/inbound').send({ channelId: canalId, phone: telefono, text: '¿Me atienden?' }).expect(202);
    let esperando: Date | null = null;
    for (let i = 0; i < 80 && !esperando; i++) {
      await new Promise((r) => setTimeout(r, 100));
      esperando = (await prisma.conversation.findUniqueOrThrow({ where: { id: conversationId } })).awaitingSince;
    }
    expect(esperando).not.toBeNull();
    await prisma.aiAgentConfig.update({ where: { accountId: duena.accountId }, data: { enabled: false } });
  });

  it('el análisis nocturno sí lee lo que atiende un agente encendido', async () => {
    await poner(ventas, { state: 'ACTIVE' });
    await prisma.conversationInsight.deleteMany({ where: { accountId: duena.accountId, conversationId } });
    const run = vi.spyOn(app.get(AiGatewayService), 'run');
    run.mock.calls.length = 0;
    await app.get(AiInsightsService).analizar(duena.accountId);
    expect(run.mock.calls.length).toBeGreaterThan(0);
  });

  it('encender el entrenamiento despierta solo si lo pide el dueño y todos estaban apagados', async () => {
    await poner(ventas, { state: 'OFF' });
    await entrena(asesor, true);
    expect(await estadoDelAgente(ventas)).toBe('OFF');
    await entrena(duena, false);
    await entrena(duena, true);
    expect(await estadoDelAgente(ventas)).toBe('REVIEW');
    await entrena(duena, false);
    const aparte = (await pedir(duena, 'post', '/ai/agents').send({ name: 'Aparte' }).expect(201)).body as { id: string };
    await poner(ventas, { state: 'ACTIVE' });
    await entrena(duena, true);
    expect(await estadoDelAgente(aparte.id)).toBe('OFF');
    await entrena(duena, false);
    await pedir(duena, 'delete', `/ai/agents/${aparte.id}`).expect(200);
  });

  it('lo que se elige en un agente durante el entrenamiento se queda al apagarlo', async () => {
    const otro = (await pedir(duena, 'post', '/ai/agents').send({ name: 'Segundo' }).expect(201)).body as { id: string };
    await poner(otro.id, { state: 'ACTIVE' });
    await poner(ventas, { state: 'ACTIVE' });
    await entrena(duena, true);
    await poner(ventas, { state: 'REVIEW' });
    await entrena(duena, false);
    expect(await estadoDelAgente(ventas)).toBe('REVIEW');
    expect(await estadoDelAgente(otro.id)).toBe('ACTIVE');
    await pedir(duena, 'delete', `/ai/agents/${otro.id}`).expect(200);
  });

  it('el primer agente de una cuenta sin agentes conserva entrenamiento y «solo apoya»', async () => {
    const { accountId } = duena;
    await prisma.aiAgent.deleteMany({ where: { accountId } });
    await prisma.aiAgentConfig.update({ where: { accountId }, data: { enabled: true, autoReply: false, trainingMode: true } });
    const [{ id }] = await agentes();
    expect(await prisma.aiAgent.findUniqueOrThrow({ where: { id } })).toMatchObject({ enabled: true, autoReply: false, trainingMode: true });
    ventas = id;
  });
});
