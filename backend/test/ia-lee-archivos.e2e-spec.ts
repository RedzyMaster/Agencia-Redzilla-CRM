/**
 * La IA lee los archivos del cliente, contra la base de demostración: lo leído queda junto al adjunto, el equipo lo ve en
 * el chat y otra empresa no lo alcanza (regla 7 de la constitución). Ni Gemini ni el modelo de respuesta se llaman.
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { ChannelsService } from '../src/modules/channels/channels.service.js';
import { RealtimeService } from '../src/infrastructure/realtime/realtime.service.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { MediaStorageService } from '../src/modules/inbox/media-storage.service.js';
import { InboxService } from '../src/modules/inbox/inbox.service.js';
import { AiGatewayService } from '../src/modules/ai/ai-gateway.service.js';
import { FileReaderService } from '../src/modules/ai/file-reader.service.js';

describe('La IA lee los archivos del cliente', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let inbox: InboxService;
  let reader: FileReaderService;
  let gerente = { token: '', accountId: '' };
  let otraEmpresa = { token: '', accountId: '' };
  let conversationId = '';
  let messageId = '';
  let attachmentId = '';
  let readFile: ReturnType<typeof vi.spyOn>;

  const login = async (email: string) => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    return { token: res.body.accessToken as string, accountId: res.body.user.accounts[0].id as string };
  };
  const como = (u: { token: string; accountId: string }) => ({ authorization: `Bearer ${u.token}`, 'x-account-id': u.accountId });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = moduleRef.get(PrismaService);
    inbox = moduleRef.get(InboxService);
    reader = moduleRef.get(FileReaderService);
    readFile = vi.spyOn(moduleRef.get(AiGatewayService), 'readFile').mockResolvedValue('¿Hasta qué hora atienden?');
    gerente = await login('gerente@redzilla.co');
    otraEmpresa = await login('dueno@sonrisa.co');
    conversationId = (await prisma.conversation.findFirstOrThrow({ where: { accountId: gerente.accountId }, orderBy: { createdAt: 'asc' } })).id;
    const storageRef = await moduleRef.get(MediaStorageService).save(gerente.accountId, new Uint8Array([1, 2, 3]));
    const message = await prisma.message.create({
      data: {
        accountId: gerente.accountId,
        conversationId,
        direction: 'INBOUND',
        senderType: 'CONTACT',
        type: 'AUDIO',
        status: 'DELIVERED',
        attachment: { create: { accountId: gerente.accountId, kind: 'AUDIO', mimeType: 'audio/ogg', storageRef, status: 'READY' } },
      },
      include: { attachment: true },
    });
    messageId = message.id;
    attachmentId = message.attachment!.id;
  });

  afterAll(async () => {
    await prisma.message.deleteMany({ where: { id: messageId } });
    await app.close();
  });

  it('otra empresa no puede leer ni escribir sobre el archivo', async () => {
    expect(await reader.read(otraEmpresa.accountId, conversationId, messageId)).toMatchObject({ ok: false });
    await inbox.saveReading(otraEmpresa.accountId, attachmentId, { text: 'ajeno' });
    expect(readFile).not.toHaveBeenCalled();
    expect((await prisma.messageAttachment.findUniqueOrThrow({ where: { id: attachmentId } })).readText).toBeNull();
  });

  it('lee el archivo del disco, guarda lo entendido y no vuelve a enviarlo', async () => {
    for (let i = 0; i < 2; i++) {
      expect(await reader.read(gerente.accountId, conversationId, messageId)).toEqual({ ok: true, text: '¿Hasta qué hora atienden?' });
    }
    expect(readFile).toHaveBeenCalledOnce();
    const guardado = await prisma.messageAttachment.findUniqueOrThrow({ where: { id: attachmentId } });
    expect(guardado.readAt).not.toBeNull();
    const reciente = (await inbox.recentMessages(gerente.accountId, conversationId, 5)).find((m) => m.id === messageId);
    expect(reciente?.attachment?.readText).toBe('¿Hasta qué hora atienden?');
  });

  it('un archivo que sigue en WhatsApp se le pide al canal', async () => {
    const fetchMedia = vi.fn(async () => ({ data: new Uint8Array([9]), mimeType: 'audio/ogg' }));
    const adapter = vi.spyOn(app.get(ChannelsService), 'adapter').mockReturnValue({ fetchMedia } as never);
    const data = await inbox.attachmentData(gerente.accountId, conversationId, { storageRef: null, providerMediaId: 'MEDIA-1' });
    expect(data).toEqual(new Uint8Array([9]));
    expect(fetchMedia).toHaveBeenCalledWith(expect.objectContaining({ accountId: gerente.accountId }), 'MEDIA-1');
    adapter.mockRestore();
  });

  it('lo entendido llega en vivo a las pantallas, también cuando no se pudo leer', async () => {
    const aviso = vi.spyOn(app.get(RealtimeService), 'toAccount');
    await inbox.saveReading(gerente.accountId, attachmentId, { error: 'La IA todavía no puede ver un video' });
    expect(aviso).toHaveBeenCalledWith(gerente.accountId, 'message.updated', expect.objectContaining({ id: messageId, attachment: expect.objectContaining({ readError: 'La IA todavía no puede ver un video' }) }));
    const res = await request(app.getHttpServer()).get(`/api/conversations/${conversationId}/messages`).set(como(gerente)).expect(200);
    expect(JSON.stringify(res.body)).toContain('La IA todavía no puede ver un video');
    await inbox.saveReading(gerente.accountId, attachmentId, { text: '¿Hasta qué hora atienden?' });
  });

  it('un asesor no puede pedir el resumen de un chat que no es suyo', async () => {
    const asesor = await login('asesor2@redzilla.co');
    const ajeno = await prisma.conversation.findFirstOrThrow({ where: { accountId: gerente.accountId, assigneeId: null } });
    await request(app.getHttpServer()).post(`/api/ai/conversations/${ajeno.id}/summarize`).set(como(asesor)).expect(404);
  });

  it('el equipo ve lo entendido en el chat y otra empresa recibe 404', async () => {
    const url = `/api/conversations/${conversationId}/messages`;
    const res = await request(app.getHttpServer()).get(url).set(como(gerente)).expect(200);
    const items = (Array.isArray(res.body) ? res.body : res.body.items) as { id: string; attachment?: { readText?: string } }[];
    expect(items.find((m) => m.id === messageId)?.attachment?.readText).toBe('¿Hasta qué hora atienden?');
    await request(app.getHttpServer()).get(url).set(como(otraEmpresa)).expect(404);
  });
});
