/**
 * Un mensaje que llega mientras la IA está contestando recibe su propia respuesta.
 * Recorre lo mismo que un mensaje real (canal simulado: no llega nada a nadie); solo la IA es de mentira y «piensa» a voluntad.
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { AiGatewayService } from '../src/modules/ai/ai-gateway.service.js';
import { InboxService } from '../src/modules/inbox/inbox.service.js';

const telefono = `5734${String(Date.now()).slice(-7)}`;

describe('Un mensaje que llega mientras la IA está contestando', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let token = '';
  let accountId = '';
  let canalId = '';
  let ajustesPrevios: { enabled: boolean; autoReply: boolean; trainingMode: boolean; replyDelaySeconds: number } | null = null;

  const como = () => ({ authorization: `Bearer ${token}`, 'x-account-id': accountId });
  const http = () => request(app.getHttpServer());
  const escribe = (text: string) => http().post('/api/dev/simulate/inbound').set(como()).send({ channelId: canalId, phone: telefono, text }).expect(202);
  const chat = () =>
    prisma.conversation.findFirst({ where: { accountId, person: { identifiers: { some: { value: { contains: telefono } } } } }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
  const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

  async function esperar(f: () => Promise<boolean>, ms = 8000): Promise<boolean> {
    const fin = Date.now() + ms;
    while (Date.now() < fin) {
      if (await f()) return true;
      await pausa(100);
    }
    return false;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    const res = await http().post('/api/auth/login').send({ email: 'gerente@redzilla.co', password: 'Redzy2026!' }).expect(200);
    token = res.body.accessToken as string;
    accountId = res.body.user.accounts[0].id as string;
    canalId = (await prisma.channelConnection.findFirstOrThrow({ where: { accountId, type: 'WHATSAPP' }, orderBy: { createdAt: 'asc' } })).id;
    ajustesPrevios = await prisma.aiAgentConfig.findUnique({ where: { accountId }, select: { enabled: true, autoReply: true, trainingMode: true, replyDelaySeconds: true } });
    const contesta = { enabled: true, autoReply: true, trainingMode: false, replyDelaySeconds: 1 };
    await prisma.aiAgentConfig.upsert({ where: { accountId }, create: { accountId, ...contesta }, update: contesta });
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    if (ajustesPrevios) await prisma.aiAgentConfig.update({ where: { accountId }, data: ajustesPrevios });
    const conv = await chat();
    if (conv) {
      await prisma.message.deleteMany({ where: { conversationId: conv.id } });
      await prisma.conversation.delete({ where: { id: conv.id } });
      await prisma.person.delete({ where: { id: conv.personId } });
    }
    await app.close();
  });

  const respuestas = async () => (await chat())?.messages.filter((m) => m.senderType === 'AI').length ?? 0;

  /** El cliente escribe, y vuelve a escribir mientras la IA aún está contestando lo primero. */
  async function interrumpir(primero: string, segundo: string, segundaRespuesta: string) {
    let terminarDePensar!: () => void;
    const pensando = new Promise<void>((r) => (terminarDePensar = r));
    const pedidos: string[] = [];
    const entrantes = async () => (await chat())?.messages.filter((m) => m.direction === 'INBOUND').length ?? 0;
    const antes = { respuestas: await respuestas(), entrantes: await entrantes() };
    const gateway = app.get(AiGatewayService);
    const original = gateway.run.bind(gateway);
    vi.spyOn(gateway, 'run').mockImplementation((async (...args: Parameters<AiGatewayService['run']>) => {
      const [ctx, pedido] = args;
      if (ctx.task !== 'REPLY') return original(...args);
      pedidos.push(String(pedido.messages.at(-1)?.content ?? ''));
      const vuelta = pedidos.length;
      if (vuelta === 1) await pensando;
      const reply = vuelta === 1 ? 'Primera respuesta' : segundaRespuesta;
      return { data: { reply, handoff: false, handoffReason: null, summary: '', score: 0, qualification: [], tags: [] }, model: 'mock' };
    }) as never);

    await escribe(primero);
    expect(await esperar(async () => pedidos.length === 1)).toBe(true);
    await escribe(segundo);
    expect(await esperar(async () => (await entrantes()) === antes.entrantes + 2)).toBe(true);
    await pausa(500); // el aviso del segundo mensaje llega a la IA mientras la primera respuesta sigue en curso
    terminarDePensar();

    await esperar(async () => pedidos.length === 2);
    await pausa(1000); // que la segunda vuelta termine
    vi.restoreAllMocks();
    const final = (await chat())!;
    return { pedidos, final, contestadas: (await respuestas()) - antes.respuestas, pendiente: final.messages.filter((m) => m.direction === 'INBOUND').at(-1)! };
  }

  it('recibe su propia respuesta y el chat no queda esperando', async () => {
    const { pedidos, final, contestadas } = await interrumpir('¿Cuánto vale?', '¿Y envían a Cali?', 'Sí, a Cali');

    expect({ respuestasDeLaIa: contestadas, sinResponderSinContar: contestadas < 2 && final.awaitingSince === null }).toEqual({
      respuestasDeLaIa: 2,
      sinResponderSinContar: false,
    });
    expect(pedidos[1]).toContain('¿Y envían a Cali?');
    expect(final.awaitingSince).toBeNull();
  }, 30_000);

  it('si esa segunda respuesta no sale, queda sin responder desde que escribió', async () => {
    const { final, contestadas, pendiente } = await interrumpir('¿Tienen garantía?', '¿De cuánto tiempo?', '');

    expect(contestadas).toBe(1);
    expect(final.awaitingSince).toEqual(pendiente.createdAt);
  }, 30_000);

  it('no queda esperando si una persona ya contestó ese mensaje', async () => {
    const conv = (await chat())!;
    const ultimo = conv.messages.filter((m) => m.direction === 'INBOUND').at(-1)!;
    const olvidar = () => prisma.conversation.update({ where: { id: conv.id }, data: { awaitingSince: null } });
    const bandeja = app.get(InboxService);
    await olvidar();
    await bandeja.marcarSinResponder(accountId, conv.id, ultimo.createdAt);
    expect((await chat())!.awaitingSince).toEqual(ultimo.createdAt);

    await prisma.message.create({ data: { accountId, conversationId: conv.id, direction: 'OUTBOUND', senderType: 'USER', type: 'TEXT', body: 'Ya te cuento', status: 'SENT' } });
    await olvidar();
    await bandeja.marcarSinResponder(accountId, conv.id, ultimo.createdAt);
    expect((await chat())!.awaitingSince).toBeNull();
  });
});
