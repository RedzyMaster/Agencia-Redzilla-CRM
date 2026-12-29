import { describe, expect, it, vi } from 'vitest';
import { AnalyticsService } from './analytics.service.js';
import { AnalyticsModule } from './analytics.module.js';
import { TenantContext, type TenantScope } from '../../common/context/tenant-context.js';

/**
 * G1 · Informes básicos. Se prueba con un doble de Prisma que anota cada consulta: lo que importa aquí es QUÉ se pregunta
 * (cuenta, periodo, asesor), no la base. Las cifras reales contra Postgres las cubre la prueba e2e de analytics.
 */

const CUENTA = 'cuenta-A';
const OTRA = 'cuenta-B';
const ASESOR = 'user-asesor';

const owner: TenantScope = { accountId: CUENTA, userId: 'user-owner', role: 'OWNER' } as TenantScope;
const asesor: TenantScope = { accountId: CUENTA, userId: ASESOR, role: 'ADVISOR' } as TenantScope;

function armar(opts: { dailyCap?: number | null; ownKey?: boolean; llamadas?: number; tareasRedzy?: number } = {}) {
  const conv = { count: vi.fn(async (_a: any) => 3) };
  const opp = {
    aggregate: vi.fn(async (_a: any) => ({ _sum: { value: 0 }, _count: { _all: 0 } })),
    findMany: vi.fn(async (_a: any) => []),
    groupBy: vi.fn(async (_a: any) => [{ stageId: 's1', _count: { _all: 2 }, _sum: { value: 500 } }]),
  };
  const prisma = {
    person: { count: vi.fn(async (_a: any) => 1) },
    redzyAction: { count: vi.fn(async (_a: any) => opts.tareasRedzy ?? 0) },
    conversation: conv,
    opportunity: opp,
    tag: { findMany: vi.fn(async (_a: any) => [{ id: 't1', name: 'Quiere comprar', color: '#16a34a', _count: { persons: 3 } }]) },
    stage: { findMany: vi.fn(async (_a: any) => [{ id: 's1', name: 'Nuevo', kind: 'OPEN', color: null }, { id: 's2', name: 'Ganado', kind: 'WON', color: null }]) },
    account: { findUniqueOrThrow: vi.fn(async (_a: any) => ({ monthlySalesGoal: 1000, currency: 'COP', timezone: 'America/Bogota', plan: 'PRO' })) },
    aiUsage: { count: vi.fn(async (_a: any) => opts.llamadas ?? 0) },
    planAiCap: { findUnique: vi.fn(async (_a: any) => (opts.dailyCap === null ? null : { dailyCap: opts.dailyCap ?? 100 })) },
    aiProviderStep: { findMany: vi.fn(async (_a: any) => (opts.ownKey ? [{ apiKey: 'cifrada' }] : [])) },
    membership: {
      findMany: vi.fn(async (_a: any) => [
        { userId: ASESOR, role: 'ADVISOR', presence: 'ONLINE', attentionScore: 80, user: { name: 'Ana', avatarUrl: null } },
      ]),
    },
    assignmentLog: { count: vi.fn(async (_a: any) => 0) },
    $queryRaw: vi.fn(async (..._a: any[]) => []),
  };
  return { svc: new AnalyticsService(prisma as never), prisma };
}

const como = <T>(scope: TenantScope, fn: () => Promise<T>) => TenantContext.run(scope, fn);

/** Valores que viajan en una consulta SQL, incluidos los de los trozos `Prisma.sql` anidados. */
const valores = (llamada: any[]): unknown[] =>
  llamada.slice(1).flatMap((v) => (v && typeof v === 'object' && Array.isArray(v.values) ? valores([null, ...v.values]) : [v]));

/** Todos los filtros `where` que recibió un doble, aplanados. */
const wheres = (fn: { mock: { calls: any[][] } }) => fn.mock.calls.map((c) => c[0]?.where);

