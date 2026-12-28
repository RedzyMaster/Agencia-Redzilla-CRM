import { beforeEach, describe, expect, it, vi } from 'vitest';

const config = { JWT_ACCESS_SECRET: 'x'.repeat(32), ADMIN_AUDIENCE_ENFORCED: true, NODE_ENV: 'production' };
vi.mock('../../config/env.js', () => ({ env: () => config }));

const { RealtimeGateway } = await import('./realtime.gateway.js');

const CLIENTES = 'redzy.ejemplo.test';
const ADMIN = `admin.${CLIENTES}`;

/** X6 · El tiempo real sigue la misma regla que las rutas: cada sesión en su dirección. */
function montar(o: { aud?: 'admin' | 'cliente'; host?: string; reenviado?: string }) {
  const prisma = {
    user: { findUnique: vi.fn(async () => ({ id: 'u1', isPlatformAdmin: o.aud === 'admin', totpActivadoAt: new Date() })) },
    membership: { findUnique: vi.fn(async () => null), update: vi.fn(async () => undefined) },
    account: { findUnique: vi.fn(async () => ({ planVenceEl: null })) },
    auditLog: { findMany: vi.fn(async () => []) },
  };
  const jwt = { verifyAsync: vi.fn(async () => ({ sub: 'u1', ...(o.aud ? { aud: o.aud } : {}) })) };
  const g = new RealtimeGateway(jwt as never, prisma as never, { toAccount: vi.fn(), attach: vi.fn() } as never, { emit: vi.fn() } as never);
  const headers: Record<string, string> = {};
  if (o.host) headers.host = o.host;
  if (o.reenviado) headers['x-forwarded-host'] = o.reenviado;
  const client = { data: {} as Record<string, unknown>, handshake: { auth: { token: 't' }, headers }, join: vi.fn(async () => undefined), disconnected: false, disconnect: vi.fn() };
  return { g, client, prisma };
}
async function conectar(o: Parameters<typeof montar>[0]) {
  const c = montar(o);
  await c.g.handleConnection(c.client as never);
  return { entro: c.client.join.mock.calls.length > 0, cortado: c.client.disconnect.mock.calls.length > 0, consultoALaPersona: c.prisma.user.findUnique.mock.calls.length > 0 };
}
const ENTRA = { entro: true, cortado: false, consultoALaPersona: true };
const FUERA = { entro: false, cortado: true, consultoALaPersona: false };

describe('RealtimeGateway · cada sesión en su dirección (X6)', () => {
  beforeEach(() => {
    config.ADMIN_AUDIENCE_ENFORCED = true;
    config.NODE_ENV = 'production';
  });

  it('la sesión del administrador solo conecta por la dirección del administrador', async () => {
    expect(await conectar({ aud: 'admin', host: ADMIN })).toEqual(ENTRA);
    expect(await conectar({ aud: 'admin', host: CLIENTES })).toEqual(FUERA);
    expect(await conectar({ aud: 'admin' })).toEqual(FUERA);
  });

  it('la sesión de clientes (o un token sin audiencia) no conecta por la dirección del administrador', async () => {
    expect(await conectar({ aud: 'cliente', host: CLIENTES })).toEqual(ENTRA);
    expect(await conectar({ host: CLIENTES })).toEqual(ENTRA);
    expect(await conectar({ aud: 'cliente', host: ADMIN })).toEqual(FUERA);
    expect(await conectar({ host: ADMIN })).toEqual(FUERA);
  });

  it('en producción X-Forwarded-Host no cambia la dirección; fuera de producción sí', async () => {
    expect(await conectar({ aud: 'admin', host: CLIENTES, reenviado: ADMIN })).toEqual(FUERA);
    config.NODE_ENV = 'development';
    expect(await conectar({ aud: 'admin', host: 'localhost:4338', reenviado: 'admin.localhost:3338' })).toEqual(ENTRA);
    expect(await conectar({ aud: 'admin', host: 'admin.localhost:4338' })).toEqual(ENTRA);
  });

  it('con el interruptor apagado las dos sesiones conectan por las dos direcciones, como antes', async () => {
    config.ADMIN_AUDIENCE_ENFORCED = false;
    expect(await conectar({ aud: 'admin', host: CLIENTES })).toEqual(ENTRA);
    expect(await conectar({ aud: 'cliente', host: ADMIN })).toEqual(ENTRA);
    expect(await conectar({ aud: 'admin' })).toEqual(ENTRA);
  });
});
