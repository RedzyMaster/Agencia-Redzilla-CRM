import { AnalyticsService } from './analytics.service.js';
import { TenantContext, type TenantScope } from '../../common/context/tenant-context.js';

/**
 * «Mi día» y «Requiere su atención»: los seguimientos «de hoy» llegan hasta la medianoche de la zona horaria de la
 * cuenta, no hasta la del servidor. El instante cae en días distintos en Bogotá (28, 15:30) y en Tokio (29, 05:30),
 * así la prueba no depende de dónde corra.
 */
const AHORA = new Date('2026-12-28T20:30:00.000Z');
const owner = { accountId: 'cuenta-A', userId: 'u1', role: 'OWNER' } as TenantScope;

function armar(timezone: string) {
  const tareas = vi.fn(async (_a: Record<string, any>) => []);
  const prisma = {
    account: { findUnique: vi.fn(async () => ({ slaEnabled: true, timezone })) },
    conversation: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
    task: { findMany: tareas },
    $queryRaw: vi.fn(async () => []),
  };
  return { svc: new AnalyticsService(prisma as never), tareas };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(AHORA);
});
afterEach(() => {
  vi.useRealTimers();
});

it.each([
  ['America/Bogota', '2026-12-29T05:00:00.000Z'],
  ['Asia/Tokyo', '2026-12-29T15:00:00.000Z'],
])('en una cuenta de %s los seguimientos de hoy llegan hasta su medianoche', async (timezone, fin) => {
  const { svc, tareas } = armar(timezone);
  await TenantContext.run(owner, () => svc.attention());
  const [vencidos, deHoy] = tareas.mock.calls.map(([a]) => a.where.dueAt);
  expect(vencidos).toEqual({ lt: AHORA });
  expect(deHoy).toEqual({ gte: AHORA, lt: new Date(fin) });
});
