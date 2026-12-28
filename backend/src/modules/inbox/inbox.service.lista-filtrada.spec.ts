import { TenantContext } from '../../common/context/tenant-context.js';
import { InboxService, type ListFilteredParams } from './inbox.service.js';
import { INBOX_VIEWS, type InboxView } from './inbox.types.js';

/**
 * `listFiltered`: la lista con total que usa Redzy. Debe ver exactamente lo mismo que la Bandeja: con solo una vista, el
 * total es el número que muestra esa vista en los contadores.
 */
const AHORA = new Date('2026-12-28T15:00:00.000Z');
const DESDE = new Date('2026-12-27T05:00:00.000Z');
const HASTA = new Date('2026-12-28T05:00:00.000Z');

type Args = Record<string, any>;

const fila = (id: string) => ({
  id,
  accountId: 'acc-1',
  status: 'OPEN' as const,
  createdAt: new Date('2026-12-01T00:00:00Z'),
  unreadCount: 7,
  slaDueAt: null,
  lastMessagePreview: 'hola',
  messages: [{ direction: 'OUTBOUND', senderType: 'USER', senderUserId: 'u9', type: 'TEXT', status: 'SENT' }],
  channel: { id: 'ch1', type: 'WHATSAPP', status: 'CONNECTED' },
  person: { id: 'p1', identifiers: [], tags: [] },
});

function setup(f: { archivedIds?: string[]; unreadIds?: string[]; slaEnabled?: boolean; total?: number; rows?: Args[] } = {}) {
  const findMany = vi.fn(async (_args: Args) => (f.rows ?? []) as Args[]);
  const count = vi.fn(async (_args: Args) => f.total ?? 0);
  const account = vi.fn(async (_args: Args) => ({ slaEnabled: f.slaEnabled ?? true, slaResolutionHours: 24 }));
  const userStates = vi.fn(async (_args: Args) => [] as Args[]);
  const reminders = vi.fn(async (_args: Args) => [] as Args[]);
  const membership = vi.fn(async (_args: Args) => ({ createdAt: new Date('2026-01-01T00:00:00Z') }));
  const users = vi.fn(async (_args: Args) => [{ id: 'u9', name: 'Marta' }]);
  // Las tres consultas directas se distinguen por su texto: archivadas, sin leer y conteo de mensajes nuevos.
  const queryRaw = vi.fn(async (sql: { strings: string[]; values: unknown[] }) => {
    const texto = sql.strings.join('?');
    if (texto.includes('"archivedAt" IS NOT NULL')) return (f.archivedIds ?? []).map((id) => ({ id }));
    if (texto.includes('"markedUnread" = true')) return (f.unreadIds ?? []).map((id) => ({ id }));
    return [];
  });
  const prisma = {
    account: { findUnique: account },
    conversation: { findMany, count },
    conversationUserState: { findMany: userStates },
    scheduledReminder: { findMany: reminders },
    membership: { findFirst: membership },
    user: { findMany: users },
    $queryRaw: queryRaw,
  };
  const service = new InboxService(prisma as never, {} as never, {} as never, {} as never, {} as never, {} as never);
  const as = <T>(fn: () => Promise<T>, role: 'ADMIN' | 'ADVISOR' = 'ADMIN') =>
    TenantContext.run({ userId: 'u1', accountId: 'acc-1', role, isPlatformAdmin: false }, fn);
  const pedir = (p: Partial<ListFilteredParams> = {}, role: 'ADMIN' | 'ADVISOR' = 'ADMIN') =>
    as(() => service.listFiltered({ order: 'recent', take: 10, skip: 0, ...p }), role);
  return { service, as, pedir, findMany, count, account, userStates, reminders, membership, queryRaw };
}

