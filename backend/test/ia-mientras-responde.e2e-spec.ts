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

  /**
   * El cliente escribe y, cada vez que la IA está pensando, vuelve a escribir (una vez por cada texto de `seguidos`).
   * `responde(n)` es lo que dice el modelo en su pedido número n.
   */
  async function interrumpir(primero: string, seguidos: string[], responde: (vuelta: number) => string, pedidosEsperados: number) {
    const pedidos: string[] = [];
    const entrantes = async () => (await chat())?.messages.filter((m) => m.direction === 'INBOUND').length ?? 0;
    const antes = await respuestas();
    let terminar: (() => void) | null = null;
    const gateway = app.get(AiGatewayService);
    const original = gateway.run.bind(gateway);
    vi.spyOn(gateway, 'run').mockImplementation((async (...args: Parameters<AiGatewayService['run']>) => {
      const [ctx, pedido] = args;
      if (ctx.task !== 'REPLY') return original(...args);
      pedidos.push(pedido.messages.map((m) => m.content).join('\n'));
      const vuelta = pedidos.length;
      if (vuelta <= seguidos.length) await new Promise<void>((r) => (terminar = r));
      return { data: { reply: responde(vuelta), handoff: false, handoffReason: null, summary: '', score: 0, qualification: [], tags: [] }, model: 'mock' };
    }) as never);

    const previos = await entrantes();
    await escribe(primero);
    for (const [n, texto] of seguidos.entries()) {
      expect(await esperar(async () => pedidos.length === n + 1 && !!terminar)).toBe(true);
      await escribe(texto);
      expect(await esperar(async () => (await entrantes()) === previos + 2 + n)).toBe(true);
      await pausa(500); // el aviso del mensaje nuevo llega a la IA mientras todavía piensa
      terminar!();
      terminar = null;
    }
    await esperar(async () => pedidos.length === pedidosEsperados);
    await pausa(2000);
    vi.restoreAllMocks();
    const final = (await chat())!;
    return { pedidos, final, contestadas: (await respuestas()) - antes, pendiente: final.messages.filter((m) => m.direction === 'INBOUND').at(-1)! };
  }

  it('descarta lo que iba a decir, vuelve a esperar y contesta todo junto, una sola vez', async () => {
    const { pedidos, final, contestadas } = await interrumpir('¿Cuánto vale?', ['¿Y envían a Cali?'], (v) => (v === 1 ? 'Vieja' : 'Sí, a Cali'), 2);

    expect(pedidos).toHaveLength(2);
    expect(pedidos[1]).toContain('¿Y envían a Cali?');
    expect(contestadas).toBe(1);
    expect(final.messages.filter((m) => m.senderType === 'AI').at(-1)!.body).toBe('Sí, a Cali');
    expect(final.awaitingSince).toBeNull();
  }, 30_000);

  it('si el cliente no para de escribir, tras dos descartes contesta igual y luego lo que faltaba', async () => {
    const { pedidos, contestadas } = await interrumpir('Uno', ['Dos', 'Tres', 'Cuatro'], (v) => `Respuesta ${v}`, 4);

    expect(pedidos).toHaveLength(4);
    expect(contestadas).toBe(2);
  }, 45_000);

  it('si la respuesta junta no sale, queda sin responder', async () => {
    const { final, contestadas } = await interrumpir('¿Tienen garantía?', ['¿De cuánto tiempo?'], (v) => (v === 1 ? 'Vieja' : ''), 2);

    expect(contestadas).toBe(0);
    expect(final.awaitingSince).not.toBeNull();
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
