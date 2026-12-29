import { TenantContext } from '../../common/context/tenant-context.js';
import { TasksService } from './tasks.service.js';

/** La lista por páginas (salto y tope) que usa Redzy. Sin ellos, la de la pantalla sigue igual. */
const AHORA = new Date('2026-12-28T20:30:00.000Z');

function setup() {
  const findMany = vi.fn(async (_a: Record<string, unknown>) => []);
  const service = new TasksService(
    { task: { findMany } } as never,
    { toAccount: vi.fn() } as never,
    { publish: vi.fn() } as never,
    { fichasBreves: vi.fn(async () => []) } as never,
    {} as never,
    { zonaHorariaActual: vi.fn(async () => 'America/Bogota') } as never,
  );
  const listar = (p: Parameters<TasksService['list']>[0]) => TenantContext.run({ userId: 'u1', accountId: 'acc', role: 'OWNER', isPlatformAdmin: false }, () => service.list(p));
  const pedido = async (p: Parameters<TasksService['list']>[0]) => {
    findMany.mockClear();
    await listar(p);
    const { where: _where, include: _include, ...resto } = findMany.mock.calls[0][0];
    return resto;
  };
  return { pedido };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(AHORA);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('sin salto ni tope: la consulta de la pantalla no cambia', () => {
  it.each([
    ['overdue', { dueAt: 'asc' }, 200],
    ['today', { dueAt: 'asc' }, 200],
    ['upcoming', { dueAt: 'asc' }, 200],
    ['all', { dueAt: 'asc' }, 200],
    ['open', { dueAt: 'asc' }, 500],
    ['done', { completedAt: 'desc' }, 200],
  ] as const)('%s', async (bucket, orderBy, take) => {
    const { pedido } = setup();
    expect(await pedido({ bucket })).toStrictEqual({ orderBy, take });
  });
});

describe('con salto o tope', () => {
  const orden = [{ dueAt: 'asc' }, { id: 'asc' }];

  it('pide esa página, con orden fijo: vencimiento y, en el empate, id', async () => {
    const { pedido } = setup();
    expect(await pedido({ bucket: 'overdue', skip: 200, take: 10 })).toStrictEqual({ orderBy: orden, take: 10, skip: 200 });
  });

  it('el salto en cero también cuenta como página', async () => {
    const { pedido } = setup();
    expect(await pedido({ bucket: 'today', skip: 0, take: 3 })).toStrictEqual({ orderBy: orden, take: 3, skip: 0 });
  });

  it('solo con salto, el tope es el de siempre', async () => {
    const { pedido } = setup();
    expect(await pedido({ bucket: 'upcoming', skip: 5 })).toStrictEqual({ orderBy: orden, take: 200, skip: 5 });
  });

  it('solo con tope, no salta nada', async () => {
    const { pedido } = setup();
    expect(await pedido({ bucket: 'overdue', take: 10 })).toStrictEqual({ orderBy: orden, take: 10 });
  });
});
