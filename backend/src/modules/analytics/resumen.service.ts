import { soloMisCanales } from '../../common/context/canales.js';
import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { Prisma } from '../../generated/prisma/client.js';
import { noEsChatSilencioso } from '../inbox/silent-chat.js';
import { SERVICE_WINDOW_MS } from '../inbox/inbox.types.js';
import { rangoDeDias, type RangoDeDias } from './period.js';

const HORA = 3_600_000;
const DIA = 24 * HORA;
/** Menos de esto para que cierren las 24 h es urgente. */
const POR_CERRAR_MS = 4 * HORA;
const MARCAS_DE_COMPRA = ['QUIERE_COMPRAR', 'PIDE_PRECIO'];

const cambio = (actual: number, antes: number) => (antes ? Math.round(((actual - antes) / antes) * 100) : actual ? 100 : 0);

/**
 * A1 · Lo que hay que hacer hoy. Modelo de solo lectura, como Informes.
 * El asesor ve solo lo asignado a él: el filtro va aquí, en el servidor.
 */
@Injectable()
export class ResumenService {
  constructor(private readonly prisma: PrismaService) {}

  async resumen(fechas: { desde?: string; hasta?: string } = {}, now = new Date()) {
    const scope = TenantContext.current();
    const { accountId } = scope;
    const asesor = scope.role === 'ADVISOR';
    const { timezone } = await this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { timezone: true } });
    const rango = rangoDeDias(timezone, fechas, now);
    if ('outOfRange' in rango) throw new BadRequestException('Elige como máximo un año.');
    const [porResponder, compradores, cifras, horas, enVentana] = await Promise.all([
      this.archivados().then((ids) => this.porResponder(now, ids)),
      this.compradores(now),
      this.cifras(timezone, rango),
      // El asesor ve solo «Hoy»: lo demás no se calcula.
      asesor ? [] : this.horas(timezone, now),
      this.enVentana(now),
    ]);
    const { ocultos, ...pendientes } = porResponder;
    const { interes, turnos, ...numeros } = cifras;
    return {
      periodo: { desde: rango.desde, hasta: rango.hasta, unidad: rango.unidad },
      porResponder: pendientes,
      compradores,
      cifras: { ...numeros, esperando: pendientes.waiting },
      enVentana,
      horas,
      equipo: asesor ? null : await this.equipo(ocultos, rango),
      detalle: asesor ? null : await this.detalle(timezone, rango, interes, { from: rango.prevFrom, to: rango.prevTo }, turnos),
    };
  }

  private mios(): Prisma.ConversationWhereInput {
    const scope = TenantContext.current();
    return { ...(scope.role === 'ADVISOR' ? { assigneeId: scope.userId } : {}), ...soloMisCanales() };
  }

  /** El mismo filtro de `mios` para las consultas con SQL, sobre el alias `c` de "Conversation". */
  private miosSql() {
    const scope = TenantContext.current();
    return scope.role === 'ADVISOR' ? Prisma.sql`AND c."assigneeId" = ${scope.userId}` : Prisma.empty;
  }

  /** Lo que esta persona archivó y el cliente no ha vuelto a escribir: la bandeja no lo cuenta y aquí tampoco. */
  private async archivados(): Promise<string[]> {
    const { accountId, userId } = TenantContext.current();
    const filas = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT c."id" FROM "Conversation" c
      JOIN "ConversationUserState" s ON s."conversationId" = c."id" AND s."userId" = ${userId}
      WHERE c."accountId" = ${accountId} AND s."archivedAt" IS NOT NULL AND (c."lastInboundAt" IS NULL OR c."lastInboundAt" <= s."archivedAt")`;
    return filas.map((f) => f.id);
  }

  private esperandoWhere(ocultos: string[]): Prisma.ConversationWhereInput {
    const { accountId } = TenantContext.current();
    // La misma cuenta de «sin responder» que la bandeja y el aviso de atención.
    return { accountId, ...this.mios(), awaitingSince: { not: null }, status: { not: 'RESOLVED' }, person: { blockedAt: null }, ...(ocultos.length ? { id: { notIn: ocultos } } : {}) };
  }

  private async porResponder(now: Date, ocultos: string[]) {
    const where = this.esperandoWhere(ocultos);
    const corte = new Date(now.getTime() - SERVICE_WINDOW_MS);
    const corteUrgente = new Date(corte.getTime() + POR_CERRAR_MS);
    const select = {
      id: true,
      lastInboundAt: true,
      awaitingSince: true,
      person: { select: { name: true } },
      messages: { where: { direction: 'INBOUND' as const }, orderBy: { createdAt: 'desc' as const }, take: 1, select: { body: true } },
    };
    const [waiting, closed, closingSoon, urgentes, resto] = await Promise.all([
      this.prisma.conversation.count({ where }),
      this.prisma.conversation.count({ where: { AND: [where, { lastInboundAt: { lte: corte } }] } }),
      this.prisma.conversation.count({ where: { AND: [where, { lastInboundAt: { gt: corte, lte: corteUrgente } }] } }),
      this.prisma.conversation.findMany({ where: { AND: [where, { lastInboundAt: { gt: corte, lte: corteUrgente } }] }, orderBy: { lastInboundAt: 'asc' }, take: 5, select }),
      this.prisma.conversation.findMany({ where: { AND: [where, { lastInboundAt: { gt: corteUrgente } }] }, orderBy: { awaitingSince: 'asc' }, take: 5, select }),
    ]);
    const chats = [...urgentes, ...resto].slice(0, 5).map((c) => ({
      conversationId: c.id,
      name: c.person.name,
      preview: c.messages[0]?.body ?? null,
      closesAt: new Date(c.lastInboundAt!.getTime() + SERVICE_WINDOW_MS),
      urgent: c.lastInboundAt! <= corteUrgente,
    }));
    return { chats, waiting, closingSoon, closed, ocultos };
  }

  /** Clientes marcados en los últimos 7 días como que quieren comprar o piden precio, con su chat más reciente. */
  private async compradores(now: Date) {
    const { accountId } = TenantContext.current();
    const suyos: Prisma.ConversationWhereInput = { accountId, ...this.mios(), ...noEsChatSilencioso };
    const marcas = await this.prisma.personTag.findMany({
      where: {
        accountId,
        createdAt: { gte: new Date(now.getTime() - 7 * DIA) },
        tag: { systemKey: { in: MARCAS_DE_COMPRA } },
        person: { mergedIntoId: null, blockedAt: null, conversations: { some: suyos } },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        personId: true,
        tag: { select: { name: true } },
        person: { select: { name: true, conversations: { where: suyos, orderBy: { lastMessageAt: 'desc' }, take: 1, select: { id: true } } } },
      },
    });
    const porPersona = new Map(marcas.map((m) => [m.personId, m] as const).reverse());
    return marcas
      .filter((m) => porPersona.get(m.personId) === m)
      .slice(0, 5)
      .map((m) => ({ conversationId: m.person.conversations[0].id, name: m.person.name, tag: m.tag.name }));
  }

  /** Clientes distintos que escribieron entre dos instantes. */
  private escribieron(gte: Date, lt: Date) {
    const { accountId } = TenantContext.current();
    return Prisma.sql`
      SELECT DISTINCT c."personId" AS id FROM "Message" m
      JOIN "Conversation" c ON c."id" = m."conversationId" AND c."accountId" = m."accountId"
      WHERE m."accountId" = ${accountId} AND m."direction" = 'INBOUND' AND NOT m."imported"
        AND c."lastMessageAt" >= ${gte} AND m."createdAt" >= ${gte} AND m."createdAt" < ${lt} ${this.miosSql()}`;
  }

  /**
   * Cada turno del cliente (un mensaje suyo que no sigue a otro suyo) con la primera respuesta que tuvo, si tuvo.
   * Las notas, las difusiones, lo importado y lo que falló no son respuesta.
   */
  private turnos(gte: Date, lt: Date) {
    const { accountId } = TenantContext.current();
    return Prisma.sql`
      WITH m AS (
        SELECT m."conversationId", m."direction", m."createdAt",
          LAG(m."direction") OVER (PARTITION BY m."conversationId" ORDER BY m."createdAt", m."id") AS antes
        FROM "Message" m
        JOIN "Conversation" c ON c."id" = m."conversationId" AND c."accountId" = m."accountId"
        WHERE m."accountId" = ${accountId} AND c."lastMessageAt" >= ${gte} AND m."createdAt" >= ${new Date(gte.getTime() - DIA)} ${this.miosSql()}
          AND m."type" <> 'NOTE' AND m."status" <> 'FAILED' AND NOT m."imported" AND (m."clientId" IS NULL OR m."clientId" NOT LIKE 'bc:%')
      ), t AS (
        SELECT m."conversationId", m."createdAt", r."senderType", r."senderUserId",
          EXTRACT(EPOCH FROM (r."createdAt" - m."createdAt")) / 60 AS minutos
        FROM m
        LEFT JOIN LATERAL (
          SELECT o."createdAt", o."senderType", o."senderUserId" FROM "Message" o
          WHERE o."accountId" = ${accountId} AND o."conversationId" = m."conversationId" AND o."direction" = 'OUTBOUND'
            AND o."createdAt" > m."createdAt" AND o."type" <> 'NOTE' AND o."status" <> 'FAILED' AND (o."clientId" IS NULL OR o."clientId" NOT LIKE 'bc:%')
          ORDER BY o."createdAt" LIMIT 1
        ) r ON true
        WHERE m."direction" = 'INBOUND' AND m.antes IS DISTINCT FROM 'INBOUND' AND m."createdAt" >= ${gte} AND m."createdAt" < ${lt}
      )`;
  }

  /** La columna guarda UTC sin zona: primero se dice que es UTC y luego se pasa a la zona de la cuenta. */
  private cubo(columna: Prisma.Sql, timezone: string, unidad: string) {
    return Prisma.sql`to_char(date_trunc(${unidad}, (${columna} AT TIME ZONE 'UTC') AT TIME ZONE ${timezone}), 'YYYY-MM-DD')`;
  }

  /** Tiempos de respuesta: una fila por barra de la gráfica y una (`cubo` nulo) con el total del rango. */
  private rapidez(gte: Date, lt: Date, timezone: string, unidad: string) {
    return this.prisma.$queryRaw<{ cubo: string | null; mediana: number | null; turnos: number; menos15: number; hasta60: number; mas60: number }[]>`
      ${this.turnos(gte, lt)}
      SELECT cubo, percentile_cont(0.5) WITHIN GROUP (ORDER BY minutos)::float AS mediana, COUNT(*)::int AS turnos,
        COUNT(*) FILTER (WHERE minutos <= 15)::int AS menos15,
        COUNT(*) FILTER (WHERE minutos > 15 AND minutos <= 60)::int AS hasta60,
        COUNT(*) FILTER (WHERE minutos > 60)::int AS mas60
      FROM (SELECT ${this.cubo(Prisma.sql`t."createdAt"`, timezone, unidad)} AS cubo, minutos FROM t) x
      GROUP BY GROUPING SETS ((cubo), ())`;
  }

  /** De los que escribieron, a cuántos les quedó cada marca en el rango. */
  private async interes(gte: Date, lt: Date) {
    const { accountId } = TenantContext.current();
    const [f] = await this.prisma.$queryRaw<{ escribieron: number; duda: number; precio: number; comprar: number; quieren: number; reclamo: number }[]>`
      WITH e AS (${this.escribieron(gte, lt)}), marcas AS (
        SELECT e.id, t."systemKey" AS marca FROM e
        JOIN "PersonTag" pt ON pt."personId" = e.id AND pt."accountId" = ${accountId} AND pt."createdAt" >= ${gte} AND pt."createdAt" < ${lt}
        JOIN "Tag" t ON t."id" = pt."tagId" AND t."systemKey" IS NOT NULL
      )
      SELECT (SELECT COUNT(*)::int FROM e) AS escribieron,
        COUNT(DISTINCT id) FILTER (WHERE marca = 'TIENE_DUDA')::int AS duda,
        COUNT(DISTINCT id) FILTER (WHERE marca = 'PIDE_PRECIO')::int AS precio,
        COUNT(DISTINCT id) FILTER (WHERE marca = 'QUIERE_COMPRAR')::int AS comprar,
        COUNT(DISTINCT id) FILTER (WHERE marca IN (${Prisma.join(MARCAS_DE_COMPRA)}))::int AS quieren,
        COUNT(DISTINCT id) FILTER (WHERE marca = 'RECLAMO')::int AS reclamo
      FROM marcas`;
    return f;
  }

  private async cifras(timezone: string, r: RangoDeDias) {
    const scope = TenantContext.current();
    const { accountId } = scope;
    const personMine = scope.role === 'ADVISOR' ? { ownerId: scope.userId } : {};
    const nuevos = (gte: Date, lt: Date) => this.prisma.person.count({ where: { accountId, createdAt: { gte, lt }, mergedIntoId: null, ...personMine } });

    const [interes, antes, turnos, turnosAntes, n, nPrev] = await Promise.all([
      this.interes(r.from, r.to),
      this.interes(r.prevFrom, r.prevTo),
      this.rapidez(r.from, r.to, timezone, r.unidad),
      this.rapidez(r.prevFrom, r.prevTo, timezone, r.unidad),
      nuevos(r.from, r.to),
      nuevos(r.prevFrom, r.prevTo),
    ]);
    const total = turnos.find((f) => f.cubo === null);
    const totalAntes = turnosAntes.find((f) => f.cubo === null);
    const minutos = (v?: number | null) => (v == null ? null : Math.round(v));
    const pronto = (f?: { menos15: number; turnos: number }) => (f?.turnos ? Math.round((f.menos15 / f.turnos) * 100) : null);
    return {
      escribieron: { value: interes.escribieron, change: cambio(interes.escribieron, antes.escribieron) },
      respuesta: { minutes: minutos(total?.mediana), previous: minutos(totalAntes?.mediana), pronto: pronto(total), prontoAntes: pronto(totalAntes) },
      contactosNuevos: { value: n, change: cambio(n, nPrev) },
      quieren: { value: interes.quieren, previous: antes.quieren },
      interes,
      turnos,
    };
  }

  /** Clientes a los que hoy se les puede escribir sin plantilla. */
  private async enVentana(now: Date) {
    const { accountId } = TenantContext.current();
    return this.prisma.person.count({
      where: { accountId, blockedAt: null, mergedIntoId: null, conversations: { some: { accountId, ...this.mios(), ...noEsChatSilencioso, lastInboundAt: { gt: new Date(now.getTime() - SERVICE_WINDOW_MS) } } } },
    });
  }

  /** Lo de las pestañas Clientes, Atención y Mensajes. Solo para quien ve toda la cuenta. */
  private async detalle(
    timezone: string,
    r: RangoDeDias,
    interes: { escribieron: number; duda: number; precio: number; comprar: number; reclamo: number },
    anterior: { from: Date; to: Date },
    turnos: { cubo: string | null; mediana: number | null; turnos: number; menos15: number; hasta60: number; mas60: number }[],
  ) {
    const { accountId } = TenantContext.current();
    const del = Prisma.sql`
      FROM "Message" m
      JOIN "Conversation" c ON c."id" = m."conversationId" AND c."accountId" = m."accountId"
      WHERE m."accountId" = ${accountId} AND NOT m."imported" AND c."lastMessageAt" >= ${r.from} AND m."createdAt" >= ${r.from} AND m."createdAt" < ${r.to}`;
    const [mensajes, personas, origen, quien, aPersona, contactos, marcados, creados, antes] = await Promise.all([
      this.prisma.$queryRaw<{ cubo: string; recibidos: number; enviados: number }[]>`
        SELECT ${this.cubo(Prisma.sql`m."createdAt"`, timezone, r.unidad)} AS cubo,
          COUNT(*) FILTER (WHERE m."direction" = 'INBOUND')::int AS recibidos,
          COUNT(*) FILTER (WHERE m."direction" = 'OUTBOUND' AND m."type" <> 'NOTE' AND m."status" <> 'FAILED')::int AS enviados
        ${del} GROUP BY 1`,
      // Nuevo en una barra: el contacto se creó en ese mismo día (o semana). «Volvió»: ya existía antes del rango.
      this.prisma.$queryRaw<{ cubo: string | null; nuevos: number; recurrentes: number; volvieron: number }[]>`
        SELECT cubo, COUNT(DISTINCT id) FILTER (WHERE creado = cubo AND NOT antes)::int AS nuevos,
          COUNT(DISTINCT id) FILTER (WHERE creado <> cubo OR antes)::int AS recurrentes,
          COUNT(DISTINCT id) FILTER (WHERE antes)::int AS volvieron
        FROM (
          SELECT p."id", p."createdAt" < ${r.from} AS antes,
            ${this.cubo(Prisma.sql`m."createdAt"`, timezone, r.unidad)} AS cubo,
            ${this.cubo(Prisma.sql`p."createdAt"`, timezone, r.unidad)} AS creado
          FROM "Message" m
          JOIN "Conversation" c ON c."id" = m."conversationId" AND c."accountId" = m."accountId"
          JOIN "Person" p ON p."id" = c."personId" AND p."accountId" = m."accountId"
          WHERE m."accountId" = ${accountId} AND m."direction" = 'INBOUND' AND NOT m."imported"
            AND c."lastMessageAt" >= ${r.from} AND m."createdAt" >= ${r.from} AND m."createdAt" < ${r.to}
        ) x
        GROUP BY GROUPING SETS ((cubo), ())`,
      this.prisma.$queryRaw<{ fuente: string; chats: number }[]>`
        SELECT COALESCE(c."referral"->>'headline', CASE WHEN c."referral" IS NULL THEN 'Escribió directo' ELSE 'Anuncio' END) AS fuente,
          COUNT(DISTINCT c."id")::int AS chats
        ${del} AND m."direction" = 'INBOUND' GROUP BY 1 ORDER BY 2 DESC, 1`,
      // Quién contestó mira todo lo que se le respondió al chat desde que escribió, no solo la primera respuesta.
      this.prisma.$queryRaw<{ equipo: number; ia: number; automatico: number; sin: number }[]>`
        ${this.turnos(r.from, r.to)}
        SELECT COUNT(*) FILTER (WHERE persona)::int AS equipo, COUNT(*) FILTER (WHERE NOT persona AND ia)::int AS ia,
          COUNT(*) FILTER (WHERE NOT persona AND NOT ia AND automatico)::int AS automatico,
          COUNT(*) FILTER (WHERE NOT persona AND NOT ia AND NOT automatico)::int AS sin
        FROM (
          SELECT COALESCE(bool_or(o."senderType" = 'USER'), false) AS persona, COALESCE(bool_or(o."senderType" = 'AI'), false) AS ia,
            COALESCE(bool_or(o."senderType" = 'SYSTEM'), false) AS automatico
          FROM (SELECT "conversationId", MIN("createdAt") AS desde FROM t GROUP BY 1) e
          LEFT JOIN "Message" o ON o."accountId" = ${accountId} AND o."conversationId" = e."conversationId" AND o."direction" = 'OUTBOUND'
            AND o."createdAt" > e.desde AND o."type" <> 'NOTE' AND o."status" <> 'FAILED' AND (o."clientId" IS NULL OR o."clientId" NOT LIKE 'bc:%')
          GROUP BY e."conversationId"
        ) x`,
      // Los chats que la IA pasó a una persona en estas fechas: lo dice la nota que deja al pasarlos.
      this.prisma.conversation.count({ where: { accountId, messages: { some: { accountId, type: 'NOTE', senderType: 'AI', body: { startsWith: '🤝 Paso a asesor' }, createdAt: { gte: r.from, lt: r.to } } } } }),
      this.prisma.person.count({ where: { accountId, mergedIntoId: null } }),
      // Para las líneas pequeñas de las cifras: marcas de compra y contactos creados en cada barra.
      // Solo quienes además escribieron en el rango, como la cifra: marcar en bloque a contactos callados no la mueve.
      this.prisma.$queryRaw<{ cubo: string; n: number }[]>`
        WITH e AS (${this.escribieron(r.from, r.to)})
        SELECT ${this.cubo(Prisma.sql`pt."createdAt"`, timezone, r.unidad)} AS cubo, COUNT(DISTINCT pt."personId")::int AS n
        FROM "PersonTag" pt
        JOIN e ON e.id = pt."personId"
        JOIN "Tag" t ON t."id" = pt."tagId" AND t."systemKey" IN (${Prisma.join(MARCAS_DE_COMPRA)})
        WHERE pt."accountId" = ${accountId} AND pt."createdAt" >= ${r.from} AND pt."createdAt" < ${r.to}
        GROUP BY 1`,
      this.prisma.$queryRaw<{ cubo: string; n: number }[]>`
        SELECT ${this.cubo(Prisma.sql`p."createdAt"`, timezone, r.unidad)} AS cubo, COUNT(*)::int AS n
        FROM "Person" p
        WHERE p."accountId" = ${accountId} AND p."mergedIntoId" IS NULL AND p."createdAt" >= ${r.from} AND p."createdAt" < ${r.to}
        GROUP BY 1`,
      // Los mensajes del periodo anterior, para decir si subieron o bajaron.
      this.prisma.$queryRaw<{ recibidos: number; enviados: number }[]>`
        SELECT COUNT(*) FILTER (WHERE m."direction" = 'INBOUND')::int AS recibidos,
          COUNT(*) FILTER (WHERE m."direction" = 'OUTBOUND' AND m."type" <> 'NOTE' AND m."status" <> 'FAILED')::int AS enviados
        FROM "Message" m
        JOIN "Conversation" c ON c."id" = m."conversationId" AND c."accountId" = m."accountId"
        WHERE m."accountId" = ${accountId} AND NOT m."imported" AND c."lastMessageAt" >= ${anterior.from} AND m."createdAt" >= ${anterior.from} AND m."createdAt" < ${anterior.to}`,
    ]);
    const total = turnos.find((f) => f.cubo === null);
    const porDia = r.cubos.map((dia) => {
      const m = mensajes.find((f) => f.cubo === dia);
      const p = personas.find((f) => f.cubo === dia);
      const t = turnos.find((f) => f.cubo === dia);
      return {
        dia,
        nuevos: p?.nuevos ?? 0,
        recurrentes: p?.recurrentes ?? 0,
        recibidos: m?.recibidos ?? 0,
        enviados: m?.enviados ?? 0,
        minutos: t?.mediana == null ? null : Math.round(t.mediana),
        pronto: t?.turnos ? Math.round((t.menos15 / t.turnos) * 100) : null,
        quieren: marcados.find((f) => f.cubo === dia)?.n ?? 0,
        creados: creados.find((f) => f.cubo === dia)?.n ?? 0,
      };
    });
    const { menos15 = 0, hasta60 = 0, mas60 = 0, turnos: todos = 0 } = total ?? {};
    // Más de cinco anuncios no caben en la rosca: el resto va junto.
    const fuentes = origen.length > 5 ? [...origen.slice(0, 4), { fuente: 'Otros', chats: origen.slice(4).reduce((s, o) => s + o.chats, 0) }] : origen;
    return {
      porDia,
      antes: antes[0],
      contactos,
      volvieron: personas.find((f) => f.cubo === null)?.volvieron ?? 0,
      interes: { escribieron: interes.escribieron, duda: interes.duda, precio: interes.precio, comprar: interes.comprar, reclamo: interes.reclamo },
      origen: fuentes,
      rapidez: { menos15, hasta60, mas60, sin: todos - menos15 - hasta60 - mas60 },
      quien: quien[0],
      aPersona,
    };
  }

  /** Mensajes de clientes de los últimos 30 días: 7 días (lunes primero) × mañana, mediodía, tarde y noche, en la zona de la cuenta. */
  private async horas(timezone: string, now: Date) {
    const { accountId } = TenantContext.current();
    const filas = await this.prisma.$queryRaw<{ dia: number; franja: number; n: number }[]>`
      SELECT dia, CASE WHEN hora >= 6 AND hora < 11 THEN 0 WHEN hora >= 11 AND hora < 14 THEN 1 WHEN hora >= 14 AND hora < 19 THEN 2 ELSE 3 END AS franja,
        COUNT(*)::int AS n
      FROM (
        -- La columna guarda UTC sin zona: primero se dice que es UTC y luego se pasa a la zona de la cuenta.
        SELECT EXTRACT(ISODOW FROM local)::int AS dia, EXTRACT(HOUR FROM local)::int AS hora
        FROM (
          SELECT (m."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timezone} AS local
          FROM "Message" m
          JOIN "Conversation" c ON c."id" = m."conversationId" AND c."accountId" = m."accountId"
          WHERE m."accountId" = ${accountId} AND m."direction" = 'INBOUND' AND NOT m."imported"
            AND c."lastMessageAt" >= ${new Date(now.getTime() - 30 * DIA)} AND m."createdAt" >= ${new Date(now.getTime() - 30 * DIA)}
        ) l
      ) h
      GROUP BY 1, 2`;
    const horas = Array.from({ length: 7 }, () => [0, 0, 0, 0]);
    for (const f of filas) horas[f.dia - 1][f.franja] = f.n;
    return horas;
  }

  /** Chats esperando por persona del equipo, con el dueño y el administrador, y lo que contestó cada quien en el rango. */
  private async equipo(ocultos: string[], r: RangoDeDias) {
    const { accountId } = TenantContext.current();
    const [miembros, grupos, contestado] = await Promise.all([
      this.prisma.membership.findMany({
        where: { accountId, isActive: true, role: { not: 'VIEWER' } },
        orderBy: { createdAt: 'asc' },
        select: { userId: true, user: { select: { name: true } } },
      }),
      this.prisma.conversation.groupBy({ by: ['assigneeId'], where: this.esperandoWhere(ocultos), _count: { _all: true } }),
      this.prisma.$queryRaw<{ userId: string; chats: number; minutos: number | null }[]>`
        ${this.turnos(r.from, r.to)}
        SELECT "senderUserId" AS "userId", COUNT(DISTINCT "conversationId")::int AS chats,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY minutos)::float AS minutos
        FROM t WHERE "senderType" = 'USER' AND "senderUserId" IS NOT NULL GROUP BY 1`,
    ]);
    const de = (id: string) => grupos.find((g) => g.assigneeId === id)?._count._all ?? 0;
    const personas = miembros.map((m) => {
      const c = contestado.find((f) => f.userId === m.userId);
      return { userId: m.userId, name: m.user.name, waiting: de(m.userId), chats: c?.chats ?? 0, minutos: c?.minutos == null ? null : Math.round(c.minutos) };
    });
    // Lo que nadie del equipo tiene (sin asignar, o asignado a quien ya no está) queda sin atender: se cuenta junto.
    const total = grupos.reduce((s, g) => s + g._count._all, 0);
    return { personas, sinAsignar: total - personas.reduce((s, p) => s + p.waiting, 0) };
  }
}