/** El `where` con el que `counts()` cuenta esa vista. Los conteos de vistas salen en el orden de `INBOX_VIEWS`. */
async function whereDeCounts(view: InboxView, f: Parameters<typeof setup>[0] = {}, role: 'ADMIN' | 'ADVISOR' = 'ADMIN') {
  const s = setup(f);
  // Cada conteo devuelve su posición: así se sabe qué llamada corresponde a cada vista aunque resuelvan en otro orden.
  const wheres: Args[] = [];
  s.count.mockImplementation(async (args: Args) => wheres.push(args.where) - 1);
  const numeros = await s.as(() => s.service.counts(), role);
  return wheres[numeros[view]];
}

/** Todas las condiciones de un `where`, aplanando los `AND` anidados. */
const condiciones = (where: Args): Args[] => (where.AND ? (where.AND as Args[]).flatMap(condiciones) : [where]);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(AHORA);
});
afterEach(() => vi.useRealTimers());

describe('listFiltered: la misma visibilidad que la Bandeja', () => {
  const f = { archivedIds: ['a1'], unreadIds: ['s1', 's2'] };

  it.each(INBOX_VIEWS)('con solo la vista «%s», lista y total usan el mismo filtro que su contador', async (view) => {
    const esperado = await whereDeCounts(view, f);
    const { pedir, count, findMany } = setup(f);
    await pedir({ view });
    expect(count.mock.calls[0][0].where).toEqual(esperado);
    expect(findMany.mock.calls[0][0].where).toEqual(esperado);
  });

  it('«overdue» con los tiempos de respuesta apagados no trae nada, igual que su contador', async () => {
    const apagado = { slaEnabled: false };
    const esperado = await whereDeCounts('overdue', apagado);
    const { pedir, count } = setup(apagado);
    await pedir({ view: 'overdue' });
    expect(count.mock.calls[0][0].where).toEqual(esperado);
    expect(condiciones(count.mock.calls[0][0].where)).toContainEqual({ id: { in: [] } });
  });

  it('«unread» es personal: solo las que esta persona no ha leído', async () => {
    const { pedir, findMany } = setup({ unreadIds: ['s1'] });
    await pedir({ view: 'unread' });
    expect(condiciones(findMany.mock.calls[0][0].where)).toContainEqual({ status: { not: 'RESOLVED' }, id: { in: ['s1'] } });
  });

  it('deja fuera bloqueados, ocultos y archivadas de esta persona', async () => {
    const { pedir, findMany } = setup({ archivedIds: ['a1', 'a2'] });
    await pedir({});
    const c = condiciones(findMany.mock.calls[0][0].where);
    expect(c).toContainEqual({ person: { blockedAt: null } });
    expect(c).toContainEqual({ hiddenAt: null });
    expect(c).toContainEqual({ id: { notIn: ['a1', 'a2'] } });
  });

  it('sin vista y sin ventana se comporta como la vista «all»', async () => {
    const esperado = await whereDeCounts('all');
    const { pedir, count } = setup();
    await pedir({});
    expect(count.mock.calls[0][0].where).toEqual(esperado);
  });

  it('el asesor solo ve lo suyo, en la lista y en el total', async () => {
    const { pedir, count, findMany } = setup();
    await pedir({ view: 'all' }, 'ADVISOR');
    for (const [args] of [count.mock.calls[0], findMany.mock.calls[0]]) {
      expect(condiciones(args.where)).toContainEqual({ accountId: 'acc-1', assigneeId: 'u1' });
    }
  });

  it('pedir como asesor los chats de otro no quita su alcance', async () => {
    const { pedir, findMany } = setup();
    await pedir({ assigneeId: 'u2' }, 'ADVISOR');
    const c = condiciones(findMany.mock.calls[0][0].where);
    expect(c).toContainEqual({ accountId: 'acc-1', assigneeId: 'u1' });
    expect(c).toContainEqual({ assigneeId: { in: ['u2'] } });
  });
});

