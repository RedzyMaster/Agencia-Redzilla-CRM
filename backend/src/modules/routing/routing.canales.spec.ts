import { describe, expect, it, vi } from 'vitest';
import { RoutingService } from './routing.service.js';

/** Canales por miembro: qué se suelta y qué toman las pestañas abiertas cuando cambia el acceso de alguien. */
function montar(miembro: { role: string; isActive: boolean; channelIds: string[] }) {
  const prisma = { membership: { findUnique: vi.fn(async () => miembro) } };
  const inbox = { sinResolverDe: vi.fn(async () => []) };
  const realtime = { ponerCanales: vi.fn() };
  const guards = { registerLeaveHandler: vi.fn(), registerRoleGuard: vi.fn() };
  const service = new RoutingService(prisma as never, {} as never, {} as never, inbox as never, {} as never, {} as never, realtime as never, {} as never, guards as never);
  Object.assign(service, { prisma, inbox, realtime });
  return { service, inbox, realtime };
}

describe('soltarChatsDe y los canales', () => {
  it.each([
    ['observador limitado: sus pestañas toman el límite y suelta todo', { role: 'VIEWER', isActive: true, channelIds: ['a'] }, ['a'], [undefined]],
    ['observador sin límite: sus pestañas lo pierden', { role: 'VIEWER', isActive: true, channelIds: [] }, undefined, [undefined]],
    ['asesor limitado: solo suelta lo de otros canales', { role: 'ADVISOR', isActive: true, channelIds: ['a'] }, ['a'], [['a']]],
  ])('%s', async (_n, miembro, enPestanas, suelta) => {
    const r = montar(miembro);
    await r.service.soltarChatsDe('acc', 'u1');
    expect(r.realtime.ponerCanales).toHaveBeenCalledWith('u1', 'acc', enPestanas);
    expect(r.inbox.sinResolverDe).toHaveBeenCalledWith('acc', 'u1', ...suelta);
  });
});

describe('Avisos directos de un chat sin atender', () => {
  it('«sin responsable» solo le llega a quien ve el canal', async () => {
    const equipo = [
      { userId: 've', role: 'MANAGER', channelIds: ['ch1'] },
      { userId: 'noVe', role: 'MANAGER', channelIds: ['otro'] },
    ];
    const prisma = { membership: { findMany: vi.fn(async () => equipo) } };
    const realtime = { toUser: vi.fn() };
    const inbox = { findForSystem: vi.fn(async () => ({ channelId: 'ch1', teamId: null })), addSystemNote: vi.fn() };
    const guards = { registerLeaveHandler: vi.fn(), registerRoleGuard: vi.fn() };
    const service = new RoutingService(prisma as never, {} as never, {} as never, inbox as never, {} as never, {} as never, realtime as never, {} as never, guards as never);
    Object.assign(service, { prisma, inbox, realtime, equipoDelChat: async () => null, reglasDe: async () => ({ reglas: { modo: 'mano', noReciben: [], horario: null }, zona: 'America/Bogota' }) });
    await (service as unknown as { dejarEnEspera(a: string, c: string): Promise<void> }).dejarEnEspera('acc', 'c1');
    expect(realtime.toUser.mock.calls.map((c) => c[0])).toEqual(['ve']);
  });
});

describe('Aviso de chat vencido', () => {
  it('«sin respuesta» solo le llega a la gerencia que ve el canal', async () => {
    const desde = new Date(Date.now() - 60_000);
    const prisma = {
      account: { findUnique: vi.fn(async () => ({ slaEnabled: true })) },
      membership: { findMany: vi.fn(async () => [{ userId: 've', role: 'MANAGER', channelIds: ['ch1'] }, { userId: 'noVe', role: 'MANAGER', channelIds: ['otro'] }]) },
    };
    const realtime = { toUser: vi.fn() };
    const inbox = { findForSystem: vi.fn(async () => ({ channelId: 'ch1', status: 'OPEN', awaitingSince: desde, slaDueAt: desde, assigneeId: null, person: { name: 'Ana' } })), addSystemNote: vi.fn() };
    const guards = { registerLeaveHandler: vi.fn(), registerRoleGuard: vi.fn() };
    const service = new RoutingService(prisma as never, {} as never, {} as never, inbox as never, {} as never, {} as never, realtime as never, {} as never, guards as never);
    Object.assign(service, { prisma, inbox, realtime, events: { publish: vi.fn() }, autoAssign: async () => null });
    await service.checkSla('acc', 'c1', desde.toISOString());
    expect(realtime.toUser.mock.calls.map((c) => c[0])).toEqual(['ve']);
  });
});
