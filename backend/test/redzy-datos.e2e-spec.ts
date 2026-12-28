/**
 * Redzy preguntar (T006) contra la base de pruebas: la tabla «Qué cuenta en las cifras de un periodo» fila por fila, la
 * igualdad con los contadores de la Bandeja, el alcance del asesor, otra cuenta, Informes y auditoría sobre un rango, y el
 * tiempo de la consulta de 366 días.
 *
 * Los datos propios viven en una ventana de 2001, donde no hay nada más: así las cifras son exactas. Cada caso tiene su
 * canal, para preguntar solo por él. Todo lo creado lleva una marca: se borra al terminar y, si una corrida se cortó,
 * también antes de la siguiente.
 */
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { TenantContext, type TenantScope } from '../src/common/context/tenant-context.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { AnalyticsService } from '../src/modules/analytics/analytics.service.js';
import { ACCIONES_DEL_EQUIPO } from '../src/modules/audit/acciones-del-equipo.js';
import { AuditService } from '../src/modules/audit/audit.service.js';
import { InboxService } from '../src/modules/inbox/inbox.service.js';
import { INBOX_VIEWS } from '../src/modules/inbox/inbox.types.js';

const HORA = 3_600_000;
const DIA = 24 * HORA;
/** La ventana de las pruebas: `[DESDE, HASTA)`. */
const DESDE = new Date('2001-03-10T05:00:00.000Z');
const HASTA = new Date('2001-03-11T05:00:00.000Z');
const VENTANA = { from: DESDE, to: HASTA };
const hora = (h: number) => new Date(DESDE.getTime() + h * HORA);
/** Las marcas de esta prueba: la de los datos normales y la del volumen. Solo se borra lo que las lleva. */
const PREFIJO = 'redzy-t6-';
const PREFIJO_VOLUMEN = 'vol-redzy-t6-';
const SUFIJO = `${PREFIJO}${Date.now().toString(36)}`;
const marcado = (nombre: string) => `${SUFIJO}:${nombre}`;
const hace = (dias: number) => new Date(Date.now() - dias * DIA);
const LOTE = 2_000;
const lotes = <T>(filas: T[]) => Array.from({ length: Math.ceil(filas.length / LOTE) }, (_, i) => filas.slice(i * LOTE, (i + 1) * LOTE));

interface Sesion { token: string; scope: TenantScope }
interface Mensaje {
  at: Date;
  dir?: 'INBOUND' | 'OUTBOUND';
  type?: 'TEXT' | 'NOTE' | 'CALL';
  status?: 'RECEIVED' | 'SENT' | 'FAILED' | 'PENDING';
  imported?: boolean;
  clientId?: string;
  ia?: boolean;
}
interface DatosDeChat {
  persona?: string;
  asesor?: string | null;
  status?: 'BOT' | 'OPEN' | 'RESOLVED';
  aiState?: 'ATTENDING' | 'HANDED_OFF';
  esperaDesde?: Date;
  eliminado?: boolean;
  creado?: Date;
  /** Minutos que tardó la primera respuesta desde que se abrió el chat. */
  respondidoEnMin?: number;
  mensajes: Mensaje[];
}