describe('listFiltered: ventana de mensajes del cliente', () => {
  const conMensaje = {
    messages: { some: { accountId: 'acc-1', direction: 'INBOUND', type: { notIn: ['NOTE', 'CALL'] }, imported: false, createdAt: { gte: DESDE, lt: HASTA } } },
  };

  it('prefiltra por el último mensaje y exige un mensaje del cliente en [from, to), sin notas, llamadas ni importados', async () => {
    const { pedir, count, findMany } = setup();
    await pedir({ inbound: { from: DESDE, to: HASTA } });
    for (const [args] of [count.mock.calls[0], findMany.mock.calls[0]]) {
      const c = condiciones(args.where);
      expect(c.some((x) => 'lastMessageAt' in x)).toBe(true);
      expect(c).toContainEqual(conMensaje);
    }
  });

  it('el prefiltro da 5 minutos de margen antes de «from»; la condición sobre los mensajes sigue exacta', async () => {
    // `lastMessageAt` puede retroceder si dos mensajes seguidos se procesan al revés.
    const { pedir, count, findMany } = setup();
    await pedir({ inbound: { from: DESDE, to: HASTA } });
    for (const [args] of [count.mock.calls[0], findMany.mock.calls[0]]) {
      const c = condiciones(args.where);
      expect(c.filter((x) => 'lastMessageAt' in x)).toEqual([{ lastMessageAt: { gte: new Date('2026-12-27T04:55:00.000Z') } }]);
      expect(c.filter((x) => 'messages' in x)).toEqual([conMensaje]);
    }
  });

  it('sin vista cuentan también los chats ya resueltos, sin bloqueados ni ocultos', async () => {
    const { pedir, count } = setup({ archivedIds: ['a1'] });
    await pedir({ inbound: { from: DESDE, to: HASTA } });
    const c = condiciones(count.mock.calls[0][0].where);
    expect(c.some((x) => 'status' in x)).toBe(false);
    expect(c).toContainEqual({ accountId: 'acc-1' });
    expect(c).toContainEqual({ person: { blockedAt: null } });
    expect(c).toContainEqual({ hiddenAt: null });
  });

  it.each([undefined, 'unanswered', 'all'] as const)('con ventana y vista %s, un chat archivado por la persona sí sale', async (view) => {
    const { pedir, count, findMany } = setup({ archivedIds: ['a1'] });
    await pedir({ view, inbound: { from: DESDE, to: HASTA } });
    for (const [args] of [count.mock.calls[0], findMany.mock.calls[0]]) {
      expect(condiciones(args.where).some((x) => 'id' in x)).toBe(false);
    }
  });

  it('sin ventana, el chat archivado sigue sin salir', async () => {
    const { pedir, count, findMany } = setup({ archivedIds: ['a1'] });
    await pedir({ view: 'unanswered' });
    for (const [args] of [count.mock.calls[0], findMany.mock.calls[0]]) {
      expect(condiciones(args.where)).toContainEqual({ id: { notIn: ['a1'] } });
    }
  });

  it('como asesor, la lista de un periodo también es solo la suya', async () => {
    const { pedir, count, findMany } = setup({ archivedIds: ['a1'] });
    await pedir({ inbound: { from: DESDE, to: HASTA } }, 'ADVISOR');
    for (const [args] of [count.mock.calls[0], findMany.mock.calls[0]]) {
      expect(condiciones(args.where)).toContainEqual({ accountId: 'acc-1', assigneeId: 'u1' });
    }
  });

  it('con vista y ventana se cumplen las dos', async () => {
    const { pedir, count } = setup();
    await pedir({ view: 'unanswered', inbound: { from: DESDE, to: HASTA } });
    const c = condiciones(count.mock.calls[0][0].where);
    expect(c).toContainEqual({ status: { not: 'RESOLVED' }, awaitingSince: { not: null } });
    expect(c).toContainEqual(conMensaje);
  });

  it('sin ventana no mira los mensajes', async () => {
    const { pedir, count } = setup();
    await pedir({ view: 'all' });
    const c = condiciones(count.mock.calls[0][0].where);
    expect(c.some((x) => 'messages' in x || 'lastMessageAt' in x)).toBe(false);
  });
});

