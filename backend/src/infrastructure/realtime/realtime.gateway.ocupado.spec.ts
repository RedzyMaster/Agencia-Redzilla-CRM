import { describe, expect, it, vi } from 'vitest';
import { RealtimeGateway } from './realtime.gateway.js';

vi.mock('../../config/env.js', () => ({ env: () => ({ JWT_ACCESS_SECRET: 'x'.repeat(32) }) }));

/** J3 · «Ocupado» lo pone y lo quita la persona: ni conectarse ni desconectarse lo borran. */
function montar(presencia: 'BUSY' | 'OFFLINE' | 'ONLINE') {
  const fila = { id: 'm1', isActive: true, presence: presencia as string };
  const anotadas: string[] = [];
  const prisma = {
    presenceLog: {
      findFirst: vi.fn(async () => (anotadas.length ? { presence: anotadas.at(-1) } : null)),
      create: vi.fn(async ({ data }: { data: { presence: string } }) => void anotadas.push(data.presence)),
    },
    user: { findUnique: vi.fn(async () => ({ id: 'u1', isPlatformAdmin: false })) },
    membership: {
      findUnique: vi.fn(async () => ({ ...fila })),
      // Imita la condición «todo menos Ocupado» de la base.
      updateMany: vi.fn(async ({ where, data }: { where: { presence?: { not: string } }; data: { presence?: string } }) => {
        if (where.presence && fila.presence === where.presence.not) return { count: 0 };
        Object.assign(fila, data);
        return { count: 1 };
      }),
    },
    account: { findUnique: vi.fn(async () => ({ planVenceEl: null })) },
  };
  const realtime = { toAccount: vi.fn(), attach: vi.fn() };
  const jwt = { verifyAsync: vi.fn(async () => ({ sub: 'u1' })) };
  const g = new RealtimeGateway(jwt as never, prisma as never, realtime as never, { emit: vi.fn() } as never);
  const client = {
    data: {} as Record<string, unknown>,
    handshake: { auth: { token: 't', accountId: 'a1' } },
    join: vi.fn(async () => undefined),
    disconnected: false,
    disconnect: vi.fn(),
    nsp: { in: () => ({ fetchSockets: async () => [] }) },
  };
  const avisos = () => realtime.toAccount.mock.calls.filter((c) => c[1] === 'presence.updated').map((c) => (c[2] as { presence: string }).presence);
  return { g, client: client as never, fila, avisos, anotadas };
}

describe('RealtimeGateway · «Ocupado» (J3)', () => {
  it('al reconectar, quien estaba Ocupado sigue Ocupado', async () => {
    const c = montar('BUSY');
    await c.g.handleConnection(c.client);
    expect(c.fila.presence).toBe('BUSY');
    expect(c.avisos()).toEqual([]);
  });

  it('al cerrar la aplicación, quien estaba Ocupado sigue Ocupado', async () => {
    const c = montar('BUSY');
    await c.g.handleConnection(c.client);
    await c.g.handleDisconnect(c.client);
    expect(c.fila.presence).toBe('BUSY');
    expect(c.avisos()).toEqual([]);
  });

  it('los demás quedan Conectados al entrar y Desconectados al salir', async () => {
    const c = montar('OFFLINE');
    await c.g.handleConnection(c.client);
    expect(c.fila.presence).toBe('ONLINE');
    await c.g.handleDisconnect(c.client);
    expect(c.fila.presence).toBe('OFFLINE');
    expect(c.avisos()).toEqual(['ONLINE', 'OFFLINE']);
  });

  it('cada entrada y salida queda en el registro de conexiones, sin repetir la misma', async () => {
    const c = montar('OFFLINE');
    await c.g.handleConnection(c.client);
    await c.g.handleConnection(c.client);
    await c.g.handleDisconnect(c.client);
    expect(c.anotadas).toEqual(['ONLINE', 'OFFLINE']);
  });
});
