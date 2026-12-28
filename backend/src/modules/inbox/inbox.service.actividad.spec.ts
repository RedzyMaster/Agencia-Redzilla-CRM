import { TenantContext } from '../../common/context/tenant-context.js';
import { InboxService, type ActivityInWindowParams } from './inbox.service.js';

/**
 * `activityInWindow`: cuántas personas escribieron en una ventana, cuántas de ellas siguen sin respuesta y a cuántas solo
 * les escribió el negocio. Siempre personas distintas, con lo que se ve en la Bandeja.
 */
const DESDE = new Date('2026-12-27T05:00:00.000Z');
const HASTA = new Date('2026-12-28T05:00:00.000Z');
const DENTRO = new Date('2026-12-27T15:00:00.000Z');
const ANTES = new Date('2026-12-20T15:00:00.000Z');

type Fila = Record<string, any>;

/** Operadores que sabe evaluar el doble. Cualquier otro lanza: un filtro mal escrito no debe pasar en silencio. */
const OPERADORES = new Set(['not', 'startsWith', 'gte', 'lt', 'in', 'notIn']);

function cumpleValor(v: any, filtro: any, clave: string): boolean {
  if (filtro === null || typeof filtro !== 'object' || filtro instanceof Date) return v === filtro;
  const desconocidos = Object.keys(filtro).filter((o) => !OPERADORES.has(o));
  if (desconocidos.length) throw new Error(`El doble no conoce «${desconocidos.join(', ')}» (en ${clave})`);
  return Object.entries(filtro as Fila).every(([op, x]) => {
    if (op === 'gte') return v !== null && v >= x;
    if (op === 'lt') return v !== null && v < x;
    if (op === 'in') return x.includes(v);
    if (op === 'notIn') return !x.includes(v);
    if (op === 'startsWith') return typeof v === 'string' && v.startsWith(x);
    // Como en SQL: un nulo no cumple «distinto de», salvo que se pida «no nulo».
    if (x === null) return v !== null;
    return v !== null && !cumpleValor(v, x, clave);
  });
}

/** Subconjunto de filtros de Prisma que usan estas consultas, sobre objetos en memoria. */
function coincide(fila: Fila, where: Fila): boolean {
  return Object.entries(where).every(([clave, valor]) => {
    if (clave === 'AND') return (valor as Fila[]).every((w) => coincide(fila, w));
    if (clave === 'OR') return (valor as Fila[]).some((w) => coincide(fila, w));
    if (clave === 'messages' || clave === 'tags') return (fila[clave] as Fila[]).some((f) => coincide(f, valor.some));
    if (clave === 'person') return coincide(fila.person, valor);
    if (!(clave in fila)) throw new Error(`El doble no tiene el campo «${clave}»`);
    return cumpleValor(fila[clave], valor, clave);
  });
}

let secuencia = 0;

const delCliente = (m: Fila = {}): Fila => ({ accountId: 'acc-1', direction: 'INBOUND', type: 'TEXT', status: 'RECEIVED', imported: false, clientId: null, createdAt: DENTRO, ...m });
const delNegocio = (m: Fila = {}): Fila => delCliente({ direction: 'OUTBOUND', status: 'SENT', ...m });

function chat(personId: string, messages: Fila[], extra: Fila = {}): Fila {
  const { blockedAt = null, tags = [], ...resto } = extra;
  return {
    id: `c${++secuencia}`,
    accountId: 'acc-1',
    personId,
    channelId: 'ch1',
    assigneeId: 'u1',
    status: 'OPEN',
    awaitingSince: null,
    hiddenAt: null,
    lastMessageAt: DENTRO,
    person: { blockedAt, tags: (tags as string[]).map((tagId) => ({ tagId })) },
    messages,
    ...resto,
  };
}

function setup(chats: Fila[] = [], f: { archivedIds?: string[] } = {}) {
  const groupBy = vi.fn(async ({ by, where }: { by: string[]; where: Fila }) => {
    expect(by).toEqual(['personId']);
    return [...new Set(chats.filter((c) => coincide(c, where)).map((c) => c.personId))].map((personId) => ({ personId }));
  });
  const queryRaw = vi.fn(async (_sql: { strings: string[]; values: unknown[] }) => (f.archivedIds ?? []).map((id) => ({ id })));
  // Solo para comparar con `listFiltered`: sin filas, no lee nada más.
  const count = vi.fn(async (_args: { where: Fila }) => 0);
  const prisma = { conversation: { groupBy, count, findMany: vi.fn(async () => []) }, $queryRaw: queryRaw };
  const service = new InboxService(prisma as never, {} as never, {} as never, {} as never, {} as never, {} as never);
  const pedir = (p: Partial<ActivityInWindowParams> = {}, role: 'ADMIN' | 'ADVISOR' = 'ADMIN') =>
    TenantContext.run({ userId: 'u1', accountId: 'acc-1', role, isPlatformAdmin: false }, () => service.activityInWindow({ from: DESDE, to: HASTA, ...p }));
  return { service, pedir, groupBy, count, queryRaw };
}