describe('listFiltered: filtros, orden y páginas', () => {
  it('canal, responsable y etiqueta aceptan varios ids: O dentro de cada uno, Y entre ellos', async () => {
    const { pedir, count, findMany } = setup();
    await pedir({ channelId: 'ch1, ch2', assigneeId: 'u2,u3', tagId: 't1,,t2' });
    for (const [args] of [count.mock.calls[0], findMany.mock.calls[0]]) {
      const c = condiciones(args.where);
      expect(c).toContainEqual({ channelId: { in: ['ch1', 'ch2'] } });
      expect(c).toContainEqual({ assigneeId: { in: ['u2', 'u3'] } });
      expect(c).toContainEqual({ person: { tags: { some: { tagId: { in: ['t1', 't2'] } } } } });
    }
  });

  it('«waiting»: primero quienes esperan, desde el más antiguo; los demás por último mensaje', async () => {
    const { pedir, findMany } = setup();
    await pedir({ order: 'waiting' });
    expect(findMany.mock.calls[0][0].orderBy).toEqual([{ awaitingSince: { sort: 'asc', nulls: 'last' } }, { lastMessageAt: 'desc' }, { id: 'desc' }]);
  });

  it('«recent»: por último mensaje', async () => {
    const { pedir, findMany } = setup();
    await pedir({ order: 'recent' });
    expect(findMany.mock.calls[0][0].orderBy).toEqual([{ lastMessageAt: 'desc' }, { id: 'desc' }]);
  });

  it.each([
    [200, 0, 50, 0],
    [50, 20, 50, 20],
    [10, 30, 10, 30],
    [0, -5, 1, 0],
  ])('take %i y skip %i se piden como take %i y skip %i', async (take, skip, takeReal, skipReal) => {
    const { pedir, findMany } = setup();
    await pedir({ take, skip });
    expect(findMany.mock.calls[0][0]).toMatchObject({ take: takeReal, skip: skipReal });
  });

  it('el total sale del conteo, no del largo de la página', async () => {
    const { pedir } = setup({ total: 137, rows: [fila('c1')] });
    const r = await pedir({ take: 1 });
    expect(r.total).toBe(137);
    expect(r.items).toHaveLength(1);
  });

  it('cada fila tiene la misma forma y se pide igual que en la Bandeja', async () => {
    const bandeja = setup({ rows: [fila('c1')] });
    const enLaBandeja = await bandeja.as(() => bandeja.service.list({ view: 'all' }));
    const propia = setup({ rows: [fila('c1')], total: 1 });
    const r = await propia.pedir({ view: 'all' });
    expect(r.items).toEqual(enLaBandeja.items);
    expect(r.items[0]).toMatchObject({ lastMessage: { senderName: 'Marta' }, unreadCount: 0, matchSnippet: null });
    expect(propia.findMany.mock.calls[0][0].include).toEqual(bandeja.findMany.mock.calls[0][0].include);
  });

  it('toda consulta va con la cuenta en curso', async () => {
    const s = setup({ rows: [fila('c1')], total: 1, unreadIds: ['c1'], archivedIds: ['a1'] });
    await s.pedir({ view: 'unread', inbound: { from: DESDE, to: HASTA }, channelId: 'ch1' });
    await s.pedir({ view: 'overdue' });
    // Sin consultas, los recorridos de abajo pasarían en vacío.
    expect(s.count).toHaveBeenCalledTimes(2);
    expect(s.findMany).toHaveBeenCalledTimes(2);
    for (const [args] of [...s.count.mock.calls, ...s.findMany.mock.calls, ...s.userStates.mock.calls, ...s.reminders.mock.calls, ...s.membership.mock.calls]) {
      expect(JSON.stringify(args.where)).toContain('"accountId":"acc-1"');
    }
    for (const [args] of s.account.mock.calls) expect(args.where).toEqual({ id: 'acc-1' });
    for (const [sql] of s.queryRaw.mock.calls) expect(sql.values).toContain('acc-1');
  });
});
