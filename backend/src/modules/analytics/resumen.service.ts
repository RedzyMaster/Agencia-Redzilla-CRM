import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { Prisma } from '../../generated/prisma/client.js';
import { noEsChatSilencioso } from '../inbox/silent-chat.js';
import { SERVICE_WINDOW_MS } from '../inbox/inbox.types.js';
import { rangoDelPeriodo } from './period.js';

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

  async resumen(now = new Date()) {
    const scope = TenantContext.current();
    const { accountId } = scope;
    const asesor = scope.role === 'ADVISOR';
    const { timezone } = await this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { timezone: true } });
    const [porResponder, compradores, cifras, horas] = await Promise.all([
      this.archivados().then((ids) => this.porResponder(now, ids)),
      this.compradores(now),
      this.cifras(timezone, now),
      // El asesor no ve el mapa de horas ni el equipo: no se calculan.
      asesor ? [] : this.horas(timezone, now),
    ]);
    const { ocultos, ...pendientes } = porResponder;
    return { porResponder: pendientes, compradores, cifras: { ...cifras, esperando: pendientes.waiting }, horas, equipo: asesor ? null : await this.equipo(ocultos) };
  }

  private mios(): Prisma.ConversationWhereInput {
    const scope = TenantContext.current();
    return scope.role === 'ADVISOR' ? { assigneeId: scope.userId } : {};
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

  private async cifras(timezone: string, now: Date) {
    const { accountId } = TenantContext.current();
    const scope = TenantContext.current();
    const personMine = scope.role === 'ADVISOR' ? { ownerId: scope.userId } : {};
    const { from, to, prevFrom, prevTo } = rangoDelPeriodo('7d', timezone, now);

    const escribieron = async (gte: Date, lt: Date) => {
      const [fila] = await this.prisma.$queryRaw<{ n: number }[]>`
        SELECT COUNT(DISTINCT c."personId")::int AS n FROM "Message" m
        JOIN "Conversation" c ON c."id" = m."conversationId" AND c."accountId" = m."accountId"
        WHERE m."accountId" = ${accountId} AND m."direction" = 'INBOUND' AND NOT m."imported"
          AND c."lastMessageAt" >= ${gte} AND m."createdAt" >= ${gte} AND m."createdAt" < ${lt} ${this.miosSql()}`;
      return fila?.n ?? 0;
    };

    // Por cada turno del cliente (un mensaje suyo que no sigue a otro suyo), cuánto tardó la primera respuesta.
    // Las notas, las difusiones, lo importado y lo que falló no son respuesta.
    const respuesta = async (gte: Date, lt: Date) => {
      const [fila] = await this.prisma.$queryRaw<{ minutos: number | null }[]>`
        WITH m AS (
          SELECT m."conversationId", m."direction", m."createdAt",
            LAG(m."direction") OVER (PARTITION BY m."conversationId" ORDER BY m."createdAt", m."id") AS antes
          FROM "Message" m
          JOIN "Conversation" c ON c."id" = m."conversationId" AND c."accountId" = m."accountId"
          WHERE m."accountId" = ${accountId} AND c."lastMessageAt" >= ${gte} AND m."createdAt" >= ${new Date(gte.getTime() - DIA)} ${this.miosSql()}
            AND m."type" <> 'NOTE' AND m."status" <> 'FAILED' AND NOT m."imported" AND (m."clientId" IS NULL OR m."clientId" NOT LIKE 'bc:%')
        )
        SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (r."createdAt" - m."createdAt")) / 60)::float AS minutos
        FROM m
        CROSS JOIN LATERAL (
          SELECT o."createdAt" FROM "Message" o
          WHERE o."accountId" = ${accountId} AND o."conversationId" = m."conversationId" AND o."direction" = 'OUTBOUND'
            AND o."createdAt" > m."createdAt" AND o."type" <> 'NOTE' AND o."status" <> 'FAILED' AND (o."clientId" IS NULL OR o."clientId" NOT LIKE 'bc:%')
          ORDER BY o."createdAt" LIMIT 1
        ) r
        WHERE m."direction" = 'INBOUND' AND m.antes IS DISTINCT FROM 'INBOUND' AND m."createdAt" >= ${gte} AND m."createdAt" < ${lt}`;
      return fila?.minutos == null ? null : Math.round(fila.minutos);
    };

    const nuevos = (gte: Date, lt: Date) => this.prisma.person.count({ where: { accountId, createdAt: { gte, lt }, mergedIntoId: null, ...personMine } });

    const [e, ePrev, r, rPrev, n, nPrev] = await Promise.all([
      escribieron(from, to),
      escribieron(prevFrom, prevTo),
      respuesta(from, to),
      respuesta(prevFrom, prevTo),
      nuevos(from, to),
      nuevos(prevFrom, prevTo),
    ]);
    return {
      escribieron: { value: e, change: cambio(e, ePrev) },
      respuesta: { minutes: r, previous: rPrev },
      contactosNuevos: { value: n, change: cambio(n, nPrev) },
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

  /** Chats esperando por persona del equipo, con el dueño y el administrador. */
  private async equipo(ocultos: string[]) {
    const { accountId } = TenantContext.current();
    const [miembros, grupos] = await Promise.all([
      this.prisma.membership.findMany({
        where: { accountId, isActive: true, role: { not: 'VIEWER' } },
        orderBy: { createdAt: 'asc' },
        select: { userId: true, user: { select: { name: true } } },
      }),
      this.prisma.conversation.groupBy({ by: ['assigneeId'], where: this.esperandoWhere(ocultos), _count: { _all: true } }),
    ]);
    const de = (id: string) => grupos.find((g) => g.assigneeId === id)?._count._all ?? 0;
    const personas = miembros.map((m) => ({ userId: m.userId, name: m.user.name, waiting: de(m.userId) }));
    // Lo que nadie del equipo tiene (sin asignar, o asignado a quien ya no está) queda sin atender: se cuenta junto.
    const total = grupos.reduce((s, g) => s + g._count._all, 0);
    return { personas, sinAsignar: total - personas.reduce((s, p) => s + p.waiting, 0) };
  }
}
