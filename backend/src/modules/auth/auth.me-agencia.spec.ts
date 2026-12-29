import { beforeEach, describe, expect, it, vi } from 'vitest';

const config = { ADMIN_AUDIENCE_ENFORCED: false };
vi.mock('../../config/env.js', () => ({ env: () => config }));

const { AuthService } = await import('./auth.service.js');

const cuenta = (id: string) => ({ id, name: `Cuenta ${id}`, slug: id, branding: null, status: 'ACTIVE', saleLabel: 'Pedido', plan: 'Básico', planVenceEl: null, planPeriodo: 'MENSUAL', currency: 'COP', agency: { id: 'ag1', name: 'Agencia', branding: null } });

/**
 * X5 · Qué cuentas le lista la sesión a cada quien. Tiene que coincidir con lo que AccountGuard deja abrir: a quien es del equipo de la
 * plataforma no le abre cuentas su membresía de agencia, así que sin poderes de operador tampoco se le listan.
 */
function montar(o: { delEquipo: boolean; propias?: string[]; deLaAgencia?: boolean }) {
  const findMany = vi.fn(async (q: { where: { agencyId?: unknown } }) => (q.where.agencyId ? [cuenta('de-agencia')] : [cuenta('de-agencia'), cuenta('de-otra-agencia')]));
  const prisma = {
    user: {
      findUniqueOrThrow: vi.fn(async () => ({
        id: 'u1', email: 'a@b.co', name: 'A', avatarUrl: null, isPlatformAdmin: o.delEquipo, bienvenidaVistaAt: null, tourVistoAt: null, whatsapp: null, passwordHash: 'h', identities: [],
        memberships: (o.propias ?? []).map((id) => ({ role: 'OWNER', account: cuenta(id) })),
        agencyMemberships: o.deLaAgencia ? [{ agency: { id: 'ag1', name: 'Agencia', slug: 'agencia' } }] : [],
      })),
    },
    account: { findMany },
  };
  const service = new AuthService(prisma as never, {} as never, {} as never, {} as never, undefined, { whatsappLines: vi.fn(async () => new Map()) } as never);
  return { service, findMany };
}
const ids = (me: { accounts: { id: string; porOperador?: boolean; role: string }[] }) => me.accounts.map((a) => `${a.id}:${a.role}${a.porOperador ? ':porOperador' : ''}`);

describe('AuthService.me · cuentas que lista la sesión (X5)', () => {
  beforeEach(() => {
    config.ADMIN_AUDIENCE_ENFORCED = false;
  });

  it('un administrador de agencia que no es del equipo ve las cuentas de su agencia como ADMIN', async () => {
    const { service } = montar({ delEquipo: false, propias: ['propia'], deLaAgencia: true });
    expect(ids(await service.me('u1', 'cliente'))).toEqual(['propia:OWNER', 'de-agencia:ADMIN']);
  });

  it('quien es del equipo, con una sesión de clientes sin poderes, no ve las cuentas de su agencia: solo las propias', async () => {
    config.ADMIN_AUDIENCE_ENFORCED = true;
    const { service, findMany } = montar({ delEquipo: true, propias: ['propia'], deLaAgencia: true });
    const me = await service.me('u1', 'cliente');
    expect(me.isPlatformAdmin).toBe(false);
    expect(ids(me)).toEqual(['propia:OWNER']);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('del equipo, sin cuenta propia y sin poderes: no se le lista ninguna (la app lo lleva a la pantalla neutra, no a una cuenta que no carga)', async () => {
    config.ADMIN_AUDIENCE_ENFORCED = true;
    const { service } = montar({ delEquipo: true, deLaAgencia: true });
    expect((await service.me('u1', 'cliente')).accounts).toEqual([]);
  });

  it('con poderes de operador ve todas las cuentas como ajenas (piden motivo), sea o no de una agencia', async () => {
    const { service } = montar({ delEquipo: true, propias: ['propia'], deLaAgencia: true });
    const me = await service.me('u1', 'cliente');
    expect(me.isPlatformAdmin).toBe(true);
    expect(ids(me)).toEqual(['propia:OWNER', 'de-agencia:OWNER:porOperador', 'de-otra-agencia:OWNER:porOperador']);
    config.ADMIN_AUDIENCE_ENFORCED = true;
    expect(ids(await service.me('u1', 'admin'))).toEqual(['propia:OWNER', 'de-agencia:OWNER:porOperador', 'de-otra-agencia:OWNER:porOperador']);
  });
});

describe('AuthService.me · qué cuentas ven la versión recortada (R1)', () => {
  it('la sesión dice basico en el Básico y en la prueba, y no en otro plan', async () => {
    const membership = (id: string, plan: string) => ({ role: 'OWNER', account: { ...cuenta(id), plan } });
    const prisma = {
      user: { findUniqueOrThrow: vi.fn(async () => ({ id: 'u1', email: 'a@b.co', name: 'A', avatarUrl: null, isPlatformAdmin: false, bienvenidaVistaAt: null, tourVistoAt: null, whatsapp: null, passwordHash: 'h', identities: [], agencyMemberships: [], memberships: [membership('basica', 'Básico'), membership('prueba', 'Demo'), membership('pro', 'Profesional')] })) },
      account: { findMany: vi.fn(async () => []) },
    };
    const service = new AuthService(prisma as never, {} as never, {} as never, {} as never, undefined, { whatsappLines: vi.fn(async () => new Map()) } as never);
    const me = await service.me('u1', 'cliente');
    expect(me.accounts.map((a) => [a.id, a.basico])).toEqual([['basica', true], ['prueba', true], ['pro', false]]);
  });
});