describe('Redzy preguntar · datos con base real (T006)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let inbox: InboxService;
  let analytics: AnalyticsService;
  let audit: AuditService;

  let duena: Sesion;
  let gerente: Sesion;
  let asesor: Sesion;
  let asesor2: Sesion;
  let otraEmpresa: Sesion;

  const auditorias: string[] = [];
  /** Lo creado, para calcular lo esperado sin escribir números a mano. */
  const personasCreadas: { id: string; creada: Date; duenoId: string | null }[] = [];
  const chatsCreados: { id: string; creado: Date; asesorId: string | null }[] = [];
  const canal: Record<string, string> = {};
  const chat: Record<string, string> = {};
  const persona: Record<string, string> = {};

  const como = <T>(s: Sesion, fn: () => Promise<T>) => TenantContext.run(s.scope, async () => await fn());
  const actividad = (s: Sesion, canales: string | string[], extra: { assigneeId?: string; tagId?: string } = {}) =>
    como(s, () => inbox.activityInWindow({ ...VENTANA, channelId: [canales].flat().map((c) => canal[c]).join(','), ...extra }));
  const lista = (s: Sesion, params: Partial<Parameters<InboxService['listFiltered']>[0]>) =>
    como(s, () => inbox.listFiltered({ order: 'recent', take: 50, skip: 0, ...params }));
  /** Los chats que salen en la lista del periodo para un canal, con su total. */
  const listaDelPeriodo = async (s: Sesion, nombre: string) => {
    const r = await lista(s, { inbound: VENTANA, channelId: canal[nombre] });
    expect(r.total).toBe(r.items.length);
    return r.items.map((i) => i.id).sort();
  };
  const losChats = (...nombres: string[]) => nombres.map((n) => chat[n]).sort();
  const cifras = (wrote: number, unanswered: number, businessOnly: number, importedOnly: number) => ({ wrote, unanswered, businessOnly, importedOnly });
  const http = (s: Sesion, ruta: string) =>
    request(app.getHttpServer()).get(`/api${ruta}`).set('authorization', `Bearer ${s.token}`).set('x-account-id', s.scope.accountId);

  const sesion = async (email: string): Promise<Sesion> => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: 'Redzy2026!' }).expect(200);
    const userId = res.body.user.id as string;
    const accountId = res.body.user.accounts[0].id as string;
    const { role } = await prisma.membership.findFirstOrThrow({ where: { userId, accountId }, select: { role: true } });
    return { token: res.body.accessToken as string, scope: { userId, accountId, role, isPlatformAdmin: false } };
  };

  const crearPersona = async (nombre: string, { creada = hora(1), duenoId = null as string | null, bloqueada = false } = {}) => {
    const p = await prisma.person.create({
      data: { accountId: duena.scope.accountId, name: marcado(nombre), createdAt: creada, ownerId: duenoId, blockedAt: bloqueada ? hora(2) : null },
    });
    personasCreadas.push({ id: p.id, creada, duenoId });
    persona[nombre] = p.id;
    return p.id;
  };

  /** Un chat con sus mensajes, fechado como lo dejaría la recepción: el último mensaje y el último del cliente. */
  const crearChat = async (nombre: string, enCanal: string, d: DatosDeChat) => {
    if (!canal[enCanal]) {
      const c = await prisma.channelConnection.create({
        data: { accountId: duena.scope.accountId, type: 'WHATSAPP', name: marcado(enCanal), externalId: marcado(enCanal) },
      });
      canal[enCanal] = c.id;
    }
    const asesorId = d.asesor === undefined ? asesor.scope.userId : d.asesor;
    const creado = d.creado ?? hora(1);
    const personId = d.persona ? persona[d.persona] : await crearPersona(nombre, { duenoId: asesorId, creada: creado });
    const delCliente = d.mensajes.filter((m) => (m.dir ?? 'INBOUND') === 'INBOUND' && !m.imported);
    const ultimo = (ms: Mensaje[]) => (ms.length ? new Date(Math.max(...ms.map((m) => m.at.getTime()))) : null);
    const c = await prisma.conversation.create({
      data: {
        accountId: duena.scope.accountId,
        personId,
        channelId: canal[enCanal],
        assigneeId: asesorId,
        status: d.status ?? 'OPEN',
        aiState: d.aiState ?? 'ATTENDING',
        awaitingSince: d.esperaDesde ?? null,
        hiddenAt: d.eliminado ? hora(3) : null,
        createdAt: creado,
        firstResponseAt: d.respondidoEnMin ? new Date(creado.getTime() + d.respondidoEnMin * 60_000) : null,
        lastMessageAt: ultimo(d.mensajes) ?? creado,
        lastInboundAt: ultimo(delCliente),
      },
    });
    chatsCreados.push({ id: c.id, creado, asesorId });
    chat[nombre] = c.id;
    for (const m of d.mensajes) {
      const entrante = (m.dir ?? 'INBOUND') === 'INBOUND';
      await prisma.message.create({
        data: {
          accountId: duena.scope.accountId,
          conversationId: c.id,
          direction: entrante ? 'INBOUND' : 'OUTBOUND',
          senderType: entrante ? 'CONTACT' : m.ia ? 'AI' : 'USER',
          type: m.type ?? 'TEXT',
          body: marcado(nombre),
          status: m.status ?? (entrante ? 'RECEIVED' : 'SENT'),
          imported: m.imported ?? false,
          clientId: m.clientId,
          createdAt: m.at,
        },
      });
    }
  };

  const archivar = async (s: Sesion, nombre: string) => {
    await prisma.conversationUserState.create({
      data: { accountId: s.scope.accountId, userId: s.scope.userId, conversationId: chat[nombre], archivedAt: hora(20) },
    });
  };

  const escribe = (at: Date): Mensaje => ({ at });
  const negocio = (at: Date, extra: Partial<Mensaje> = {}): Mensaje => ({ at, dir: 'OUTBOUND', ...extra });

  /** Ids de todo lo que lleva la marca. Chats, mensajes y estados se reconocen por colgar de un canal o persona marcados. */
  const loMarcado = async (marca: string) => {
    const soloIds = (filas: { id: string }[]) => filas.map((f) => f.id);
    const personas = soloIds(await prisma.person.findMany({ where: { name: { startsWith: marca } }, select: { id: true } }));
    const canales = soloIds(await prisma.channelConnection.findMany({ where: { externalId: { startsWith: marca } }, select: { id: true } }));
    const etiquetas = soloIds(await prisma.tag.findMany({ where: { name: { startsWith: marca } }, select: { id: true } }));
    const chats = soloIds(await prisma.conversation.findMany({ where: { channelId: { in: canales } }, select: { id: true } }));
    return { personas, canales, etiquetas, chats };
  };

  const borrarLoMarcado = async (marca: string) => {
    const { personas, canales, etiquetas, chats } = await loMarcado(marca);
    await prisma.auditLog.deleteMany({ where: { sourceName: { startsWith: marca } } });
    await prisma.redzyAction.deleteMany({ where: { title: { startsWith: marca } } });
    await prisma.opportunity.deleteMany({ where: { title: { startsWith: marca } } });
    for (const lote of lotes(chats)) {
      await prisma.conversationUserState.deleteMany({ where: { conversationId: { in: lote } } });
      await prisma.message.deleteMany({ where: { conversationId: { in: lote } } });
      await prisma.conversation.deleteMany({ where: { id: { in: lote } } });
    }
    await prisma.personTag.deleteMany({ where: { tagId: { in: etiquetas } } });
    await prisma.tag.deleteMany({ where: { id: { in: etiquetas } } });
    for (const lote of lotes(personas)) await prisma.person.deleteMany({ where: { id: { in: lote } } });
    await prisma.channelConnection.deleteMany({ where: { id: { in: canales } } });
  };

  /** Lo que queda con la marca; los mensajes se buscan además por su texto, por si alguno quedó suelto. */
  const restos = async (marca: string) => {
    const r = await loMarcado(marca);
    return {
      personas: r.personas.length,
      canales: r.canales.length,
      etiquetas: r.etiquetas.length,
      chats: r.chats.length,
      mensajes: await prisma.message.count({ where: { OR: [{ body: { startsWith: marca } }, { id: { startsWith: marca } }] } }),
      ventas: await prisma.opportunity.count({ where: { title: { startsWith: marca } } }),
      auditoria: await prisma.auditLog.count({ where: { sourceName: { startsWith: marca } } }),
      tareas: await prisma.redzyAction.count({ where: { title: { startsWith: marca } } }),
    };
  };
  const SIN_RESTOS = { personas: 0, canales: 0, etiquetas: 0, chats: 0, mensajes: 0, ventas: 0, auditoria: 0, tareas: 0 };

  /** Las cifras de 2001 son exactas solo si ahí no hay nada de nadie más. */
  const exigirVentanaVacia = async () => {
    const hasta = { lte: HASTA };
    const select = { id: true };
    const ocupada = Object.entries({
      personas: await prisma.person.findMany({ where: { createdAt: hasta }, select, take: 5 }),
      chats: await prisma.conversation.findMany({ where: { createdAt: hasta }, select, take: 5 }),
      mensajes: await prisma.message.findMany({ where: { createdAt: hasta }, select, take: 5 }),
      ventas: await prisma.opportunity.findMany({ where: { closedAt: hasta }, select, take: 5 }),
      auditoria: await prisma.auditLog.findMany({ where: { createdAt: hasta }, select, take: 5 }),
    }).filter(([, filas]) => filas.length);
    if (!ocupada.length) return;
    const detalle = ocupada.map(([tabla, filas]) => `${tabla}: ${filas.map((f) => f.id).join(', ')}`).join(' · ');
    throw new Error(`La ventana de 2001 de redzy-datos no está vacía y estas filas no son de esta prueba (no llevan la marca «${PREFIJO}»), así que no se borran. Primeras filas → ${detalle}`);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = app.get(PrismaService);
    inbox = app.get(InboxService);
    analytics = app.get(AnalyticsService);
    audit = app.get(AuditService);
    duena = await sesion('daniel@redzilla.co');
    gerente = await sesion('gerente@redzilla.co');
    asesor = await sesion('asesor1@redzilla.co');
    asesor2 = await sesion('asesor2@redzilla.co');
    otraEmpresa = await sesion('dueno@sonrisa.co');

    // Restos de una corrida cortada.
    await borrarLoMarcado(PREFIJO);
    await borrarLoMarcado(PREFIJO_VOLUMEN);
    await exigirVentanaVacia();

    // Bordes de la ventana.
    await crearPersona('desde', { creada: DESDE, duenoId: asesor.scope.userId });
    await crearChat('desde', 'borde-desde', { persona: 'desde', creado: DESDE, esperaDesde: DESDE, mensajes: [escribe(DESDE)] });
    await crearPersona('hasta', { creada: HASTA, duenoId: asesor.scope.userId });
    await crearChat('hasta', 'borde-hasta', { persona: 'hasta', creado: HASTA, esperaDesde: HASTA, mensajes: [escribe(HASTA)] });

    // Una persona, dos chats y varios mensajes; uno de los chats venía de la semana anterior.
    await crearPersona('dos', { duenoId: asesor.scope.userId, creada: new Date(DESDE.getTime() - 7 * DIA) });
    await crearChat('dos-viejo', 'personas', { persona: 'dos', creado: new Date(DESDE.getTime() - 7 * DIA), esperaDesde: hora(2), mensajes: [escribe(hora(2)), escribe(hora(3)), escribe(hora(4))] });
    await crearChat('dos-nuevo', 'personas', { persona: 'dos', mensajes: [escribe(hora(5)), escribe(hora(6))] });

    await crearChat('nota', 'nota', { mensajes: [negocio(hora(2), { type: 'NOTE' })] });
    await crearChat('nota-entrante', 'nota-entrante', { mensajes: [{ at: hora(2), type: 'NOTE' }] });
    await crearChat('llamada-entrante', 'llamada', { mensajes: [{ at: hora(2), type: 'CALL' }] });
    await crearChat('llamada-saliente', 'llamada', { mensajes: [negocio(hora(2), { type: 'CALL' })] });
    await crearChat('resuelto', 'resuelto', { status: 'RESOLVED', esperaDesde: hora(2), mensajes: [escribe(hora(2))] });

    await crearChat('archivado-1', 'archivado', { mensajes: [escribe(hora(2)), negocio(hora(3))] });
    await crearChat('archivado-2', 'archivado', { mensajes: [escribe(hora(4)), negocio(hora(5))] });
    await crearChat('archivado-3', 'archivado', { mensajes: [escribe(hora(6)), negocio(hora(7))] });
    for (const n of ['archivado-1', 'archivado-2', 'archivado-3']) await archivar(duena, n);

    await crearChat('eliminado', 'eliminado', { eliminado: true, esperaDesde: hora(2), mensajes: [escribe(hora(2)), negocio(hora(3))] });
    await crearPersona('bloqueado', { bloqueada: true, duenoId: asesor.scope.userId });
    await crearChat('bloqueado', 'bloqueado', { persona: 'bloqueado', esperaDesde: hora(2), mensajes: [escribe(hora(2)), negocio(hora(3))] });

    await crearChat('mio', 'alcance', { esperaDesde: hora(2), mensajes: [escribe(hora(2))] });
    await crearChat('ajeno', 'alcance', { asesor: asesor2.scope.userId, esperaDesde: hora(3), mensajes: [escribe(hora(3))] });
    // La misma persona: el negocio le escribe en el chat del asesor y ella escribe en el de otro.
    await crearPersona('repartida', { duenoId: asesor.scope.userId });
    await crearChat('repartida-mio', 'repartida', { persona: 'repartida', mensajes: [negocio(hora(2))] });
    await crearChat('repartida-ajeno', 'repartida', { persona: 'repartida', asesor: asesor2.scope.userId, mensajes: [escribe(hora(3))] });

    await crearChat('importado-1', 'importado', { mensajes: [{ at: hora(2), imported: true }] });
    await crearChat('importado-2', 'importado', { mensajes: [{ at: hora(3), imported: true }] });
    await crearChat('importado-salida', 'importado-salida', { mensajes: [negocio(hora(2), { imported: true })] });
    await crearChat('importado-y-nuevo', 'importado-y-nuevo', { mensajes: [{ at: hora(2), imported: true }, escribe(hora(3))] });
    await crearChat('importado-y-negocio', 'importado-y-negocio', { mensajes: [{ at: hora(2), imported: true }, negocio(hora(3))] });

    await crearChat('negocio', 'negocio', { mensajes: [negocio(hora(2))] });
    await crearChat('fallido', 'no-salio', { mensajes: [negocio(hora(2), { status: 'FAILED' })] });
    await crearChat('pendiente', 'no-salio', { mensajes: [negocio(hora(2), { status: 'PENDING' })] });
    await crearChat('difusion', 'difusion', { mensajes: [negocio(hora(2), { clientId: `bc:${SUFIJO}:1` })] });
    // Escribió en un chat que quien pregunta archivó; el negocio le escribió por otro canal.
    await crearPersona('archivada-y-negocio', { duenoId: asesor.scope.userId });
    await crearChat('arch-cliente', 'archivado-aparte', { persona: 'archivada-y-negocio', mensajes: [escribe(hora(2))] });
    await crearChat('arch-negocio', 'negocio-aparte', { persona: 'archivada-y-negocio', mensajes: [negocio(hora(3))] });
    await archivar(duena, 'arch-cliente');

    // «Esos mismos chats»: en uno escribió y ya le respondieron; el otro espera desde antes del periodo.
    await crearPersona('mismos', { duenoId: asesor.scope.userId });
    await crearChat('mismos-respondido', 'mismos', { persona: 'mismos', mensajes: [escribe(hora(2)), negocio(hora(3))] });
    await crearChat('mismos-espera', 'mismos', { persona: 'mismos', creado: new Date(DESDE.getTime() - 3 * DIA), esperaDesde: new Date(DESDE.getTime() - 3 * DIA), mensajes: [escribe(new Date(DESDE.getTime() - 3 * DIA))] });

    // Orden: los respondidos tienen los mensajes más recientes.
    await crearChat('espera-mas', 'orden', { esperaDesde: hora(1), mensajes: [escribe(hora(1))] });
    await crearChat('espera-menos', 'orden', { esperaDesde: hora(3), mensajes: [escribe(hora(3))] });
    await crearChat('respondido-antes', 'orden', { mensajes: [escribe(hora(4)), negocio(hora(10))] });
    await crearChat('respondido-despues', 'orden', { mensajes: [escribe(hora(5)), negocio(hora(12))] });

    // Escribió «ayer» y también «hoy».
    await crearChat('ayer-y-hoy', 'ayer', { mensajes: [escribe(new Date(DESDE.getTime() - 12 * HORA)), escribe(hora(5))] });

    // Envío desde la Bandeja: lleva un `clientId` corriente.
    await crearChat('bandeja', 'bandeja', { mensajes: [negocio(hora(2), { clientId: 'abc-123' })] });

    // Primera respuesta: tres chats del periodo y uno del periodo anterior.
    await crearChat('respuesta-10', 'respuesta', { respondidoEnMin: 10, mensajes: [] });
    await crearChat('respuesta-20', 'respuesta', { respondidoEnMin: 20, mensajes: [] });
    await crearChat('respuesta-90', 'respuesta', { respondidoEnMin: 90, asesor: asesor2.scope.userId, mensajes: [] });
    await crearChat('respuesta-anterior', 'respuesta', { respondidoEnMin: 300, creado: new Date(DESDE.getTime() - 12 * HORA), mensajes: [] });

    // Tres condiciones a la vez (A13): etiqueta, asesor y sin responder.
    const etiqueta = await prisma.tag.create({ data: { accountId: duena.scope.accountId, name: marcado('vip') } });
    canal.etiqueta = etiqueta.id;
    await crearChat('tres-si', 'filtros', { esperaDesde: hora(2), mensajes: [escribe(hora(2))] });
    await crearChat('tres-respondido', 'filtros', { mensajes: [escribe(hora(3))] });
    await crearChat('tres-otro-asesor', 'filtros', { asesor: asesor2.scope.userId, esperaDesde: hora(4), mensajes: [escribe(hora(4))] });
    await crearChat('tres-sin-etiqueta', 'filtros', { esperaDesde: hora(5), mensajes: [escribe(hora(5))] });
    for (const n of ['tres-si', 'tres-respondido', 'tres-otro-asesor']) {
      await prisma.personTag.create({ data: { accountId: duena.scope.accountId, tagId: etiqueta.id, personId: persona[n] } });
    }

    // Variedad para las vistas de la Bandeja: sin asignar, con la IA y entregado a una persona.
    await crearChat('sin-asignar', 'vistas', { asesor: null, mensajes: [escribe(hora(2))] });
    await crearChat('con-la-ia', 'vistas', { status: 'BOT', mensajes: [escribe(hora(2))] });
    await crearChat('entregado', 'vistas', { aiState: 'HANDED_OFF', esperaDesde: hora(2), mensajes: [escribe(hora(2))] });
    await archivar(asesor, 'con-la-ia');

    // Ventas ganadas: en `from`, en `to` (fuera) y una de otro asesor.
    const etapa = await prisma.stage.findFirstOrThrow({ where: { accountId: duena.scope.accountId, kind: 'WON', pipeline: { isDefault: true } } });
    for (const [de, value, closedAt, duenoId] of [
      ['desde', 1000, DESDE, asesor.scope.userId],
      ['hasta', 2000, HASTA, asesor.scope.userId],
      ['ajeno', 4000, hora(1), asesor2.scope.userId],
    ] as const) {
      await prisma.opportunity.create({
        data: { accountId: duena.scope.accountId, pipelineId: etapa.pipelineId, stageId: etapa.id, personId: persona[de], ownerId: duenoId, title: marcado(de), value, createdAt: hora(1), closedAt },
      });
    }

    // Auditoría dentro de la ventana, en sus dos bordes, antes de ella y lo que la pantalla no muestra.
    for (const [createdAt, action, actorKind] of [
      [DESDE, 'person.updated', 'USER'],
      [hora(2), 'person.tag.added', 'USER'],
      [hora(3), 'person.updated', 'USER'],
      [HASTA, 'person.updated', 'USER'],
      [new Date(DESDE.getTime() - 1), 'person.updated', 'USER'],
      [hora(4), 'person.updated', 'PLATFORM'],
      [hora(5), ACCIONES_DEL_EQUIPO[0], 'USER'],
    ] as const) {
      const a = await prisma.auditLog.create({
        data: { accountId: duena.scope.accountId, actorId: duena.scope.userId, actorKind, action, entity: 'Person', entityId: persona.desde, sourceName: marcado('auditoria'), createdAt },
      });
      auditorias.push(a.id);
    }
  }, 120_000);

  afterAll(async () => {
    await borrarLoMarcado(PREFIJO);
    const quedan = await restos(PREFIJO);
    await app.close();
    expect(quedan).toEqual(SIN_RESTOS);
  }, 60_000);

  describe('Qué cuenta en las cifras de un periodo', () => {
    it('la ventana es [from, to): el mensaje en `from` cuenta', async () => {
      expect(await actividad(duena, 'borde-desde')).toEqual(cifras(1, 1, 0, 0));
      expect(await listaDelPeriodo(duena, 'borde-desde')).toEqual(losChats('desde'));
    });

    it('la ventana es [from, to): el mensaje en `to` no cuenta', async () => {
      expect(await actividad(duena, 'borde-hasta')).toEqual(cifras(0, 0, 0, 0));
      expect(await listaDelPeriodo(duena, 'borde-hasta')).toEqual([]);
    });

    it('se cuentan personas, no chats ni mensajes; la lista trae los dos chats', async () => {
      expect(await actividad(duena, 'personas')).toEqual(cifras(1, 1, 0, 0));
      expect(await listaDelPeriodo(duena, 'personas')).toEqual(losChats('dos-viejo', 'dos-nuevo'));
    });

    it('una nota interna no cuenta, ni como escribir ni como «les escribió el negocio»', async () => {
      expect(await actividad(duena, ['nota', 'nota-entrante'])).toEqual(cifras(0, 0, 0, 0));
      expect(await listaDelPeriodo(duena, 'nota')).toEqual([]);
      expect(await listaDelPeriodo(duena, 'nota-entrante')).toEqual([]);
    });

    it('una llamada, entrante o saliente, no cuenta', async () => {
      expect(await actividad(duena, 'llamada')).toEqual(cifras(0, 0, 0, 0));
      expect(await listaDelPeriodo(duena, 'llamada')).toEqual([]);
    });

    it('un chat resuelto cuenta, y no «sigue sin respuesta»', async () => {
      expect(await actividad(duena, 'resuelto')).toEqual(cifras(1, 0, 0, 0));
      expect(await listaDelPeriodo(duena, 'resuelto')).toEqual(losChats('resuelto'));
    });

    it('lo que quien pregunta archivó cuenta (A48), aunque la Bandeja no lo muestre', async () => {
      expect(await actividad(duena, 'archivado')).toEqual(cifras(3, 0, 0, 0));
      expect(await listaDelPeriodo(duena, 'archivado')).toEqual(losChats('archivado-1', 'archivado-2', 'archivado-3'));
      expect((await lista(duena, { channelId: canal.archivado })).total).toBe(0);
    });

    it('un chat eliminado no cuenta', async () => {
      expect(await actividad(duena, 'eliminado')).toEqual(cifras(0, 0, 0, 0));
      expect(await listaDelPeriodo(duena, 'eliminado')).toEqual([]);
    });

    it('el chat de un contacto bloqueado no cuenta', async () => {
      expect(await actividad(duena, 'bloqueado')).toEqual(cifras(0, 0, 0, 0));
      expect(await listaDelPeriodo(duena, 'bloqueado')).toEqual([]);
    });

    it('el asesor no cuenta ni ve el chat de otro asesor', async () => {
      expect(await actividad(duena, 'alcance')).toEqual(cifras(2, 2, 0, 0));
      expect(await actividad(asesor, 'alcance')).toEqual(cifras(1, 1, 0, 0));
      expect(await listaDelPeriodo(asesor, 'alcance')).toEqual(losChats('mio'));
      expect(await actividad(asesor, 'alcance', { assigneeId: asesor2.scope.userId })).toEqual(cifras(0, 0, 0, 0));
    });

    it('para decidir que «no escribieron» nunca se mira el chat de otro asesor', async () => {
      expect(await actividad(duena, 'repartida')).toEqual(cifras(1, 0, 0, 0));
      expect(await actividad(asesor, 'repartida')).toEqual(cifras(0, 0, 1, 0));
    });

    it('solo historial importado: no «escribieron», se informa aparte (A49)', async () => {
      expect(await actividad(duena, 'importado')).toEqual(cifras(0, 0, 0, 2));
      expect(await listaDelPeriodo(duena, 'importado')).toEqual([]);
    });

    it('lo que el negocio envió en el historial importado no es «les escribió el negocio»', async () => {
      expect(await actividad(duena, 'importado-salida')).toEqual(cifras(0, 0, 0, 0));
    });

    it('con mensaje importado y mensaje nuevo cuenta como «te escribieron», no como importado', async () => {
      expect(await actividad(duena, 'importado-y-nuevo')).toEqual(cifras(1, 0, 0, 0));
    });

    it('el historial importado impide decir que esa persona «no ha escrito»', async () => {
      expect(await actividad(duena, 'importado-y-negocio')).toEqual(cifras(0, 0, 0, 1));
    });

    it('a quien solo le escribió el negocio va en «les escribió el negocio»', async () => {
      expect(await actividad(duena, 'negocio')).toEqual(cifras(0, 0, 1, 0));
      expect(await listaDelPeriodo(duena, 'negocio')).toEqual([]);
    });

    it('un mensaje del negocio fallido o pendiente no cuenta (A50)', async () => {
      expect(await actividad(duena, 'no-salio')).toEqual(cifras(0, 0, 0, 0));
    });

    it('una difusión no cuenta como «les escribió el negocio»', async () => {
      expect(await actividad(duena, 'difusion')).toEqual(cifras(0, 0, 0, 0));
    });

    it('un envío desde la Bandeja, con su `clientId`, sí es «les escribió el negocio»', async () => {
      expect(await actividad(duena, 'bandeja')).toEqual(cifras(0, 0, 1, 0));
    });

    it('«siguen sin respuesta» mira esos mismos chats: esperar en otro chat sin mensajes en el periodo no cuenta', async () => {
      expect(await actividad(duena, 'mismos')).toEqual(cifras(1, 0, 0, 0));
      expect(await listaDelPeriodo(duena, 'mismos')).toEqual(losChats('mismos-respondido'));
    });

    it('quien escribió ayer y hoy cuenta y sale en la lista de los dos días (A11)', async () => {
      const ayer = { from: new Date(DESDE.getTime() - DIA), to: DESDE };
      for (const ventana of [ayer, VENTANA]) {
        expect(await como(duena, () => inbox.activityInWindow({ ...ventana, channelId: canal.ayer }))).toEqual(cifras(1, 0, 0, 0));
        const r = await lista(duena, { inbound: ventana, channelId: canal.ayer });
        expect(r.items.map((i) => i.id)).toEqual([chat['ayer-y-hoy']]);
      }
      // En toda la cuenta, «ayer» solo trae a esa persona: lo de hoy no se cuela.
      expect(await como(duena, () => inbox.activityInWindow(ayer))).toEqual(cifras(1, 0, 0, 0));
    });

    it('quien escribió en un chat archivado no sale como «solo negocio», tampoco filtrando por el otro canal', async () => {
      expect(await actividad(duena, 'negocio-aparte')).toEqual(cifras(0, 0, 0, 0));
      expect(await actividad(duena, ['archivado-aparte', 'negocio-aparte'])).toEqual(cifras(1, 0, 0, 0));
    });

    it('«siguen sin respuesta» son las personas de «sin responder» de la Bandeja entre quienes escribieron; «ya respondidas», la resta', async () => {
      // Sin filtro de canal: la ventana solo tiene datos propios.
      const r = await como(duena, () => inbox.activityInWindow(VENTANA));
      const esperando = await lista(duena, { view: 'unanswered', inbound: VENTANA });
      expect(r.unanswered).toBe(new Set(esperando.items.map((i) => i.personId)).size);
      // Escribieron: desde, dos, resuelto, 3 archivados, mío, ajeno, repartida, importado y nuevo, archivada, mismos,
      // 4 de orden, ayer y hoy, 4 de filtros y 3 de vistas.
      // Esperan: desde, dos, mío, ajeno, 2 de orden, 3 de filtros y el entregado.
      expect(r).toEqual(cifras(24, 10, 2, 3));
      expect(r.wrote - r.unanswered).toBe(14);
    });

    it('la lista del periodo pone primero los que esperan, el que más lleva antes, y después los respondidos (A1)', async () => {
      const r = await lista(duena, { inbound: VENTANA, channelId: canal.orden, order: 'waiting' });
      expect(r.items.map((i) => i.id)).toEqual(['espera-mas', 'espera-menos', 'respondido-despues', 'respondido-antes'].map((n) => chat[n]));
    });

    it('etiqueta, asesor y sin responder a la vez: solo lo que cumple las tres (A13)', async () => {
      const filtros = { assigneeId: asesor.scope.userId, tagId: canal.etiqueta };
      const r = await lista(duena, { view: 'unanswered', inbound: VENTANA, channelId: canal.filtros, ...filtros });
      expect(r.items.map((i) => i.id)).toEqual([chat['tres-si']]);
      expect(r.total).toBe(1);
      expect(await actividad(duena, 'filtros', filtros)).toEqual(cifras(2, 1, 0, 0));
    });
  });

  describe('Otra cuenta (A7)', () => {
    it('no ve nada de esto, ni pidiendo los canales de la primera', async () => {
      // De a un canal: con muchos ids a la vez, el filtro recorta la lista.
      for (const nombre of Object.keys(canal).filter((c) => c !== 'etiqueta')) {
        expect(await actividad(otraEmpresa, nombre)).toEqual(cifras(0, 0, 0, 0));
        expect((await lista(otraEmpresa, { channelId: canal[nombre] })).total).toBe(0);
      }
      expect(await como(otraEmpresa, () => inbox.activityInWindow(VENTANA))).toEqual(cifras(0, 0, 0, 0));
      expect((await lista(otraEmpresa, { inbound: VENTANA })).total).toBe(0);
      const informe = await como(otraEmpresa, () => analytics.overview(VENTANA));
      expect([informe.kpis.newContacts.value, informe.kpis.conversations.value, informe.kpis.wonValue.count]).toEqual([0, 0, 0]);
      expect(await como(otraEmpresa, () => audit.countForAccount(otraEmpresa.scope.accountId, VENTANA))).toBe(0);
    });
  });

  describe('Cada vista de la Bandeja (A4) y el asesor (A5)', () => {
    it.each(['duena', 'gerente', 'asesor'] as const)('%s: listFiltered(view).total === counts()[view]', async (quien) => {
      const s = { duena, gerente, asesor }[quien];
      const conteos = await como(s, () => inbox.counts());
      const totales: Record<string, number> = {};
      for (const view of INBOX_VIEWS) totales[view] = (await lista(s, { view })).total;
      console.log(`[vistas] ${quien}`, JSON.stringify(totales));
      expect(totales).toEqual(Object.fromEntries(INBOX_VIEWS.map((v) => [v, conteos[v]])));
      expect(totales.all).toBeGreaterThan(0);
      // Y lo mismo que devuelve la pantalla.
      const pantalla = (await http(s, '/conversations/counts').expect(200)).body as Record<string, number>;
      for (const view of INBOX_VIEWS) expect(pantalla[view]).toBe(totales[view]);
    });

    it('el asesor solo recibe chats suyos, con y sin periodo', async () => {
      for (const params of [{}, { inbound: VENTANA }]) {
        const r = await lista(asesor, params);
        expect(r.items.length).toBeGreaterThan(0);
        expect(r.items.filter((i) => i.assigneeId !== asesor.scope.userId)).toEqual([]);
      }
    });
  });

  describe('Informes sobre un rango', () => {
    const enVentana = (d: Date) => d >= DESDE && d < HASTA;

    it('overview cuenta exactamente lo creado dentro de [from, to) (A12)', async () => {
      for (const [s, suyo] of [[duena, null], [asesor, asesor.scope.userId]] as const) {
        const { kpis } = await como(s, () => analytics.overview(VENTANA));
        expect(kpis.newContacts.value).toBe(personasCreadas.filter((p) => enVentana(p.creada) && (!suyo || p.duenoId === suyo)).length);
        expect(kpis.conversations.value).toBe(chatsCreados.filter((c) => enVentana(c.creado) && (!suyo || c.asesorId === suyo)).length);
        expect([kpis.wonValue.count, kpis.wonValue.value]).toEqual(suyo ? [1, 1000] : [2, 5000]);
      }
    });

    it('team cuenta por asesor dentro del rango, y el asesor solo se ve a sí mismo (A5)', async () => {
      const esperado = (id: string) => chatsCreados.filter((c) => enVentana(c.creado) && c.asesorId === id).length;
      const equipo = await como(duena, () => analytics.team(VENTANA));
      for (const id of [asesor.scope.userId, asesor2.scope.userId]) {
        expect(equipo.find((m) => m.userId === id)?.conversations).toBe(esperado(id));
      }
      const solo = await como(asesor, () => analytics.team(VENTANA));
      expect(solo.map((m) => [m.userId, m.conversations, m.wonValue])).toEqual([[asesor.scope.userId, esperado(asesor.scope.userId), 1000]]);
    });

    it('la primera respuesta es el promedio de los chats del rango, y «anterior» el del tramo previo', async () => {
      // Propios: 10, 20 y 90 minutos (el de 90, de otro asesor); 300 en el tramo anterior.
      expect((await como(duena, () => analytics.overview(VENTANA))).kpis.firstResponseMinutes).toEqual({ value: 40, previous: 300 });
      expect((await como(asesor, () => analytics.overview(VENTANA))).kpis.firstResponseMinutes).toEqual({ value: 15, previous: 300 });
      expect((await como(asesor, () => analytics.team(VENTANA)))[0]?.firstResponseMinutes).toBe(15);
    });

    it('un chat de la semana anterior que escribe en el periodo cuenta en «escribieron» y no en los chats nuevos (A3)', async () => {
      const { kpis } = await como(duena, () => analytics.overview(VENTANA));
      expect(await listaDelPeriodo(duena, 'personas')).toContain(chat['dos-viejo']);
      expect(chatsCreados.find((c) => c.id === chat['dos-viejo'])!.creado < DESDE).toBe(true);
      expect(kpis.conversations.value).toBe(chatsCreados.filter((c) => enVentana(c.creado)).length);
    });

  });

  describe('Informes de 7 días (A8)', () => {
    // Datos propios fechados desde hoy: las cifras no dependen de cuándo se sembró la base.
    beforeAll(async () => {
      await crearChat('hoy-suyo', 'hoy-informes', { creado: hace(2), respondidoEnMin: 12, mensajes: [escribe(hace(2))] });
      await crearChat('hoy-ia', 'hoy-informes', { creado: hace(2), asesor: null, status: 'RESOLVED', mensajes: [escribe(hace(2)), negocio(hace(2), { ia: true })] });
      await crearChat('hoy-entregado', 'hoy-informes', { creado: hace(2), aiState: 'HANDED_OFF', mensajes: [escribe(hace(2))] });
      const etapa = await prisma.stage.findFirstOrThrow({ where: { accountId: duena.scope.accountId, kind: 'WON', pipeline: { isDefault: true } } });
      await prisma.opportunity.create({
        data: { accountId: duena.scope.accountId, pipelineId: etapa.pipelineId, stageId: etapa.id, personId: persona['hoy-suyo'], ownerId: asesor.scope.userId, title: marcado('hoy-venta'), value: 700, createdAt: hace(2), closedAt: hace(1) },
      });
      await prisma.redzyAction.create({
        data: { accountId: duena.scope.accountId, type: 'TAG_CONTACTS', title: marcado('hoy-tarea'), affected: 1, approvedById: duena.scope.userId, status: 'DONE', createdAt: hace(1) },
      });
    });

    afterAll(async () => {
      await borrarLoMarcado(marcado('hoy-'));
    });

    it.each(['duena', 'asesor'] as const)('%s: con el rango de 7 días, overview y team dan lo mismo que la pantalla de Informes', async (quien) => {
      const s = { duena, asesor }[quien];
      const pantalla = (await http(s, '/analytics/overview?period=7d').expect(200)).body;
      const rango = { from: new Date(pantalla.period.from), to: new Date(pantalla.period.to) };
      const conRango = await como(s, () => analytics.overview(rango));
      // Ninguna comparación es de ceros.
      const { newContacts, conversations, firstResponseMinutes, wonValue } = conRango.kpis;
      for (const cifra of [newContacts.value, conversations.value, firstResponseMinutes.value, wonValue.count, wonValue.value]) expect(cifra).toBeGreaterThan(0);
      expect(conRango.funnel.reduce((n, e) => n + e.count, 0)).toBeGreaterThan(0);
      if (quien === 'duena') {
        for (const cifra of [conRango.ai?.resolvedWithoutHuman, conRango.ai?.handedOff, conRango.redzy?.tasksDone]) expect(cifra).toBeGreaterThan(0);
      }
      expect(conRango.kpis).toEqual(pantalla.kpis);
      expect(conRango.funnel).toEqual(pantalla.funnel);
      expect(conRango.ai?.resolvedWithoutHuman).toBe(pantalla.ai?.resolvedWithoutHuman);
      expect(conRango.ai?.handedOff).toBe(pantalla.ai?.handedOff);
      expect(conRango.redzy).toEqual(pantalla.redzy);
      const equipo = await como(s, () => analytics.team(rango));
      expect(equipo.find((m) => m.userId === asesor.scope.userId)?.conversations).toBeGreaterThan(0);
      expect(equipo).toEqual((await http(s, '/analytics/team?period=7d').expect(200)).body);
    });
  });

  describe('Auditoría (A14)', () => {
    const lineas = async (filtros: Parameters<AuditService['countForAccount']>[1]) => {
      const todas: string[] = [];
      let cursor: string | undefined;
      do {
        const r = await como(duena, () => audit.listForAccount(duena.scope.accountId, { ...filtros, cursor, take: 2 }));
        todas.push(...r.items.map((i) => i.id));
        cursor = r.nextCursor ?? undefined;
      } while (cursor);
      return todas;
    };

    it.each([
      ['el rango, con sus dos bordes incluidos', VENTANA, [0, 1, 2, 3]],
      ['la ventana [from, to) pedida con to − 1 ms', { from: DESDE, to: new Date(HASTA.getTime() - 1) }, [0, 1, 2]],
      ['una categoría', { ...VENTANA, type: 'etiquetas' }, [1]],
    ] as const)('countForAccount coincide con la lista: %s', async (_caso, filtros, esperadas) => {
      const enLista = await lineas(filtros);
      expect(enLista.sort()).toEqual(esperadas.map((i) => auditorias[i]).sort());
      expect(await como(duena, () => audit.countForAccount(duena.scope.accountId, filtros))).toBe(enLista.length);
    });
  });

  describe('Tiempo', () => {
    beforeAll(async () => {
      await crearChat('hoy-espera', 'hoy-tiempo', { creado: hace(2), esperaDesde: hace(2), mensajes: [escribe(hace(2))] });
      await crearChat('hoy-respondido', 'hoy-tiempo', { creado: hace(3), mensajes: [escribe(hace(3)), negocio(hace(3))] });
    });

    afterAll(async () => {
      await borrarLoMarcado(marcado('hoy-'));
    });

    it('la actividad de 366 días tarda menos de 2 s', async () => {
      const to = new Date();
      const from = new Date(to.getTime() - 366 * DIA);
      const accountId = duena.scope.accountId;
      const [chats, mensajes] = await Promise.all([prisma.conversation.count({ where: { accountId } }), prisma.message.count({ where: { accountId } })]);
      const inicio = performance.now();
      const r = await como(duena, () => inbox.activityInWindow({ from, to }));
      const ms = performance.now() - inicio;
      console.log(`[tiempo] activityInWindow 366 días: ${ms.toFixed(1)} ms · cuenta: ${chats} chats, ${mensajes} mensajes · ${JSON.stringify(r)}`);
      expect(r.wrote).toBeGreaterThanOrEqual(2);
      expect(await como(duena, () => inbox.activityInWindow({ from, to, channelId: canal['hoy-tiempo'] }))).toEqual(cifras(2, 1, 0, 0));
      expect(ms).toBeLessThan(2000);
    });
  });

  /** Solo con `REDZY_VOLUMEN=1`: el mismo tiempo, con el volumen de una cuenta grande. Todo lo creado lleva la marca en su id. */
  describe.skipIf(process.env.REDZY_VOLUMEN !== '1')('Tiempo con volumen', () => {
    const PERSONAS = 5_000;
    const CHATS = 6_000;
    const MENSAJES = 200_000;
    const MARCA = `${PREFIJO_VOLUMEN}${Date.now().toString(36)}-`;
    const id = (tipo: string, i: number) => `${MARCA}${tipo}${i}`;
    const idsDe = (tipo: string, n: number) => Array.from({ length: n }, (_, i) => id(tipo, i));
    const tabla: { medida: string; ms: number; resultado: string }[] = [];
    let responsables: string[] = [];

    // Azar con semilla fija: el reparto es el mismo en cada corrida.
    let semilla = 20_260_328;
    const azar = () => (semilla = (semilla * 48_271) % 2_147_483_647) / 2_147_483_647;
    const entero = (n: number) => Math.floor(azar() * n);

    const estadisticas = async () => {
      for (const t of ['"Person"', '"Conversation"', '"Message"', '"PersonTag"']) await prisma.$executeRawUnsafe(`ANALYZE ${t}`);
    };

    beforeAll(async () => {
      const accountId = duena.scope.accountId;
      const ahora = Date.now();
      await borrarLoMarcado(PREFIJO_VOLUMEN);
      expect(await restos(PREFIJO_VOLUMEN)).toEqual(SIN_RESTOS);
      // La demo tiene dos asesores: la gerente hace de tercer responsable.
      responsables = [asesor.scope.userId, asesor2.scope.userId, gerente.scope.userId];

      await prisma.channelConnection.createMany({
        data: idsDe('n', 3).map((c, i) => ({ id: c, accountId, type: 'WHATSAPP' as const, name: `${MARCA}canal ${i}`, externalId: c })),
      });
      await prisma.tag.createMany({ data: idsDe('t', 5).map((t) => ({ id: t, accountId, name: t })) });
      for (const lote of lotes(idsDe('p', PERSONAS).map((p, i) => ({ id: p, accountId, name: p, ownerId: responsables[i % 3], blockedAt: i % 100 === 99 ? new Date() : null })))) {
        await prisma.person.createMany({ data: lote });
      }
      for (const lote of lotes(idsDe('p', PERSONAS).map((personId, i) => ({ accountId, personId, tagId: id('t', i % 5) })))) {
        await prisma.personTag.createMany({ data: lote });
      }

      // Mensajes repartidos entre los chats a lo largo de los 366 días.
      const ultimo = Array.from({ length: CHATS }, () => 0);
      const delCliente = Array.from({ length: CHATS }, () => 0);
      const mensajes = Array.from({ length: MENSAJES }, (_, i) => {
        const c = i % CHATS;
        const at = ahora - entero(366 * DIA - HORA) - 60_000;
        const tipo = azar() * 100;
        const entra = tipo < 50 || (tipo >= 87 && tipo < 88.5) || (tipo >= 90 && tipo < 94);
        const m = {
          id: id('m', i),
          accountId,
          conversationId: id('c', c),
          direction: entra ? ('INBOUND' as const) : ('OUTBOUND' as const),
          senderType: entra ? ('CONTACT' as const) : ('USER' as const),
          // 50 % entrante, 30 % enviado, 4 % nota, 3 % llamada, 8 % importado, 2 % fallido, 0,5 % pendiente, 2,5 % difusión.
          type: tipo >= 80 && tipo < 84 ? ('NOTE' as const) : tipo >= 84 && tipo < 87 ? ('CALL' as const) : ('TEXT' as const),
          imported: tipo >= 90 && tipo < 98,
          status: entra ? ('RECEIVED' as const) : tipo >= 87 && tipo < 90 ? ('FAILED' as const) : tipo >= 98.0 && tipo < 98.5 ? ('PENDING' as const) : ('SENT' as const),
          clientId: tipo >= 98.5 ? `bc:${MARCA}${i}` : null,
          body: `mensaje de volumen ${i}`,
          createdAt: new Date(at),
        };
        ultimo[c] = Math.max(ultimo[c], at);
        if (entra && !m.imported) delCliente[c] = Math.max(delCliente[c], at);
        return m;
      });

      const chats = Array.from({ length: CHATS }, (_, c) => {
        const estado = azar();
        const status = estado < 0.2 ? ('RESOLVED' as const) : estado < 0.35 ? ('BOT' as const) : ('OPEN' as const);
        const espera = status !== 'RESOLVED' && azar() < 0.25 && delCliente[c] > 0;
        return {
          id: id('c', c),
          accountId,
          // Las primeras mil personas tienen dos chats.
          personId: id('p', c % PERSONAS),
          channelId: id('n', c % 3 === 0 ? entero(3) : (c >> 2) % 3),
          assigneeId: azar() < 0.1 ? null : responsables[entero(3)],
          status,
          aiState: azar() < 0.1 ? ('HANDED_OFF' as const) : ('ATTENDING' as const),
          awaitingSince: espera ? new Date(delCliente[c]) : null,
          hiddenAt: azar() < 0.01 ? new Date() : null,
          createdAt: new Date(ahora - 366 * DIA),
          lastMessageAt: new Date(ultimo[c]),
          lastInboundAt: delCliente[c] ? new Date(delCliente[c]) : null,
        };
      });
      for (const lote of lotes(chats)) await prisma.conversation.createMany({ data: lote });
      for (const lote of lotes(mensajes)) await prisma.message.createMany({ data: lote });
      await estadisticas();
    }, 900_000);

    afterAll(async () => {
      await borrarLoMarcado(PREFIJO_VOLUMEN);
      await estadisticas();
      const quedan = await restos(PREFIJO_VOLUMEN);
      console.log(`[volumen] restos después de borrar: ${JSON.stringify(quedan)}`);
      expect(quedan).toEqual(SIN_RESTOS);
    }, 900_000);

    /** Tres veces; se queda con la peor. */
    const medir = async (medida: string, consulta: (ventana: { from: Date; to: Date }) => Promise<object>) => {
      const to = new Date();
      const ventana = { from: new Date(to.getTime() - 366 * DIA), to };
      const tiempos: number[] = [];
      let resultado: object = {};
      for (let i = 0; i < 3; i++) {
        const inicio = performance.now();
        resultado = await consulta(ventana);
        tiempos.push(performance.now() - inicio);
      }
      const ms = Math.round(Math.max(...tiempos));
      tabla.push({ medida, ms, resultado: JSON.stringify(resultado) });
      console.log(`[volumen] ${medida}: peor ${ms} ms (${tiempos.map((t) => Math.round(t)).join(' / ')}) · ${JSON.stringify(resultado)}`);
      return ms;
    };
    const filtros = () => ({ channelId: id('n', 0), assigneeId: asesor.scope.userId, tagId: id('t', 0) });

    it('creó el volumen pedido', async () => {
      const deLaMarca = { id: { startsWith: MARCA } };
      const creado = {
        personas: await prisma.person.count({ where: deLaMarca }),
        chats: await prisma.conversation.count({ where: deLaMarca }),
        mensajes: await prisma.message.count({ where: deLaMarca }),
      };
      console.log(`[volumen] creado: ${JSON.stringify(creado)}`);
      expect(creado).toEqual({ personas: PERSONAS, chats: CHATS, mensajes: MENSAJES });
    }, 60_000);

    it.each([
      ['sin filtros', () => ({}), 'duena'],
      ['con canal', () => ({ channelId: filtros().channelId }), 'duena'],
      ['con responsable', () => ({ assigneeId: filtros().assigneeId }), 'duena'],
      ['con etiqueta', () => ({ tagId: filtros().tagId }), 'duena'],
      ['con canal, responsable y etiqueta', filtros, 'duena'],
      ['como asesor', () => ({}), 'asesor'],
    ] as const)('activityInWindow de 366 días %s tarda menos de 2 s', async (caso, extra, quien) => {
      const s = { duena, asesor }[quien];
      const ms = await medir(`activityInWindow ${caso}`, (v) => como(s, () => inbox.activityInWindow({ ...v, ...extra() })));
      expect(ms).toBeLessThan(2000);
    }, 120_000);

    it('listFiltered de 366 días, primera página, tarda menos de 2 s', async () => {
      const ms = await medir('listFiltered primera página', async (v) => {
        const r = await lista(duena, { inbound: v, order: 'waiting', take: 10 });
        return { total: r.total, filas: r.items.length };
      });
      console.table(tabla);
      expect(ms).toBeLessThan(2000);
    }, 120_000);
  });
});
