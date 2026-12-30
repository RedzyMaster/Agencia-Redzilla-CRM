/**
 * Rediseño de Difusiones (spec difusiones-rediseno): resumen, informe, destinatarios, descarga, prueba y las audiencias
 * nuevas, contra la base real. Crea dos cuentas propias y al terminar borra solo lo suyo.
 */
import 'dotenv/config';
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { env } from '../src/config/env.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { BroadcastEngineService } from '../src/modules/broadcasts/engine.service.js';

type Who = 'owner' | 'manager' | 'adv1' | 'adv2' | 'noperm' | 'observer';
interface Fx {
  accountId: string;
  users: Record<Who, { id: string; token: string }>;
  channelId: string;
  otherChannelId: string;
  tagId: string;
  stageId: string;
  ownerUserId: string;
  fileId: string;
  importId: string;
  unconfirmedImportId: string;
}

describe('Rediseño de Difusiones (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let A: Fx;
  let B: Fx;
  const suffix = `${Date.now()}`;
  const accountIds: string[] = [];
  const userIds: string[] = [];
  const server = () => app.getHttpServer();
  const as = (fx: Fx, who: Who, accountId = fx.accountId) => ({ authorization: `Bearer ${fx.users[who].token}`, 'x-account-id': accountId });

  const draft = (fx: Fx, over: Record<string, unknown> = {}) => ({
    name: 'Promo de prueba',
    channelId: fx.channelId,
    template: { name: 'saludo', language: 'es' },
    variables: { 'body.1': { kind: 'FIELD', field: 'firstName', fallback: 'cliente' } },
    audience: { filters: { tagIds: [fx.tagId] } },
    ...over,
  });
  let keys = 0;
  const inFuture = (ms = 3_600_000) => new Date(Date.now() + ms).toISOString();
  /** Crear programada (sin motor ni filas) con casilla y una llave nueva; `over` pisa cualquier campo del cuerpo. */
  const create = (fx: Fx, who: Who, body: unknown) =>
    request(server()).post('/api/broadcasts').set(as(fx, who)).send({ consent: true, requestKey: `crear-${suffix}-${++keys}`, at: inFuture(), ...(body as object) });
  const preview = (fx: Fx, who: Who, body: unknown) => request(server()).post('/api/broadcasts/preview').set(as(fx, who)).send(body as object);
  const countOf = (fx: Fx) => prisma.broadcast.count({ where: { accountId: fx.accountId } });
  const get = (fx: Fx, who: Who, id: string) => request(server()).get(`/api/broadcasts/${id}`).set(as(fx, who));

  async function makeAccount(label: string): Promise<Fx> {
    const agencyId = (await prisma.account.findFirstOrThrow({ select: { agencyId: true } })).agencyId;
    const template = await prisma.user.findUniqueOrThrow({ where: { email: 'daniel@redzilla.co' } });
    const account = await prisma.account.create({ data: { agencyId, name: `Rediseño ${label}`, slug: `rediseno-${label}-${suffix}` } });
    accountIds.push(account.id);
    const accountId = account.id;
    const roles: [Who, 'OWNER' | 'MANAGER' | 'ADVISOR' | 'VIEWER', boolean][] = [
      ['owner', 'OWNER', false],
      ['manager', 'MANAGER', true],
      ['adv1', 'ADVISOR', true],
      ['adv2', 'ADVISOR', true],
      ['noperm', 'ADVISOR', false],
      ['observer', 'VIEWER', true],
    ];
    const users = {} as Fx['users'];
    for (const [who, role, canSendBroadcasts] of roles) {
      const email = `rediseno-${who}-${label}-${suffix}@redzilla.test`;
      const user = await prisma.user.create({ data: { email, name: `Usuario ${who}`, passwordHash: template.passwordHash } });
      userIds.push(user.id);
      await prisma.membership.create({ data: { accountId, userId: user.id, role, canSendBroadcasts } });
      // Se firma el token directo: el inicio de sesión tiene límite de ritmo y aquí hay doce usuarios.
      users[who] = { id: user.id, token: await app.get(JwtService).signAsync({ sub: user.id }, { secret: env().JWT_ACCESS_SECRET, expiresIn: 600 }) };
    }
    const channel = (name: string) => prisma.channelConnection.create({ data: { accountId, type: 'WHATSAPP', name, externalId: `red-${name}-${label}-${suffix}`, settings: { simulated: true } } });
    const channelId = (await channel('uno')).id;
    const otherChannelId = (await channel('dos')).id;
    const tpl = (name: string, over: Record<string, unknown>) =>
      prisma.messageTemplate.create({ data: { accountId, name, language: 'es', body: 'Hola {{1}}', components: [{ type: 'BODY', text: 'Hola {{1}}' }], ...over } as never });
    await tpl('saludo', {});
    await tpl('pendiente', { status: 'PENDING' });
    await tpl('autenticacion', { category: 'AUTHENTICATION' });
    await tpl('con_imagen', { components: [{ type: 'HEADER', format: 'IMAGE' }, { type: 'BODY', text: 'Hola {{1}}' }] });
    await tpl('sin_huecos', { body: 'Hola a todos', components: [{ type: 'BODY', text: 'Hola a todos' }] });
    await tpl('nombrada', {
      parameterFormat: 'NAMED',
      body: 'Hola {{nombre}}, saldo {{saldo}}',
      components: [{ type: 'HEADER', format: 'TEXT', text: 'Hola {{titulo}}' }, { type: 'BODY', text: 'Hola {{nombre}}, saldo {{saldo}}' }],
    });
    const tag = await prisma.tag.create({ data: { accountId, name: 'vip' } });
    const pl = await prisma.pipeline.create({ data: { accountId, name: 'Ventas', isDefault: true } });
    const stage = await prisma.stage.create({ data: { accountId, pipelineId: pl.id, name: 'Nuevo', position: 0 } });
    const file = await prisma.messageAttachment.create({ data: { accountId, kind: 'IMAGE', mimeType: 'image/png', fileName: 'a.png', storageRef: `ref-${label}-${suffix}`, status: 'READY' } });
    // Tres contactos con la etiqueta: uno de adv1, uno sin responsable y uno de baja.
    let n = 0;
    const person = async (data: { ownerId?: string; optedOutAt?: Date }) => {
      const p = await prisma.person.create({ data: { accountId, name: 'Ana Pérez', ...data } });
      await prisma.personIdentifier.create({ data: { accountId, personId: p.id, type: 'PHONE', value: `573${suffix.slice(-7)}${label === 'a' ? 1 : 2}${++n}` } });
      await prisma.personTag.create({ data: { accountId, personId: p.id, tagId: tag.id } });
    };
    await person({ ownerId: users.adv1.id });
    await person({});
    await person({ optedOutAt: new Date() });
    const imp = async (confirmedAt: Date | null) => {
      const created = await prisma.contactImport.create({ data: { accountId, fileName: 'a.csv', uploadedById: users.adv1.id, columns: ['telefono', 'saldo'], confirmedAt } });
      // Una carga sin filas está vencida (R24) y no se puede usar: cada una trae la suya.
      await prisma.contactImportRow.create({ data: { accountId, importId: created.id, rowNumber: 1, data: ['573001112233', '10'] } });
      return created;
    };
    return {
      accountId,
      users,
      channelId,
      otherChannelId,
      tagId: tag.id,
      stageId: stage.id,
      ownerUserId: users.adv1.id,
      fileId: file.id,
      importId: (await imp(new Date())).id,
      unconfirmedImportId: (await imp(null)).id,
    };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      // Este archivo prueba la definición y la creación, no el envío: sin motor, nada sale (el motor tiene su prueba).
      .overrideProvider(BroadcastEngineService)
      .useValue({ enqueue: async () => undefined })
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = app.get(PrismaService);
    A = await makeAccount('a');
    B = await makeAccount('b');
  }, 60_000);

  afterAll(async () => {
    // Solo lo creado aquí, por id: las dos cuentas (con todo lo suyo), sus registros de auditoría y sus usuarios.
    await prisma.auditLog.deleteMany({ where: { accountId: { in: accountIds } } });
    await prisma.messageAttachment.deleteMany({ where: { accountId: { in: accountIds } } });
    await prisma.messageTemplate.deleteMany({ where: { accountId: { in: accountIds } } });
    await prisma.account.deleteMany({ where: { id: { in: accountIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  const api = (fx: Fx, who: Who, path: string) => request(server()).get(`/api/broadcasts${path}`).set(as(fx, who));
  let sentId: string;

  it('AC1, AC3, AC4: el informe y el resumen salen de los destinatarios, y otra cuenta no los ve', async () => {
    const created = await create(A, 'owner', draft(A, { at: undefined })).expect(201);
    sentId = created.body.id;
    const rows = await prisma.broadcastRecipient.findMany({ where: { broadcastId: sentId }, orderBy: { id: 'asc' } });
    expect(rows).toHaveLength(2);
    const now = new Date();
    await prisma.broadcastRecipient.update({ where: { id: rows[0]!.id }, data: { status: 'SENT', sentAt: now, deliveredAt: now, readAt: now, repliedAt: now } });
    await prisma.broadcastRecipient.update({ where: { id: rows[1]!.id }, data: { status: 'FAILED', failedAt: now, metaCode: 131026 } });
    await prisma.broadcast.update({ where: { id: sentId }, data: { sentCount: 1, readCount: 1, repliedCount: 1, failedCount: 1, pendingCount: 0, status: 'FINISHED' } });

    const report = await api(A, 'owner', `/${sentId}/report`).expect(200);
    expect(report.body.failures).toEqual([{ reason: 'El número no recibe WhatsApp o no se pudo entregar', count: 1 }]);
    expect(report.body.replies).toEqual({ firstHour: 1, firstDay: 0, later: 0 });
    expect(report.body.groups).toEqual({ unread: 0, unanswered: 0, replied: 1 });
    expect(report.body.message).toMatchObject({ body: 'Hola {{1}}' });
    expect(report.body.cost).toMatchObject({ priced: 1, unpriced: 0 });

    const overview = await api(A, 'owner', '/overview').expect(200);
    expect(overview.body.current).toMatchObject({ broadcasts: 1, sent: 1, readPct: 100, replied: 1 });
    expect(overview.body.previous).toBeNull();

    const list = await api(A, 'owner', '').expect(200);
    expect(list.body.broadcasts.find((b: { id: string }) => b.id === sentId)).toMatchObject({ body: 'Hola {{1}}', headerMedia: null });

    for (const path of ['report', 'recipients', 'export']) await api(B, 'owner', `/${sentId}/${path}`).expect(404);
    await api(A, 'observer', `/${sentId}/report`).expect(403);
  });

  it('AC3, AC5: la lista por persona filtra y la descarga neutraliza fórmulas', async () => {
    const all = await api(A, 'owner', `/${sentId}/recipients`).expect(200);
    expect(all.body.recipients.map((r: { state: string }) => r.state).sort()).toEqual(['FAILED', 'REPLIED']);
    const failed = await api(A, 'owner', `/${sentId}/recipients?filter=FAILED`).expect(200);
    expect(failed.body.recipients).toHaveLength(1);
    await prisma.person.update({ where: { id: all.body.recipients[0].personId }, data: { name: '=HYPERLINK("x")' } });
    const csv = await api(A, 'owner', `/${sentId}/export`).expect(200);
    expect(csv.body.content).toContain('"\'=HYPERLINK(""x"")"');
    expect(csv.body.content.split('\r\n').filter(Boolean)).toHaveLength(3);
  });

  it('AC6, AC10, AC11: audiencias de otra difusión, de seguimiento y sin repetir', async () => {
    const rows = await prisma.broadcastRecipient.findMany({ where: { broadcastId: sentId, repliedAt: { not: null } } });
    await prisma.broadcastRecipient.update({ where: { id: rows[0]!.id }, data: { repliedAt: null } });
    const unanswered = await preview(A, 'owner', draft(A, { audience: { fromBroadcast: { id: sentId, group: 'UNANSWERED' } } })).expect(200);
    expect(unanswered.body.recipients).toBe(1);
    const unread = await preview(A, 'owner', draft(A, { audience: { fromBroadcast: { id: sentId, group: 'UNREAD' } } })).expect(200);
    expect(unread.body.recipients).toBe(0);
    await preview(B, 'owner', draft(B, { audience: { fromBroadcast: { id: sentId, group: 'UNANSWERED' } } })).expect(404);

    const fresh = await preview(A, 'owner', draft(A, { audience: { all: true, skipRecent: true } })).expect(200);
    expect(fresh.body.excluded.RECENT).toBe(1);

    const conversation = await prisma.conversation.create({ data: { accountId: A.accountId, personId: rows[0]!.personId, channelId: A.channelId } });
    await prisma.conversationInsight.create({ data: { accountId: A.accountId, conversationId: conversation.id, readUntil: new Date(), mood: 'NEUTRO', followUp: 'Preguntó precio' } });
    const followUp = await preview(A, 'owner', draft(A, { audience: { followUp: true } })).expect(200);
    expect(followUp.body.recipients).toBe(1);
    expect((await preview(B, 'owner', draft(B, { audience: { followUp: true } })).expect(200)).body.recipients).toBe(0);
    expect((await api(A, 'owner', '/overview').expect(200)).body.followUp).toBe(1);
  });

  it('AC8: la prueba sale a un número y no crea difusión, contacto ni chat', async () => {
    const counts = () => Promise.all([countOf(A), prisma.person.count({ where: { accountId: A.accountId } }), prisma.conversation.count({ where: { accountId: A.accountId } })]);
    const before = await counts();
    const body = { channelId: A.channelId, template: { name: 'saludo', language: 'es' }, variables: { 'body.1': { kind: 'TEXT', text: 'Ana' } } };
    const test = (who: Who, extra: object) => request(server()).post('/api/broadcasts/test').set(as(A, who)).send({ ...body, ...extra });
    await test('owner', { phone: '+57 300 999 8877' }).expect(200);
    await test('noperm', { phone: '+57 300 999 8877' }).expect(403);
    await test('owner', { phone: 'abcdefgh' }).expect(422);
    const optedOut = await prisma.personIdentifier.findFirstOrThrow({ where: { accountId: A.accountId, person: { optedOutAt: { not: null } } } });
    await test('owner', { phone: optedOut.value }).expect(422);
    expect(await counts()).toEqual(before);
  });
});
