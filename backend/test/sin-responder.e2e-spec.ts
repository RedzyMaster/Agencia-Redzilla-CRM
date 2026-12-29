/**
 * A52 · Un cliente queda «sin responder» cuando la IA no le va a contestar, aunque nadie tenga el chat.
 * Recorre lo mismo que un mensaje real (canal simulado: no llega nada a nadie) y mira la Bandeja y el tablero.
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { InboxService } from '../src/modules/inbox/inbox.service.js';

const telefono = `5733${String(Date.now()).slice(-7)}`;

describe('Sin responder con la IA pausada y sin responsable (A52)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let token = '';
  let accountId = '';
  let canalId = '';
  let ajustesPrevios: { enabled: boolean; autoReply: boolean; trainingMode: boolean } | null = null;

  const como = () => ({ authorization: `Bearer ${token}`, 'x-account-id': accountId });
  const http = () => request(app.getHttpServer());
  const escribe = (text: string) => http().post('/api/dev/simulate/inbound').set(como()).send({ channelId: canalId, phone: telefono, text }).expect(202);
  const chat = () =>
    prisma.conversation.findFirst({ where: { accountId, person: { identifiers: { some: { value: { contains: telefono } } } } }, include: { messages: { where: { direction: 'INBOUND' } } } });
  const sinResponder = async () => JSON.stringify((await http().get('/api/conversations?view=unanswered').set(como()).expect(200)).body);
  const enElTablero = async () => (await http().get('/api/analytics/attention').set(como()).expect(200)).body.unansweredCount as number;

  async function esperar<T>(f: () => Promise<T | null | undefined | false>, ms = 8000): Promise<T> {
    const fin = Date.now() + ms;
    for (;;) {
      const v = await f();
      if (v) return v;
      if (Date.now() > fin) throw new Error('No ocurrió a tiempo');
      await new Promise((r) => setTimeout(r, 100));
    }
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
    ajustesPrevios = await prisma.aiAgentConfig.findUnique({ where: { accountId }, select: { enabled: true, autoReply: true, trainingMode: true } });
    const contesta = { enabled: true, autoReply: true, trainingMode: false };
    await prisma.aiAgentConfig.upsert({ where: { accountId }, create: { accountId, ...contesta }, update: contesta });
  });

  afterAll(async () => {
    if (ajustesPrevios) await prisma.aiAgentConfig.update({ where: { accountId }, data: ajustesPrevios });
    const conv = await chat();
    if (conv) {
      await prisma.message.deleteMany({ where: { conversationId: conv.id } });
      await prisma.conversation.delete({ where: { id: conv.id } });
      await prisma.person.delete({ where: { id: conv.personId } });
    }
    await app.close();
  });

  it('no cuenta mientras la IA atiende y cuenta en la Bandeja y el tablero cuando se pausa', async () => {
    // `unreadCount` se suma en la misma escritura que marca la espera: cuando cambia, la marca ya está decidida.
    const trasEntrar = (cuantos: number) =>
      esperar(async () => {
        const c = await chat();
        return c && c.unreadCount === cuantos && c;
      });
    await escribe('Hola, quiero información');
    const nuevo = await trasEntrar(1);
    expect(nuevo).toMatchObject({ status: 'BOT', assigneeId: null, awaitingSince: null });
    const antes = await enElTablero();

    await http().patch(`/api/conversations/${nuevo.id}/ai`).set(como()).send({ enabled: false }).expect(200);
    await escribe('¿Sigues ahí?');
    const despues = await trasEntrar(2);

    expect(despues.assigneeId).toBeNull();
    expect(despues.awaitingSince).not.toBeNull();
    expect(await sinResponder()).toContain(despues.id);
    expect(await enElTablero()).toBe(antes + 1);

    // Devolver el chat a la IA no contesta lo que ya estaba escrito: sigue esperando.
    await http().patch(`/api/conversations/${nuevo.id}/ai`).set(como()).send({ enabled: true }).expect(200);
    expect(await sinResponder()).toContain(despues.id);

    // Si la IA al final no contesta, el mensaje de un flujo no cuenta como respuesta y una respuesta de la IA sí.
    const bandeja = app.get(InboxService);
    const olvidar = () => prisma.conversation.update({ where: { id: despues.id }, data: { awaitingSince: null } });
    const sale = (senderType: 'SYSTEM' | 'AI', status: 'SENT' | 'FAILED') =>
      prisma.message.create({ data: { accountId: despues.accountId, conversationId: despues.id, direction: 'OUTBOUND', senderType, type: 'TEXT', body: 'Hola', status } });
    const espera = async () => (await chat())!.awaitingSince;

    await sale('SYSTEM', 'SENT');
    await sale('AI', 'FAILED');
    await olvidar();
    await bandeja.marcarSinResponder(despues.accountId, despues.id);
    expect(await espera()).not.toBeNull();

    await sale('AI', 'SENT');
    await olvidar();
    await bandeja.marcarSinResponder(despues.accountId, despues.id);
    expect(await espera()).toBeNull();
    await prisma.conversation.update({ where: { id: despues.id }, data: { awaitingSince: despues.awaitingSince } });

    // Una persona bloqueada no cuenta: ni en la Bandeja ni en el tablero.
    await prisma.person.update({ where: { id: despues.personId }, data: { blockedAt: new Date() } });
    expect(await sinResponder()).not.toContain(despues.id);
    expect(await enElTablero()).toBe(antes);
  });
});
