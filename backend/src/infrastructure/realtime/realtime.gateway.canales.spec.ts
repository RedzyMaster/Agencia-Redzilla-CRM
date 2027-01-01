import { describe, expect, it, vi } from 'vitest';
import { RealtimeGateway } from './realtime.gateway.js';
import { RealtimeService } from './realtime.service.js';

vi.mock('../../config/env.js', () => ({ env: () => ({ JWT_ACCESS_SECRET: 'x'.repeat(32) }) }));

async function conectar(channelIds: string[]) {
  const prisma = {
    presenceLog: { findFirst: vi.fn(async () => null), create: vi.fn() },
    user: { findUnique: vi.fn(async () => ({ id: 'u1', isPlatformAdmin: false })) },
    membership: { findUnique: vi.fn(async () => ({ id: 'm1', isActive: true, role: 'MANAGER', channelIds, presence: 'OFFLINE' })), updateMany: vi.fn(async () => ({ count: 0 })) },
    account: { findUnique: vi.fn(async () => ({ planVenceEl: null })) },
  };
  const jwt = { verifyAsync: vi.fn(async () => ({ sub: 'u1' })) };
  const g = new RealtimeGateway(jwt as never, prisma as never, { toAccount: vi.fn() } as never, { emit: vi.fn() } as never);
  const salas: string[] = [];
  const client = { data: {} as { canales?: string[] }, handshake: { auth: { token: 't', accountId: 'a1' } }, join: vi.fn(async (s: string) => void salas.push(s)), disconnect: vi.fn() };
  await g.handleConnection(client as never);
  return { salas, data: client.data };
}

describe('Canales por miembro al conectar y al cambiar', () => {
  it('quien tiene canales limitados entra a la sala de limitados', async () => {
    const r = await conectar(['ch1']);
    expect(r.salas).toContain('limitados:a1');
    expect(r.data.canales).toEqual(['ch1']);
  });

  it('sin límite no entra', async () => {
    expect((await conectar([])).salas).not.toContain('limitados:a1');
  });

  it('las pestañas abiertas toman el cambio, y lo pierden al quitar el límite', async () => {
    const socket = { rooms: new Set(['user:u1', 'account:a1']), data: {} as { canales?: string[] }, join: vi.fn(), leave: vi.fn() };
    const realtime = new RealtimeService();
    realtime.attach({ in: () => ({ fetchSockets: async () => [socket] }) } as never);
    await realtime.ponerCanales('u1', 'a1', ['ch1']);
    expect(socket.data.canales).toEqual(['ch1']);
    expect(socket.join).toHaveBeenCalledWith('limitados:a1');
    await realtime.ponerCanales('u1', 'a1', undefined);
    expect(socket.data.canales).toBeUndefined();
    expect(socket.leave).toHaveBeenCalledWith('limitados:a1');
  });
});