/** Todas las condiciones de un `where`, aplanando los `AND` anidados. */
const condiciones = (where: Fila): Fila[] => (where.AND ? (where.AND as Fila[]).flatMap(condiciones) : [where]);

const MENSAJE_DEL_CLIENTE = { accountId: 'acc-1', direction: 'INBOUND', type: { notIn: ['NOTE', 'CALL'] }, createdAt: { gte: DESDE, lt: HASTA } };
const ENTRANTE = { messages: { some: { ...MENSAJE_DEL_CLIENTE, imported: false } } };
/** Para decidir que alguien «no escribió», lo importado sí cuenta. */
const ENTRANTE_AMPLIO = { messages: { some: MENSAJE_DEL_CLIENTE } };
const SALIENTE = {
  messages: {
    some: {
      accountId: 'acc-1',
      direction: 'OUTBOUND',
      type: { notIn: ['NOTE', 'CALL'] },
      imported: false,
      status: { notIn: ['FAILED', 'PENDING'] },
      createdAt: { gte: DESDE, lt: HASTA },
      OR: [{ clientId: null }, { clientId: { not: { startsWith: 'bc:' } } }],
    },
  },
};
const PREFILTRO = { lastMessageAt: { gte: new Date('2026-12-27T04:55:00.000Z') } };

describe('activityInWindow: condiciones de cada cifra', () => {
  it('pide las cifras con la ventana exacta, el prefiltro con margen y la visibilidad de la Bandeja', async () => {
    const { pedir, groupBy } = setup([], { archivedIds: ['a1'] });
    await pedir();
    expect(groupBy).toHaveBeenCalledTimes(4);
    const [escribieron, sinRespuesta, negocio, amplio] = groupBy.mock.calls.map(([args]) => condiciones(args.where));
    // El conjunto de quienes escribieron, para descartar «solo negocio»: también lo archivado y lo importado.
    expect(amplio).toEqual([{ accountId: 'acc-1' }, { person: { blockedAt: null } }, { hiddenAt: null }, PREFILTRO, ENTRANTE_AMPLIO]);
    for (const c of [escribieron, sinRespuesta, negocio]) {
      expect(c).toContainEqual({ accountId: 'acc-1' });
      expect(c).toContainEqual({ person: { blockedAt: null } });
      expect(c).toContainEqual({ hiddenAt: null });
      expect(c).toContainEqual({ id: { notIn: ['a1'] } });
      expect(c).toContainEqual(PREFILTRO);
    }
    expect(escribieron).toContainEqual(ENTRANTE);
    expect(escribieron.some((x) => 'status' in x || 'awaitingSince' in x)).toBe(false);
    expect(sinRespuesta).toContainEqual(ENTRANTE);
    expect(sinRespuesta).toContainEqual({ status: { not: 'RESOLVED' }, awaitingSince: { not: null } });
    expect(negocio).toContainEqual(SALIENTE);
  });

  it('la condición del cliente es la misma que la de la lista filtrada', async () => {
    const { service, pedir, groupBy, count } = setup();
    await TenantContext.run({ userId: 'u1', accountId: 'acc-1', role: 'ADMIN', isPlatformAdmin: false }, () =>
      service.listFiltered({ inbound: { from: DESDE, to: HASTA }, order: 'recent', take: 1, skip: 0 }),
    );
    await pedir();
    expect(condiciones(groupBy.mock.calls[0][0].where)).toEqual(condiciones(count.mock.calls[0][0].where));
  });

  it('la ventana incluye «from» y excluye «to»', async () => {
    const { pedir } = setup([
      chat('p1', [delCliente({ createdAt: DESDE })]),
      chat('p2', [delCliente({ createdAt: HASTA })]),
      chat('p3', [delNegocio({ createdAt: DESDE })]),
      chat('p4', [delNegocio({ createdAt: HASTA })]),
    ]);
    expect(await pedir()).toEqual({ wrote: 1, unanswered: 0, businessOnly: 1 });
  });

  it('no cuentan las notas, lo importado ni lo de antes de la ventana', async () => {
    const { pedir, groupBy } = setup([
      chat('p1', [delCliente({ type: 'NOTE' })]),
      chat('p2', [delCliente({ imported: true })]),
      chat('p3', [delNegocio({ type: 'NOTE' })]),
      chat('p4', [delCliente({ createdAt: ANTES })]),
    ]);
    expect(await pedir()).toEqual({ wrote: 0, unanswered: 0, businessOnly: 0 });
    expect(groupBy).toHaveBeenCalled();
  });

  it('las difusiones no son «el negocio le escribió»; un mensaje sin clientId o con otro sí', async () => {
    const { pedir } = setup([
      chat('p1', [delNegocio({ clientId: 'bc:b1:r1' })]),
      chat('p2', [delNegocio({ clientId: null })]),
      chat('p3', [delNegocio({ clientId: 'abc-123' })]),
    ]);
    expect((await pedir()).businessOnly).toBe(2);
  });
});

