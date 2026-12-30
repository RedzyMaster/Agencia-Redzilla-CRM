import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { Prisma } from '../../generated/prisma/client.js';
import { env } from '../../config/env.js';
import { SERVICE_WINDOW_MS } from '../inbox/inbox.types.js';
import { rangoDeDias, type RangoDeDias } from './period.js';
import { INDICATIVOS, SIN_PAIS, enHorario, franja, indicativosDe, minutosConectado, paisDelTelefono, percentil, porcentaje, quienContesto, reparto, type Quien } from './informes.calculos.js';

const DIA = 86_400_000;

export interface FiltrosDeInforme {
  desde?: string;
  hasta?: string;
  asesor?: string[];
  canal?: string[];
  etiqueta?: string[];
  origen?: ('ANUNCIO' | 'DIRECTO')[];
  pais?: string[];
  cliente?: 'NUEVO' | 'ANTIGUO';
  estado?: ('BOT' | 'OPEN' | 'RESOLVED')[];
}

interface Turno {
  conversationId: string;
  cubo: string;
  dia: number;
  hora: number;
  minutos: number | null;
  /** La persona del equipo que contestó ese turno, aunque antes hubiera contestado la IA. */
  personaId: string | null;
  minutosPersona: number | null;
}

interface Mensajes {
  conversationId: string;
  personId: string;
  cubo: string;
  creado: string;
  antiguo: boolean;
  dia: number;
  hora: number;
  direction: 'INBOUND' | 'OUTBOUND';
  senderType: string;
  senderUserId: string | null;
  status: string;
  difusion: boolean;
  primero: Date;
  ultimo: Date;
  n: number;
}

/** Informes del plan Básico: las mismas cifras con los mismos filtros en todas las pestañas. Solo lectura. */
@Injectable()
export class InformesService {
  constructor(private readonly prisma: PrismaService) {}