describe('AnalyticsService.overview (G1)', () => {
  it('cuenta los clientes que la IA marcó en el periodo con cada etiqueta del sistema, y solo los propios si es asesor', async () => {
    const { svc, prisma } = armar();
    const o = await como(owner, () => svc.overview('7d'));
    expect(o.signals).toEqual([{ tagId: 't1', name: 'Quiere comprar', color: '#16a34a', people: 3 }]);
    const consulta = prisma.tag.findMany.mock.calls[0][0];
    expect(consulta.where).toEqual({ accountId: CUENTA, systemKey: { not: null } });
    const marcas = consulta.select._count.select.persons.where;
    expect(marcas.createdAt).toMatchObject({ gte: o.period.from, lt: o.period.to });
    expect(marcas.person).toEqual({ mergedIntoId: null });

    const suyo = armar();
    await como(asesor, () => suyo.svc.overview('7d'));
    expect(suyo.prisma.tag.findMany.mock.calls[0][0].select._count.select.persons.where.person).toEqual({ mergedIntoId: null, ownerId: ASESOR });
  });

  it('«resueltas sin humano» pide chats resueltos donde la IA respondió y nunca un asesor, ni abiertos ni pasados a humano', async () => {
    const { svc, prisma } = armar();
    await como(owner, () => svc.overview('7d'));
    const donde = wheres(prisma.conversation.count).find((w) => w.status === 'RESOLVED');
    expect(donde).toMatchObject({
      accountId: CUENTA,
      status: 'RESOLVED',
      assigneeId: null,
      aiState: { not: 'HANDED_OFF' },
      messages: { some: { senderType: 'AI' }, none: { senderType: 'USER' } },
    });
  });

  it('el embudo cuenta solo las oportunidades que entraron en el periodo', async () => {
    const { svc, prisma } = armar();
    const o = await como(owner, () => svc.overview('today'));
    const donde = prisma.opportunity.groupBy.mock.calls[0][0].where;
    expect(donde.accountId).toBe(CUENTA);
    expect(donde.createdAt.gte).toEqual(o.period.from);
    expect(donde.createdAt.lt).toEqual(o.period.to);
    expect(o.funnel).toEqual([
      expect.objectContaining({ stageId: 's1', count: 2, value: 500 }),
      expect.objectContaining({ stageId: 's2', count: 0, value: 0 }),
    ]);
  });

  it('«hoy» no son 24 horas: empieza a la medianoche de la zona de la cuenta', async () => {
    const { svc } = armar();
    const o = await como(owner, () => svc.overview('today'));
    expect(o.period.key).toBe('today');
    expect(o.period.days).toBe(1);
    expect(o.period.to.getTime() - o.period.from.getTime()).toBeLessThan(24 * 3_600_000);
    // medianoche de Bogotá = 05:00 UTC
    expect(o.period.from.getUTCHours()).toBe(5);
    expect(o.period.from.getUTCMinutes()).toBe(0);
  });

  it('los costos salen como porcentaje del plan, sin dólares: 70 llamadas de 700 posibles en 7 días = 10 %', async () => {
    const { svc } = armar({ dailyCap: 100, llamadas: 70 });
    const o = await como(owner, () => svc.overview('7d'));
    expect(o.ai?.usage).toEqual({ callsUsed: 70, callsAllowed: 700, percentOfPlan: 10, ownKeys: false });
    expect(JSON.stringify(o)).not.toMatch(/costUsd|costPerConversation/);
  });

  it('el porcentaje nunca pasa de 100 %', async () => {
    const { svc } = armar({ dailyCap: 10, llamadas: 999 });
    const o = await como(owner, () => svc.overview('today'));
    expect(o.ai?.usage.percentOfPlan).toBe(100);
  });

  it('con llave propia no hay porcentaje: la IA no gasta la incluida', async () => {
    const { svc } = armar({ ownKey: true, llamadas: 5 });
    const o = await como(owner, () => svc.overview('30d'));
    expect(o.ai?.usage.percentOfPlan).toBeNull();
    expect(o.ai?.usage.ownKeys).toBe(true);
  });

  it('otra cuenta no entra: toda consulta lleva la cuenta del que pregunta y ninguna la otra', async () => {
    const { svc, prisma } = armar();
    await como(owner, () => svc.overview('30d'));
    for (const modelo of [prisma.person.count, prisma.conversation.count, prisma.opportunity.aggregate, prisma.opportunity.findMany, prisma.opportunity.groupBy, prisma.stage.findMany, prisma.aiUsage.count, prisma.aiProviderStep.findMany]) {
      for (const w of wheres(modelo as never)) expect(w.accountId).toBe(CUENTA);
    }
    for (const llamada of prisma.$queryRaw.mock.calls) {
      expect(valores(llamada)).toContain(CUENTA);
      expect(valores(llamada)).not.toContain(OTRA);
    }
    expect(prisma.account.findUniqueOrThrow.mock.calls[0][0].where.id).toBe(CUENTA);
  });

  it('el asesor ve solo lo suyo: sus chats, sus oportunidades y sus contactos, y no ve el bloque de IA ni Redzy', async () => {
    const { svc, prisma } = armar();
    const o = await como(asesor, () => svc.overview('30d'));
    for (const w of wheres(prisma.conversation.count)) expect(w.assigneeId).toBe(ASESOR);
    for (const w of [...wheres(prisma.opportunity.aggregate), ...wheres(prisma.opportunity.findMany), ...wheres(prisma.opportunity.groupBy)]) expect(w.ownerId).toBe(ASESOR);
    for (const w of wheres(prisma.person.count)) expect(w.ownerId).toBe(ASESOR);
    // las consultas SQL llevan también el filtro por asesor
    for (const llamada of prisma.$queryRaw.mock.calls) expect(valores(llamada)).toContain(ASESOR);
    expect(o.ai).toBeNull();
    expect(o.redzy).toBeNull();
    expect(prisma.aiUsage.count).not.toHaveBeenCalled();
    expect(o.goal.target).toBeNull();
  });

  it('el dueño no filtra por asesor', async () => {
    const { svc, prisma } = armar();
    await como(owner, () => svc.overview('30d'));
    for (const w of wheres(prisma.opportunity.groupBy)) expect(w).not.toHaveProperty('ownerId');
    for (const w of wheres(prisma.person.count)) expect(w).not.toHaveProperty('ownerId');
  });
});