describe('activityInWindow: qué cuenta como escribir', () => {
  it('el negocio solo «escribió» si el mensaje salió: ni fallido ni pendiente', async () => {
    const { pedir } = setup([
      chat('p1', [delNegocio({ status: 'FAILED' })]),
      chat('p2', [delNegocio({ status: 'PENDING' })]),
      chat('p3', [delNegocio({ status: 'SENT' })]),
    ]);
    expect((await pedir()).businessOnly).toBe(1);
  });

  it('el historial importado del negocio no es «el negocio le escribió»', async () => {
    const { pedir } = setup([chat('p1', [delNegocio({ imported: true })]), chat('p2', [delCliente({ imported: true }), delNegocio({ imported: true })])]);
    expect(await pedir()).toEqual({ wrote: 0, unanswered: 0, businessOnly: 0 });
  });

  it('quien escribió en lo importado y recibió respuesta en vivo no es «solo negocio»', async () => {
    const { pedir } = setup([chat('p1', [delCliente({ imported: true }), delNegocio()])]);
    expect(await pedir()).toEqual({ wrote: 0, unanswered: 0, businessOnly: 0 });
  });

  it('quien escribió en un chat archivado no es «solo negocio», y el archivado sigue sin contar como escrito', async () => {
    const { pedir } = setup([chat('p1', [delCliente()], { id: 'a1' }), chat('p1', [delNegocio()], { channelId: 'ch2' })], { archivedIds: ['a1'] });
    expect(await pedir()).toEqual({ wrote: 0, unanswered: 0, businessOnly: 0 });
  });

  it('una llamada entrante no es escribir', async () => {
    const { pedir } = setup([chat('p1', [delCliente({ type: 'CALL' })], { awaitingSince: DENTRO })]);
    expect(await pedir()).toEqual({ wrote: 0, unanswered: 0, businessOnly: 0 });
  });

  it('quien solo llamó y recibió un mensaje del negocio sí es «solo negocio»', async () => {
    const { pedir } = setup([chat('p1', [delCliente({ type: 'CALL' }), delNegocio()])]);
    expect(await pedir()).toEqual({ wrote: 0, unanswered: 0, businessOnly: 1 });
  });

  it('una llamada saliente no es «el negocio le escribió»', async () => {
    const { pedir } = setup([chat('p1', [delNegocio({ type: 'CALL' })])]);
    expect(await pedir()).toEqual({ wrote: 0, unanswered: 0, businessOnly: 0 });
  });
});

