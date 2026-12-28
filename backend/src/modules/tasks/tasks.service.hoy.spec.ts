import { TenantContext } from '../../common/context/tenant-context.js';
import { TasksService } from './tasks.service.js';

/**
 * «Hoy» de los seguimientos termina a la medianoche de la zona horaria de la cuenta, no a la del servidor.
 * El instante de la prueba cae en días distintos según la zona: 28 de diciembre a las 15:30 en Bogotá,
 * 29 de diciembre a las 05:30 en Tokio. Con dos zonas, la prueba no depende de dónde corra.
 */
const AHORA = new Date('2026-12-28T20:30:00.000Z');
const FIN_EN_BOGOTA = new Date('2026-12-29T05:00:00.000Z');
const FIN_EN_TOKIO = new Date('2026-12-29T15:00:00.000Z');

function setup(timezone: string) {
  const count = vi.fn(async (_a: Record<string, any>) => 0);
  const findMany = vi.fn(async (_a: Record<string, any>) => []);
  const service = new TasksService(
    { task: { count, findMany } } as never,
    { toAccount: vi.fn() } as never,
    { publish: vi.fn() } as never,
    { fichasBreves: vi.fn(async () => []) } as never,
    {} as never,
    { zonaHorariaActual: vi.fn(async () => timezone) } as never,
  );
  return { service, count, findMany };
}
const como = <T>(fn: () => Promise<T>) => TenantContext.run({ userId: 'u1', accountId: 'acc', role: 'OWNER', isPlatformAdmin: false }, fn);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(AHORA);
});
afterEach(() => {
  vi.useRealTimers();
});

describe.each([
  ['America/Bogota', FIN_EN_BOGOTA],
  ['Asia/Tokyo', FIN_EN_TOKIO],
])('«hoy» en una cuenta de %s', (timezone, fin) => {
  it('los conteos cortan «de hoy» y «próximos» en la medianoche de la cuenta', async () => {
    const { service, count } = setup(timezone);
    await como(() => service.counts());
    const [vencidos, deHoy, proximos] = count.mock.calls.map(([a]) => a.where.dueAt);
    expect(vencidos).toEqual({ lt: AHORA });
    expect(deHoy).toEqual({ gte: AHORA, lt: fin });
    expect(proximos).toEqual({ gte: fin });
  });

  it('la lista «de hoy» llega hasta la medianoche de la cuenta', async () => {
    const { service, findMany } = setup(timezone);
    await como(() => service.list({ bucket: 'today' }));
    expect(findMany.mock.calls[0][0].where.dueAt).toEqual({ gte: AHORA, lt: fin });
  });

  it('la lista «próximos» empieza en la medianoche de la cuenta', async () => {
    const { service, findMany } = setup(timezone);
    await como(() => service.list({ bucket: 'upcoming' }));
    expect(findMany.mock.calls[0][0].where.dueAt).toEqual({ gte: fin });
  });
});

it('un seguimiento para las 8 de la noche de hoy en Bogotá cuenta como «de hoy», no como «próximo»', async () => {
  const { service, count } = setup('America/Bogota');
  await como(() => service.counts());
  const alasOcho = new Date('2026-12-29T01:00:00.000Z');
  const deHoy = count.mock.calls[1][0].where.dueAt as { gte: Date; lt: Date };
  expect(alasOcho >= deHoy.gte && alasOcho < deHoy.lt).toBe(true);
});