  async opciones() {
    const { accountId, role, userId } = TenantContext.current();
    // El asesor solo conoce los países de sus propios clientes.
    const soloSuyos = role === 'ADVISOR' ? Prisma.sql`AND "personId" IN (SELECT "personId" FROM "Conversation" WHERE "accountId" = ${accountId} AND "assigneeId" = ${userId})` : Prisma.empty;
    const [miembros, canales, etiquetas, telefonos] = await Promise.all([
      this.prisma.membership.findMany({
        where: { accountId, isActive: true, role: { not: 'VIEWER' }, ...(role === 'ADVISOR' ? { userId } : {}) },
        orderBy: { createdAt: 'asc' },
        select: { userId: true, user: { select: { name: true } } },
      }),
      this.prisma.channelConnection.findMany({ where: { accountId }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true } }),
      this.prisma.tag.findMany({ where: { accountId }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      this.prisma.$queryRaw<{ inicio: string }[]>`
        SELECT DISTINCT LEFT(regexp_replace("value", '[^0-9]', '', 'g'), 4) || '0000000' AS inicio
        FROM "PersonIdentifier" WHERE "accountId" = ${accountId} AND "type" = 'PHONE' AND "retiredAt" IS NULL ${soloSuyos}`,
    ]);
    return {
      asesores: miembros.map((m) => ({ id: m.userId, nombre: m.user.name })),
      canales: canales.map((c) => ({ id: c.id, nombre: c.name })),
      etiquetas: etiquetas.map((t) => ({ id: t.id, nombre: t.name })),
      paises: [...new Set(telefonos.map((t) => paisDelTelefono(t.inicio)).filter((p) => p !== SIN_PAIS))].sort(),
    };
  }

  async informe(filtros: FiltrosDeInforme, now = new Date()) {
    const scope = TenantContext.current();
    const { accountId } = scope;
    const asesor = scope.role === 'ADVISOR';
    const cuenta = await this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { timezone: true, plan: true } });
    const tz = cuenta.timezone;
    // Sin fechas: los últimos 30 días, contando hoy.
    const desde = filtros.desde ?? new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(now.getTime() - 29 * DIA));
    const rango = rangoDeDias(tz, { desde, hasta: filtros.hasta }, now);
    if ('outOfRange' in rango) throw new BadRequestException('Elige como máximo un año.');
    // El asesor ve solo lo asignado a él, pida lo que pida.
    const f: FiltrosDeInforme = asesor ? { ...filtros, asesor: [scope.userId!] } : filtros;
    const donde = this.donde(f, rango.from);
    // «Nuevo» y «Antiguo» se miden desde el inicio de cada periodo, no desde el actual.
    const dondeAntes = this.donde(f, rango.prevFrom);

    const [turnos, turnosAntes, mensajes, mensajesAntes, miembros] = await Promise.all([
      this.turnos(donde, rango.from, rango.to, tz, rango.unidad),
      this.turnos(dondeAntes, rango.prevFrom, rango.prevTo, tz, rango.unidad),
      this.mensajes(donde, rango.from, rango.to, tz, rango.unidad),
      this.mensajes(dondeAntes, rango.prevFrom, rango.prevTo, tz, rango.unidad),
      this.prisma.membership.findMany({
        where: { accountId, isActive: true, role: { not: 'VIEWER' }, ...(f.asesor?.length ? { userId: { in: f.asesor } } : {}) },
        orderBy: { createdAt: 'asc' },
        select: { userId: true, presence: true, user: { select: { name: true, avatarUrl: true } } },
      }),
    ]);

    const actual = this.resumir(turnos, mensajes);
    const antes = this.resumir(turnosAntes, mensajesAntes);
    const [equipo, clientes, seguimiento, sinVentana, fallidos, difusiones, ia] = await Promise.all([
      this.equipo(donde, rango, tz, miembros, turnos, mensajes, now),
      this.clientes(donde, rango, mensajes),
      this.seguimiento(donde, rango, now),
      this.sinVentana(donde, now),
      this.fallidos(donde, rango),
      asesor ? [] : this.difusiones(rango, f.canal),
      asesor ? null : this.ia(rango, cuenta.plan),
    ]);

    const serie = <T>(calcular: (cubo: string) => T) => rango.cubos.map((cubo) => ({ cubo, valor: calcular(cubo) }));
    const enCubo = (cubo: string) => this.resumir(turnos.filter((t) => t.cubo === cubo), mensajes.filter((m) => m.cubo === cubo));
    const porCubo = new Map(rango.cubos.map((c) => [c, enCubo(c)]));
    const cifra = (clave: 'conversaciones' | 'nuevos' | 'minutos' | 'en5') => ({ valor: actual[clave], antes: antes[clave], serie: serie((c) => porCubo.get(c)![clave]) });

    const meta = [1, 5, 15, 60];
    const minutos = turnos.map((t) => t.minutos);
    const respondidos = minutos.filter((m): m is number => m != null);
    const calor = Array.from({ length: 7 }, () => [0, 0, 0, 0]);
    for (const m of mensajes) if (m.direction === 'INBOUND') calor[m.dia - 1][franja(m.hora)] += m.n;
    const horario = [true, false].map((dentro) => {
      const suyos = turnos.filter((t) => enHorario(t.dia, t.hora) === dentro);
      const con = suyos.map((t) => t.minutos).filter((m): m is number => m != null);
      return { dentro, mensajes: suyos.length, minutos: redondo(percentil(con, 0.5)), en5: porcentaje(con.filter((m) => m <= 5).length, suyos.length), sinRespuesta: suyos.length - con.length };
    });

    const salientes = (lista: Mensajes[], estados: string[]) => suma(lista.filter((m) => m.direction === 'OUTBOUND' && estados.includes(m.status)));
    const embudo = (lista: Mensajes[]) => ({
      recibidos: suma(lista.filter((m) => m.direction === 'INBOUND')),
      enviados: salientes(lista, ['SENT', 'DELIVERED', 'READ']),
      entregados: salientes(lista, ['DELIVERED', 'READ']),
      leidos: salientes(lista, ['READ']),
    });
    // «Contestó» es escribir después de lo primero que se le envió, no haber escrito antes.
    const enviadoA = new Map<string, Date>();
    for (const m of mensajes) {
      if (m.direction !== 'OUTBOUND' || m.status === 'FAILED') continue;
      const antesEnviado = enviadoA.get(m.conversationId);
      if (!antesEnviado || m.primero < antesEnviado) enviadoA.set(m.conversationId, m.primero);
    }
    const contestaron = new Set(mensajes.filter((m) => m.direction === 'INBOUND' && enviadoA.has(m.conversationId) && m.ultimo > enviadoA.get(m.conversationId)!).map((m) => m.conversationId));

    return {
      periodo: { desde: rango.desde, hasta: rango.hasta, unidad: rango.unidad },
      actualizado: now,
      general: {
        conversaciones: cifra('conversaciones'),
        nuevos: cifra('nuevos'),
        minutos: cifra('minutos'),
        en5: cifra('en5'),
        sinVentana,
        porDia: rango.cubos.map((cubo) => {
          const suyos = mensajes.filter((m) => m.cubo === cubo && m.direction === 'INBOUND');
          const todos = new Set(suyos.map((m) => m.conversationId));
          const nuevos = new Set(suyos.filter((m) => m.creado === cubo).map((m) => m.conversationId));
          return { cubo, nuevos: nuevos.size, antiguos: todos.size - nuevos.size };
        }),
        quien: actual.quien,
      },
      respuestas: {
        metas: meta.map((m) => ({ minutos: m, cumplidas: porcentaje(respondidos.filter((v) => v <= m).length, turnos.length) })),
        mediana: actual.minutos,
        medianaAntes: antes.minutos,
        lento: redondo(percentil(respondidos, 0.9)),
        sinRespuesta: turnos.length - respondidos.length,
        total: turnos.length,
        reparto: reparto(minutos),
        calor,
        horario,
        porDia: serie((c) => porCubo.get(c)!.minutos),
        porDiaAntes: antes.minutos,
      },
      clientes,
      mensajes: {
        ...embudo(mensajes),
        antes: embudo(mensajesAntes),
        chatsEscritos: enviadoA.size,
        chatsQueContestaron: contestaron.size,
        fallidos,
        porDia: rango.cubos.map((cubo) => ({ cubo, ...embudo(mensajes.filter((m) => m.cubo === cubo)) })),
        difusiones,
      },
      equipo,
      ia: ia && { ...ia, quien: actual.quien, pasadasPorDia: serie((c) => porCubo.get(c)!.quien.paso) },
      seguimiento,
    };
  }

  // ───────────── Filtros ─────────────

  /** El mismo filtro para todas las consultas, sobre `c` (Conversation) y `p` (Person). */
  private donde(f: FiltrosDeInforme, desde: Date): Prisma.Sql {
    const { accountId } = TenantContext.current();
    const partes: Prisma.Sql[] = [Prisma.sql`c."accountId" = ${accountId} AND p."blockedAt" IS NULL AND p."mergedIntoId" IS NULL`];
    if (f.asesor?.length) {
      // «sin» son los chats que nadie tiene (los que atiende la IA sola).
      const ids = f.asesor.filter((id) => id !== 'sin');
      const o = [...(ids.length ? [Prisma.sql`c."assigneeId" IN (${Prisma.join(ids)})`] : []), ...(ids.length < f.asesor.length ? [Prisma.sql`c."assigneeId" IS NULL`] : [])];
      partes.push(Prisma.sql`(${Prisma.join(o, ' OR ')})`);
    }
    if (f.canal?.length) partes.push(Prisma.sql`c."channelId" IN (${Prisma.join(f.canal)})`);
    if (f.estado?.length) partes.push(Prisma.sql`c."status"::text IN (${Prisma.join(f.estado)})`);
    if (f.etiqueta?.length) {
      partes.push(Prisma.sql`EXISTS (SELECT 1 FROM "PersonTag" pt WHERE pt."personId" = p."id" AND pt."accountId" = ${accountId} AND pt."tagId" IN (${Prisma.join(f.etiqueta)}))`);
    }
    if (f.origen?.length === 1) partes.push(f.origen[0] === 'ANUNCIO' ? Prisma.sql`c."referral" IS NOT NULL` : Prisma.sql`c."referral" IS NULL`);
    if (f.cliente) partes.push(f.cliente === 'NUEVO' ? Prisma.sql`p."createdAt" >= ${desde}` : Prisma.sql`p."createdAt" < ${desde}`);
    if (f.pais?.length) {
      const o = f.pais.map((pais) => this.delPais(pais));
      partes.push(Prisma.sql`(${Prisma.join(o, ' OR ')})`);
    }
    return Prisma.join(partes, ' AND ');
  }

  private delPais(pais: string): Prisma.Sql {
    const { accountId } = TenantContext.current();
    const telefono = (patron: string) => Prisma.sql`EXISTS (SELECT 1 FROM "PersonIdentifier" i WHERE i."personId" = p."id" AND i."accountId" = ${accountId}
      AND i."type" = 'PHONE' AND i."retiredAt" IS NULL AND regexp_replace(i."value", '[^0-9]', '', 'g') ~ ${patron})`;
    if (pais === SIN_PAIS) return Prisma.sql`NOT ${telefono(`^(${INDICATIVOS.join('|')})`)}`;
    const suyos = indicativosDe(pais);
    if (!suyos.length) return Prisma.sql`FALSE`;
    const base = telefono(`^(${suyos.join('|')})`);
    // Los indicativos más largos que empiezan igual son de otro país (1809 es República Dominicana, no Estados Unidos).
    const ajenos = INDICATIVOS.filter((i) => !suyos.includes(i) && suyos.some((s) => i.startsWith(s)));
    return ajenos.length ? Prisma.sql`(${base} AND NOT ${telefono(`^(${ajenos.join('|')})`)})` : base;
  }

  // ───────────── Consultas ─────────────

  private local(columna: Prisma.Sql, tz: string) {
    // La columna guarda UTC sin zona: primero se dice que es UTC y luego se pasa a la zona de la cuenta.
    return Prisma.sql`((${columna} AT TIME ZONE 'UTC') AT TIME ZONE ${tz})`;
  }

  private cubo(columna: Prisma.Sql, tz: string, unidad: string) {
    return Prisma.sql`to_char(date_trunc(${unidad}, ${this.local(columna, tz)}), 'YYYY-MM-DD')`;
  }

  /** Cada turno del cliente (un mensaje suyo que no sigue a otro suyo) con la primera respuesta que tuvo. */
  private turnos(donde: Prisma.Sql, gte: Date, lt: Date, tz: string, unidad: string) {
    const { accountId } = TenantContext.current();
    return this.prisma.$queryRaw<Turno[]>`
      WITH m AS (
        SELECT m."conversationId", m."direction", m."createdAt",
          LAG(m."direction") OVER (PARTITION BY m."conversationId" ORDER BY m."createdAt", m."id") AS antes
        FROM "Message" m
        JOIN "Conversation" c ON c."id" = m."conversationId" AND c."accountId" = m."accountId"
        JOIN "Person" p ON p."id" = c."personId" AND p."accountId" = m."accountId"
        WHERE m."accountId" = ${accountId} AND ${donde} AND c."lastMessageAt" >= ${gte} AND m."createdAt" >= ${new Date(gte.getTime() - DIA)}
          AND m."type" <> 'NOTE' AND m."status" <> 'FAILED' AND NOT m."imported" AND (m."clientId" IS NULL OR m."clientId" NOT LIKE 'bc:%')
      )
      SELECT m."conversationId", ${this.cubo(Prisma.sql`m."createdAt"`, tz, unidad)} AS cubo,
        EXTRACT(ISODOW FROM ${this.local(Prisma.sql`m."createdAt"`, tz)})::int AS dia,
        EXTRACT(HOUR FROM ${this.local(Prisma.sql`m."createdAt"`, tz)})::int AS hora,
        (EXTRACT(EPOCH FROM (r."createdAt" - m."createdAt")) / 60)::float AS minutos, u."senderUserId" AS "personaId", (EXTRACT(EPOCH FROM (u."createdAt" - m."createdAt")) / 60)::float AS "minutosPersona"
      FROM m
      LEFT JOIN LATERAL (
        SELECT o."createdAt" FROM "Message" o
        WHERE o."accountId" = ${accountId} AND o."conversationId" = m."conversationId" AND o."direction" = 'OUTBOUND'
          AND o."createdAt" > m."createdAt" AND o."type" <> 'NOTE' AND o."status" <> 'FAILED' AND (o."clientId" IS NULL OR o."clientId" NOT LIKE 'bc:%')
        ORDER BY o."createdAt" LIMIT 1
      ) r ON true
      LEFT JOIN LATERAL (
        SELECT o."createdAt", o."senderUserId" FROM "Message" o
        WHERE o."accountId" = ${accountId} AND o."conversationId" = m."conversationId" AND o."direction" = 'OUTBOUND' AND o."senderType" = 'USER' AND o."senderUserId" IS NOT NULL
          AND o."createdAt" > m."createdAt" AND o."type" <> 'NOTE' AND o."status" <> 'FAILED' AND (o."clientId" IS NULL OR o."clientId" NOT LIKE 'bc:%')
          -- Un seguimiento días después de que respondió la IA no es una respuesta lenta: pasadas 24 h solo cuenta si fue la primera.
          AND (o."createdAt" <= m."createdAt" + interval '24 hours' OR o."createdAt" = r."createdAt")
          AND NOT EXISTS (SELECT 1 FROM "Message" i WHERE i."accountId" = ${accountId} AND i."conversationId" = m."conversationId" AND i."direction" = 'INBOUND'
            AND i."type" <> 'NOTE' AND i."createdAt" > r."createdAt" AND i."createdAt" < o."createdAt")
        ORDER BY o."createdAt" LIMIT 1
      ) u ON true
      WHERE m."direction" = 'INBOUND' AND m.antes IS DISTINCT FROM 'INBOUND' AND m."createdAt" >= ${gte} AND m."createdAt" < ${lt}`;
  }

  private mensajes(donde: Prisma.Sql, gte: Date, lt: Date, tz: string, unidad: string) {
    const { accountId } = TenantContext.current();
    return this.prisma.$queryRaw<Mensajes[]>`
      SELECT m."conversationId", p."id" AS "personId", ${this.cubo(Prisma.sql`m."createdAt"`, tz, unidad)} AS cubo,
        ${this.cubo(Prisma.sql`p."createdAt"`, tz, unidad)} AS creado, p."createdAt" < ${gte} AS antiguo,
        EXTRACT(ISODOW FROM ${this.local(Prisma.sql`m."createdAt"`, tz)})::int AS dia,
        EXTRACT(HOUR FROM ${this.local(Prisma.sql`m."createdAt"`, tz)})::int AS hora,
        m."direction"::text AS direction, m."senderType"::text AS "senderType", m."senderUserId", m."status"::text AS status,
        COALESCE(m."clientId" LIKE 'bc:%', false) AS difusion, MIN(m."createdAt") AS primero, MAX(m."createdAt") AS ultimo, COUNT(*)::int AS n
      FROM "Message" m
      JOIN "Conversation" c ON c."id" = m."conversationId" AND c."accountId" = m."accountId"
      JOIN "Person" p ON p."id" = c."personId" AND p."accountId" = m."accountId"
      WHERE m."accountId" = ${accountId} AND ${donde} AND c."lastMessageAt" >= ${gte} AND m."createdAt" >= ${gte} AND m."createdAt" < ${lt}
        AND m."type" <> 'NOTE' AND NOT m."imported"
      GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12`;
  }

  private resumir(turnos: Turno[], mensajes: Mensajes[]) {
    const entrantes = mensajes.filter((m) => m.direction === 'INBOUND');
    const chats = new Set(entrantes.map((m) => m.conversationId));
    const nuevos = new Set(entrantes.filter((m) => !m.antiguo).map((m) => m.personId));
    const con = turnos.map((t) => t.minutos).filter((m): m is number => m != null);
    const quien: Record<Quien, number> = { ia: 0, paso: 0, equipo: 0, sin: 0 };
    // Un solo recorrido: buscar los mensajes de cada chat uno por uno frenaba el servidor en cuentas grandes.
    const respuestas = new Map<string, Mensajes[]>();
    for (const m of mensajes) {
      if (m.direction !== 'OUTBOUND' || m.difusion || m.status === 'FAILED') continue;
      const lista = respuestas.get(m.conversationId);
      if (lista) lista.push(m);
      else respuestas.set(m.conversationId, [m]);
    }
    for (const id of chats) {
      const suyos = respuestas.get(id) ?? [];
      quien[quienContesto(suyos.some((m) => m.senderType === 'AI'), suyos.some((m) => m.senderType === 'USER'))]++;
    }
    return { conversaciones: chats.size, nuevos: nuevos.size, minutos: redondo(percentil(con, 0.5)), en5: porcentaje(con.filter((m) => m <= 5).length, turnos.length), quien };
  }

  private async equipo(
    donde: Prisma.Sql,
    r: RangoDeDias,
    tz: string,
    miembros: { userId: string; presence: string; user: { name: string; avatarUrl: string | null } }[],
    turnos: Turno[],
    mensajes: Mensajes[],
    now: Date,
  ) {
    const { accountId } = TenantContext.current();
    const desde = Prisma.sql`FROM "Conversation" c JOIN "Person" p ON p."id" = c."personId" AND p."accountId" = c."accountId" WHERE ${donde}`;
    const [ahora, cerradas, reasignadas, cambios, primero] = await Promise.all([
      this.prisma.$queryRaw<{ userId: string | null; asignadas: number; esperando: number }[]>`
        SELECT c."assigneeId" AS "userId", COUNT(*)::int AS asignadas, COUNT(*) FILTER (WHERE c."awaitingSince" IS NOT NULL)::int AS esperando
        ${desde} AND c."status" <> 'RESOLVED' GROUP BY 1`,
      this.prisma.$queryRaw<{ userId: string | null; n: number }[]>`
        SELECT c."assigneeId" AS "userId", COUNT(*)::int AS n ${desde} AND c."status" = 'RESOLVED' AND c."lastMessageAt" >= ${r.from} AND c."lastMessageAt" < ${r.to} GROUP BY 1`,
      this.prisma.$queryRaw<{ userId: string | null; n: number }[]>`
        SELECT a."fromUserId" AS "userId", COUNT(*)::int AS n FROM "AssignmentLog" a
        JOIN "Conversation" c ON c."id" = a."conversationId" AND c."accountId" = a."accountId"
        JOIN "Person" p ON p."id" = c."personId" AND p."accountId" = c."accountId"
        WHERE ${donde} AND a."accountId" = ${accountId} AND a."reason" = 'SLA_BREACH' AND a."createdAt" >= ${r.from} AND a."createdAt" < ${r.to} GROUP BY 1`,
      this.prisma.presenceLog.findMany({ where: { accountId, createdAt: { gte: r.from, lt: r.to } }, orderBy: { createdAt: 'asc' }, select: { userId: true, presence: true, createdAt: true } }),
      this.prisma.presenceLog.findFirst({ where: { accountId }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    ]);
    const conectado = minutosConectado(cambios, r.to < now ? r.to : now);
    const deUsuario = turnos.filter((t) => t.personaId);
    const totalContestadas = new Set(deUsuario.map((t) => t.conversationId)).size;
    const personas = miembros.map((m) => {
      const suyos = deUsuario.filter((t) => t.personaId === m.userId);
      const chats = new Set(suyos.map((t) => t.conversationId)).size;
      const min = suyos.map((t) => t.minutosPersona).filter((v): v is number => v != null);
      const enviados = mensajes.filter((x) => x.senderUserId === m.userId && x.direction === 'OUTBOUND' && !x.difusion && x.status !== 'FAILED');
      const horas = [0, 0, 0, 0];
      for (const x of enviados) horas[franja(x.hora)] += x.n;
      return {
        userId: m.userId,
        nombre: m.user.name,
        avatarUrl: m.user.avatarUrl,
        presencia: m.presence,
        contestadas: chats,
        parte: porcentaje(chats, totalContestadas),
        mensajes: suma(enviados),
        minutos: redondo(percentil(min, 0.5)),
        en5: porcentaje(min.filter((v) => v <= 5).length, min.length),
        cerradas: cerradas.find((x) => x.userId === m.userId)?.n ?? 0,
        asignadas: ahora.find((x) => x.userId === m.userId)?.asignadas ?? 0,
        esperando: ahora.find((x) => x.userId === m.userId)?.esperando ?? 0,
        reasignadas: reasignadas.find((x) => x.userId === m.userId)?.n ?? 0,
        conectadoMinutos: primero ? Math.round(conectado.get(m.userId) ?? 0) : null,
        porDia: r.cubos.map((cubo) => ({ cubo, valor: new Set(suyos.filter((t) => t.cubo === cubo).map((t) => t.conversationId)).size })),
        horas,
      };
    });
    const conPersona = new Set(miembros.map((m) => m.userId));
    const sueltas = ahora.filter((x) => !x.userId || !conPersona.has(x.userId));
    return {
      personas: personas.sort((a, b) => b.contestadas - a.contestadas || b.mensajes - a.mensajes),
      sinAsignar: { asignadas: sueltas.reduce((s, x) => s + x.asignadas, 0), esperando: sueltas.reduce((s, x) => s + x.esperando, 0) },
      conectadoDesde: primero ? new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(primero.createdAt) : null,
    };
  }

  private async clientes(donde: Prisma.Sql, r: RangoDeDias, mensajes: Mensajes[]) {
    const { accountId } = TenantContext.current();
    const entrantes = mensajes.filter((m) => m.direction === 'INBOUND');
    const personas = [...new Set(entrantes.map((m) => m.personId))];
    const chats = [...new Set(entrantes.map((m) => m.conversationId))];
    const vacio = { escribieron: 0, nuevos: 0, volvieron: 0, quieren: 0, deAnuncios: 0, fuentes: [] as { nombre: string; n: number }[], etiquetas: [] as { nombre: string; n: number }[], paises: [] as { nombre: string; n: number }[] };
    if (!personas.length) return vacio;
    const [fuentes, etiquetas, quieren, telefonos, deAnuncios] = await Promise.all([
      this.prisma.$queryRaw<{ nombre: string; n: number }[]>`
        SELECT COALESCE(c."referral"->>'headline', CASE WHEN c."referral" IS NULL THEN 'Escribió directo' ELSE 'Anuncio' END) AS nombre,
          COUNT(*)::int AS n
        FROM "Conversation" c WHERE c."accountId" = ${accountId} AND c."id" IN (${Prisma.join(chats)}) GROUP BY 1 ORDER BY 2 DESC, 1`,
      this.prisma.$queryRaw<{ nombre: string; n: number }[]>`
        SELECT t."name" AS nombre, COUNT(DISTINCT pt."personId")::int AS n FROM "PersonTag" pt
        JOIN "Tag" t ON t."id" = pt."tagId" AND t."accountId" = pt."accountId"
        WHERE pt."accountId" = ${accountId} AND pt."personId" IN (${Prisma.join(personas)}) AND pt."createdAt" >= ${r.from} AND pt."createdAt" < ${r.to}
        GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 6`,
      this.prisma.personTag.findMany({
        where: { accountId, personId: { in: personas }, createdAt: { gte: r.from, lt: r.to }, tag: { systemKey: { in: ['QUIERE_COMPRAR', 'PIDE_PRECIO'] } } },
        distinct: ['personId'],
        select: { personId: true },
      }),
      this.prisma.personIdentifier.findMany({ where: { accountId, personId: { in: personas }, type: 'PHONE', retiredAt: null }, select: { personId: true, value: true } }),
      // Personas, no chats: una con dos chats de anuncio cuenta una vez.
      this.prisma.conversation.findMany({ where: { accountId, id: { in: chats }, referral: { not: Prisma.DbNull } }, distinct: ['personId'], select: { personId: true } }),
    ]);
    const telefono = new Map(telefonos.map((t) => [t.personId, t.value]));
    const porPais = new Map<string, number>();
    for (const id of personas) {
      const pais = paisDelTelefono(telefono.get(id));
      porPais.set(pais, (porPais.get(pais) ?? 0) + 1);
    }
    const nuevos = new Set(entrantes.filter((m) => !m.antiguo).map((m) => m.personId)).size;
    return {
      escribieron: personas.length,
      nuevos,
      volvieron: personas.length - nuevos,
      quieren: quieren.length,
      deAnuncios: deAnuncios.length,
      fuentes: fuentes.slice(0, 6).map(({ nombre, n }) => ({ nombre, n })),
      etiquetas,
      paises: [...porPais].map(([nombre, n]) => ({ nombre, n })).sort((a, b) => b.n - a.n).slice(0, 6),
    };
  }

  private async seguimiento(donde: Prisma.Sql, r: RangoDeDias, now: Date) {
    const { accountId } = TenantContext.current();
    const filas = await this.prisma.$queryRaw<
      { conversationId: string; nombre: string | null; ultimo: Date; mood: string; problem: string | null; followUp: string | null; suggestion: string | null; promise: string | null; promiseDueAt: Date | null; promiseDone: boolean; updatedAt: Date }[]
    >`
      SELECT c."id" AS "conversationId", p."name" AS nombre, c."lastMessageAt" AS ultimo, x."mood", x."problem", x."followUp", x."suggestion",
        x."promise", x."promiseDueAt", x."promiseDone", x."updatedAt"
      FROM "ConversationInsight" x
      JOIN "Conversation" c ON c."id" = x."conversationId" AND c."accountId" = x."accountId"
      JOIN "Person" p ON p."id" = c."personId" AND p."accountId" = x."accountId"
      WHERE x."accountId" = ${accountId} AND ${donde} AND x."readUntil" >= ${r.from} AND x."readUntil" < ${r.to}
      ORDER BY c."lastMessageAt" DESC`;
    const problemas = new Map<string, number>();
    for (const x of filas) if (x.problem) problemas.set(x.problem, (problemas.get(x.problem) ?? 0) + 1);
    const promesas = filas.filter((x) => x.promise);
    const vencida = (x: (typeof filas)[number]) => !x.promiseDone && !!x.promiseDueAt && x.promiseDueAt < now;
    const porEscribir = filas.filter((x) => x.followUp);
    return {
      analizados: filas.length,
      analizadoAl: filas.reduce<Date | null>((max, x) => (!max || x.updatedAt > max ? x.updatedAt : max), null),
      porEscribir: porEscribir.length,
      lista: porEscribir.slice(0, 20).map((x) => ({ conversationId: x.conversationId, nombre: x.nombre, que: x.followUp!, sugerencia: x.suggestion, ultimo: x.ultimo })),
      problemas: [...problemas].map(([clave, n]) => ({ clave, n })).sort((a, b) => b.n - a.n),
      animo: { contentos: filas.filter((x) => x.mood === 'CONTENTO').length, neutros: filas.filter((x) => x.mood === 'NEUTRO').length, molestos: filas.filter((x) => x.mood === 'MOLESTO').length },
      promesas: {
        vencidas: promesas.filter(vencida).length,
        pendientes: promesas.filter((x) => !x.promiseDone && !vencida(x)).length,
        cumplidas: promesas.filter((x) => x.promiseDone).length,
        lista: promesas.filter((x) => !x.promiseDone).slice(0, 8).map((x) => ({ conversationId: x.conversationId, nombre: x.nombre, promesa: x.promise!, vence: x.promiseDueAt, vencida: vencida(x) })),
      },
    };
  }

  /** Esperan respuesta y ya pasaron las 24 h: hoy solo se les puede escribir con plantilla. */
  private async sinVentana(donde: Prisma.Sql, now: Date) {
    const [fila] = await this.prisma.$queryRaw<{ n: number }[]>`
      SELECT COUNT(*)::int AS n FROM "Conversation" c JOIN "Person" p ON p."id" = c."personId" AND p."accountId" = c."accountId"
      WHERE ${donde} AND c."awaitingSince" IS NOT NULL AND c."status" <> 'RESOLVED' AND c."lastInboundAt" <= ${new Date(now.getTime() - SERVICE_WINDOW_MS)}`;
    return fila.n;
  }

  private async fallidos(donde: Prisma.Sql, r: RangoDeDias) {
    const { accountId } = TenantContext.current();
    return this.prisma.$queryRaw<{ motivo: string; n: number }[]>`
      SELECT LEFT(COALESCE(m."error", 'Sin detalle'), 90) AS motivo, COUNT(*)::int AS n
      FROM "Message" m
      JOIN "Conversation" c ON c."id" = m."conversationId" AND c."accountId" = m."accountId"
      JOIN "Person" p ON p."id" = c."personId" AND p."accountId" = m."accountId"
      WHERE m."accountId" = ${accountId} AND ${donde} AND m."direction" = 'OUTBOUND' AND m."status" = 'FAILED' AND m."createdAt" >= ${r.from} AND m."createdAt" < ${r.to}
      GROUP BY 1 ORDER BY 2 DESC LIMIT 5`;
  }

  private async difusiones(r: RangoDeDias, canal?: string[]) {
    const { accountId } = TenantContext.current();
    const filas = await this.prisma.broadcast.findMany({
      where: { accountId, startedAt: { gte: r.from, lt: r.to }, ...(canal?.length ? { channelId: { in: canal } } : {}) },
      orderBy: { startedAt: 'desc' },
      take: 10,
      select: { id: true, name: true, startedAt: true, sentCount: true, deliveredCount: true, readCount: true, repliedCount: true, failedCount: true },
    });
    return filas;
  }

  /** Lo de toda la cuenta: no se filtra porque la IA y Redzy no son de nadie. */
  private async ia(r: RangoDeDias, plan: string) {
    const { accountId } = TenantContext.current();
    const [tareas, llamadas, tope, propias] = await Promise.all([
      this.prisma.redzyAction.count({ where: { accountId, status: 'DONE', createdAt: { gte: r.from, lt: r.to } } }),
      this.prisma.aiUsage.count({ where: { accountId, usesPlatformKey: true, countsForCap: true, success: true, createdAt: { gte: r.from, lt: r.to } } }),
      this.prisma.planAiCap.findUnique({ where: { plan } }),
      this.prisma.aiProviderStep.count({ where: { accountId, role: 'ATENCION', enabled: true, apiKey: { not: null } } }),
    ]);
    const dias = Math.max(1, Math.ceil((r.to.getTime() - r.from.getTime()) / DIA));
    const permitidas = (tope?.dailyCap ?? env().AI_PLATFORM_DAILY_CAP) * dias;
    return { tareasRedzy: tareas, usoPorcentaje: propias ? null : permitidas ? Math.min(100, Math.round((llamadas / permitidas) * 100)) : 100 };
  }
}

const suma = (lista: { n: number }[]) => lista.reduce((s, x) => s + x.n, 0);
const redondo = (v: number | null) => (v == null ? null : Math.round(v));