describe('AnalyticsService.team (G1)', () => {
  it('el asesor solo se ve a sí mismo; el dueño ve a todo el equipo', async () => {
    const a = armar();
    await como(asesor, () => a.svc.team('7d'));
    expect(a.prisma.membership.findMany.mock.calls[0][0].where).toMatchObject({ accountId: CUENTA, userId: ASESOR });

    const b = armar();
    await como(owner, () => b.svc.team('7d'));
    expect(b.prisma.membership.findMany.mock.calls[0][0].where).not.toHaveProperty('userId');
    expect(b.prisma.membership.findMany.mock.calls[0][0].where.accountId).toBe(CUENTA);
  });

  it('respeta el periodo: todas las consultas del equipo acotan por fecha de inicio y fin', async () => {
    const { svc, prisma } = armar();
    await como(owner, () => svc.team('today'));
    const w = wheres(prisma.conversation.count)[0];
    expect(w.createdAt.gte).toBeInstanceOf(Date);
    expect(w.createdAt.lt).toBeInstanceOf(Date);
  });
});

describe('AnalyticsService.overview · tareas hechas por Redzy (S9)', () => {
  it('cuenta las acciones de esta cuenta, creadas dentro del periodo y sin las deshechas', async () => {
    const { svc, prisma } = armar({ tareasRedzy: 4 });
    const o = await como(owner, () => svc.overview('7d'));
    expect(o.redzy).toEqual({ tasksDone: 4 });
    expect(prisma.redzyAction.count).toHaveBeenCalledTimes(1);
    expect(prisma.redzyAction.count.mock.calls[0][0].where).toEqual({
      accountId: CUENTA,
      status: 'DONE',
      createdAt: { gte: o.period.from, lt: o.period.to },
    });
  });

  it('una cuenta sin acciones muestra cero', async () => {
    const { svc } = armar();
    expect((await como(owner, () => svc.overview('30d'))).redzy).toEqual({ tasksDone: 0 });
  });

  it('al asesor no se le consulta ni se le muestra', async () => {
    const { svc, prisma } = armar({ tareasRedzy: 4 });
    expect((await como(asesor, () => svc.overview('7d'))).redzy).toBeNull();
    expect(prisma.redzyAction.count).not.toHaveBeenCalled();
  });
});