describe('activityInWindow: personas distintas', () => {
  it('dos chats de la misma persona cuentan una vez en cada cifra', async () => {
    const espera = { awaitingSince: DENTRO };
    const { pedir } = setup([
      chat('p1', [delCliente()], espera),
      chat('p1', [delCliente()], { ...espera, channelId: 'ch2' }),
      chat('p2', [delNegocio()]),
      chat('p2', [delNegocio()], { channelId: 'ch2' }),
    ]);
    expect(await pedir()).toEqual({ wrote: 1, unanswered: 1, businessOnly: 1 });
  });

  it('quien escribió nunca cuenta como «solo negocio», aunque en otro chat solo haya escrito el negocio', async () => {
    const { pedir } = setup([chat('p1', [delCliente()]), chat('p1', [delNegocio()], { channelId: 'ch2' })]);
    expect(await pedir()).toEqual({ wrote: 1, unanswered: 0, businessOnly: 0 });
  });

  it('tampoco si escribió por un canal que el filtro deja fuera', async () => {
    const { pedir, groupBy } = setup([chat('p1', [delCliente()]), chat('p1', [delNegocio()], { channelId: 'ch2' })]);
    expect(await pedir({ channelId: 'ch2' })).toEqual({ wrote: 0, unanswered: 0, businessOnly: 0 });
    expect(groupBy).toHaveBeenCalled();
  });

  it('«sin respuesta» sale de las que escribieron: ni las resueltas ni quien espera sin haber escrito en la ventana', async () => {
    const { pedir } = setup([
      chat('p1', [delCliente()], { awaitingSince: DENTRO }),
      chat('p2', [delCliente()], { status: 'RESOLVED', awaitingSince: DENTRO }),
      chat('p3', [delCliente()]),
      chat('p4', [delCliente({ createdAt: ANTES })], { awaitingSince: ANTES }),
      // Escribió en un chat ya atendido; el que espera respuesta no tiene mensajes en la ventana.
      chat('p5', [delCliente()]),
      chat('p5', [delCliente({ createdAt: ANTES })], { awaitingSince: ANTES, channelId: 'ch2' }),
    ]);
    expect(await pedir()).toEqual({ wrote: 4, unanswered: 1, businessOnly: 0 });
  });

  it('sin nada en la ventana da tres ceros', async () => {
    const { pedir, groupBy } = setup();
    expect(await pedir()).toEqual({ wrote: 0, unanswered: 0, businessOnly: 0 });
    expect(groupBy).toHaveBeenCalled();
  });
});

describe('activityInWindow: alcance, filtros y cuenta', () => {
  it('deja fuera bloqueados, ocultos, archivadas de la persona y otra cuenta', async () => {
    const { pedir, groupBy } = setup(
      [
        chat('p1', [delCliente()], { blockedAt: ANTES }),
        chat('p2', [delCliente()], { hiddenAt: ANTES }),
        chat('p3', [delCliente()], { id: 'a1' }),
        chat('p4', [delCliente({ accountId: 'acc-2' })], { accountId: 'acc-2' }),
        chat('p5', [delNegocio()], { blockedAt: ANTES }),
      ],
      { archivedIds: ['a1'] },
    );
    expect(await pedir()).toEqual({ wrote: 0, unanswered: 0, businessOnly: 0 });
    expect(groupBy).toHaveBeenCalled();
  });

  it('el asesor solo cuenta lo suyo, aunque pida lo de otro', async () => {
    const chats = [
      chat('p1', [delCliente()], { awaitingSince: DENTRO }),
      chat('p2', [delCliente()], { awaitingSince: DENTRO, assigneeId: 'u2' }),
      chat('p3', [delNegocio()]),
      chat('p4', [delNegocio()], { assigneeId: 'u2' }),
    ];
    expect(await setup(chats).pedir({}, 'ADVISOR')).toEqual({ wrote: 1, unanswered: 1, businessOnly: 1 });
    expect(await setup(chats).pedir({ assigneeId: 'u2' }, 'ADVISOR')).toEqual({ wrote: 0, unanswered: 0, businessOnly: 0 });
  });

  it('canal, responsable y etiqueta: O dentro de cada uno, Y entre ellos', async () => {
    const bueno = { channelId: 'ch2', assigneeId: 'u3', tags: ['t2'] };
    const { pedir, groupBy } = setup([
      chat('p1', [delCliente()], { ...bueno, awaitingSince: DENTRO }),
      chat('p2', [delNegocio()], bueno),
      chat('p3', [delCliente()], { ...bueno, channelId: 'ch9' }),
      chat('p4', [delCliente()], { ...bueno, assigneeId: 'u9' }),
      chat('p5', [delNegocio()], { ...bueno, tags: ['t9'] }),
    ]);
    expect(await pedir({ channelId: 'ch1,ch2', assigneeId: 'u2,u3', tagId: 't1,t2' })).toEqual({ wrote: 1, unanswered: 1, businessOnly: 1 });
    expect(condiciones(groupBy.mock.calls[0][0].where)).toContainEqual({ channelId: { in: ['ch1', 'ch2'] } });
  });

  it('toda consulta va con la cuenta en curso, también sobre los mensajes', async () => {
    const { pedir, groupBy, queryRaw } = setup([], { archivedIds: ['a1'] });
    await pedir({ channelId: 'ch1' });
    expect(groupBy).toHaveBeenCalledTimes(4);
    for (const [args] of groupBy.mock.calls) {
      const c = condiciones(args.where);
      expect(c).toContainEqual({ accountId: 'acc-1' });
      const mensajes = c.filter((x) => 'messages' in x);
      expect(mensajes).toHaveLength(1);
      expect(mensajes[0].messages.some.accountId).toBe('acc-1');
    }
    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(queryRaw.mock.calls[0][0].values).toContain('acc-1');
  });
});