describe('AnalyticsService con rango explícito (T002)', () => {
  const DIA = 86_400_000;
  // Una semana ya pasada, de medianoche a medianoche de Bogotá: no coincide con ningún periodo del tablero.
  const rango = { from: new Date('2026-03-02T05:00:00Z'), to: new Date('2026-03-09T05:00:00Z') };
  const anterior = { from: new Date('2026-02-23T05:00:00Z'), to: rango.from };
  const enRango = { gte: rango.from, lt: rango.to };
  const enAnterior = { gte: anterior.from, lt: anterior.to };

  /** Las consultas SQL cuyo texto contiene `trozo`. */
  const sql = (prisma: ReturnType<typeof armar>['prisma'], trozo: string) =>
    prisma.$queryRaw.mock.calls.filter((c) => (c[0] as readonly string[]).join(' ').includes(trozo));
  const fechas = (llamada: any[]) => valores(llamada).filter((v) => v instanceof Date);

  it('overview consulta ese rango exacto en contactos, conversaciones, primera respuesta y ventas', async () => {
    const { svc, prisma } = armar();
    const o = await como(owner, () => svc.overview(rango));
    expect(wheres(prisma.person.count)[0].createdAt).toEqual(enRango);
    expect(wheres(prisma.conversation.count)[0].createdAt).toEqual(enRango);
    expect(fechas(sql(prisma, 'firstResponseAt')[0])).toEqual([rango.from, rango.to]);
    expect(wheres(prisma.opportunity.aggregate)[0].closedAt).toEqual(enRango);
    expect(wheres(prisma.opportunity.groupBy)[0].createdAt).toEqual(enRango);
    expect(fechas(sql(prisma, 'FROM "Message"')[0])).toEqual([rango.from, rango.to]);
    expect(fechas(sql(prisma, 'AS source')[0])).toEqual([rango.from, rango.to]);
    expect(o.period).toEqual({ key: 'range', days: 7, from: rango.from, to: rango.to });
  });

  it('el periodo de comparación mide lo mismo que el rango y termina donde el rango empieza', async () => {
    const { svc, prisma } = armar();
    await como(owner, () => svc.overview(rango));
    expect(wheres(prisma.person.count)[1].createdAt).toEqual(enAnterior);
    expect(wheres(prisma.conversation.count)[1].createdAt).toEqual(enAnterior);
    expect(fechas(sql(prisma, 'firstResponseAt')[1])).toEqual([anterior.from, anterior.to]);
    expect(wheres(prisma.opportunity.aggregate)[1].closedAt).toEqual(enAnterior);
  });

  it('los días del rango se redondean hacia arriba y nunca bajan de 1', async () => {
    const { svc } = armar({ dailyCap: 100 });
    const desde = rango.from.getTime();
    const dias = async (ms: number) => {
      const o = await como(owner, () => svc.overview({ from: rango.from, to: new Date(desde + ms) }));
      return [o.period.days, o.ai?.usage.callsAllowed];
    };
    expect(await dias(2.5 * DIA)).toEqual([3, 300]);
    expect(await dias(3_600_000)).toEqual([1, 100]);
    expect(await dias(0)).toEqual([1, 100]);
  });

  it('como asesor, con rango, las consultas siguen limitadas a lo suyo y no hay bloques de IA ni de Redzy', async () => {
    const { svc, prisma } = armar({ tareasRedzy: 4 });
    const o = await como(asesor, () => svc.overview(rango));
    expect(wheres(prisma.conversation.count)[0]).toMatchObject({ accountId: CUENTA, assigneeId: ASESOR, createdAt: enRango });
    for (const w of wheres(prisma.conversation.count)) expect(w.assigneeId).toBe(ASESOR);
    for (const w of [...wheres(prisma.opportunity.aggregate), ...wheres(prisma.opportunity.findMany), ...wheres(prisma.opportunity.groupBy)]) expect(w.ownerId).toBe(ASESOR);
    for (const w of wheres(prisma.person.count)) expect(w.ownerId).toBe(ASESOR);
    for (const llamada of prisma.$queryRaw.mock.calls) expect(valores(llamada)).toContain(ASESOR);
    expect(o.ai).toBeNull();
    expect(o.redzy).toBeNull();
    expect(prisma.aiUsage.count).not.toHaveBeenCalled();
    expect(prisma.redzyAction.count).not.toHaveBeenCalled();
    expect(o.goal.target).toBeNull();
  });

  it('el bloque de la IA y el de Redzy usan el rango', async () => {
    const { svc, prisma } = armar({ dailyCap: 100, llamadas: 70, tareasRedzy: 4 });
    const o = await como(owner, () => svc.overview(rango));
    for (const w of [wheres(prisma.conversation.count).find((c) => c.status === 'RESOLVED'), wheres(prisma.conversation.count).find((c) => c.aiState === 'HANDED_OFF')]) {
      expect(w).toMatchObject({ accountId: CUENTA, createdAt: enRango });
    }
    expect(wheres(prisma.aiUsage.count)[0]).toMatchObject({ accountId: CUENTA, createdAt: enRango });
    expect(o.ai?.usage).toEqual({ callsUsed: 70, callsAllowed: 700, percentOfPlan: 10, ownKeys: false });
    expect(wheres(prisma.redzyAction.count)[0]).toEqual({ accountId: CUENTA, status: 'DONE', createdAt: enRango });
    expect(o.redzy).toEqual({ tasksDone: 4 });
  });

  it('team usa ese rango en todas sus consultas', async () => {
    const { svc, prisma } = armar();
    await como(owner, () => svc.team(rango));
    expect(wheres(prisma.conversation.count)[0]).toEqual({ accountId: CUENTA, assigneeId: ASESOR, createdAt: enRango });
    expect(fechas(sql(prisma, 'firstResponseAt')[0])).toEqual([rango.from, rango.to]);
    expect(wheres(prisma.opportunity.aggregate)[0].closedAt).toEqual(enRango);
    expect(wheres(prisma.assignmentLog.count)[0].createdAt).toEqual(enRango);
  });

  it('team con rango, como asesor, solo se ve a sí mismo', async () => {
    const { svc, prisma } = armar();
    await como(asesor, () => svc.team(rango));
    expect(prisma.membership.findMany.mock.calls[0][0].where).toMatchObject({ accountId: CUENTA, userId: ASESOR });
    expect(wheres(prisma.conversation.count)[0]).toEqual({ accountId: CUENTA, assigneeId: ASESOR, createdAt: enRango });
  });

  it("con '7d' todo sigue igual: ventana móvil hasta ahora, comparada con los 7 días anteriores", async () => {
    const ahora = new Date('2026-06-15T18:30:00Z');
    vi.useFakeTimers({ now: ahora });
    try {
      const { svc, prisma } = armar();
      const o = await como(owner, () => svc.overview('7d'));
      const desde = new Date(ahora.getTime() - 7 * DIA);
      expect(o.period).toEqual({ key: '7d', days: 7, from: desde, to: ahora });
      expect(wheres(prisma.person.count)[0].createdAt).toEqual({ gte: desde, lt: ahora });
      expect(wheres(prisma.person.count)[1].createdAt).toEqual({ gte: new Date(desde.getTime() - 7 * DIA), lt: desde });
    } finally {
      vi.useRealTimers();
    }
  });

  it('el módulo exporta el servicio para que otro módulo pueda inyectarlo', () => {
    expect(Reflect.getMetadata('exports', AnalyticsModule) ?? []).toEqual([AnalyticsService]);
  });
});
