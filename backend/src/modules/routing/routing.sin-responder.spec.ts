import { describe, expect, it, vi } from 'vitest';
import { RoutingService } from './routing.service.js';

/** A52: pasar a un asesor deja al cliente esperando, y el plazo del asesor corre desde que arranca el reloj. */
const HACE_DOS_HORAS = new Date(Date.now() - 2 * 3_600_000);

function montar(slaEnabled: boolean, chat: { status: string; awaitingSince: Date | null }) {
  const cuenta = { slaEnabled, slaNewLeadMinutes: 5, slaOngoingMinutes: 15 };
  const prisma = { account: { findUnique: vi.fn(async () => cuenta), findUniqueOrThrow: vi.fn(async () => cuenta) } };
  const fila = { id: 'c1', slaDueAt: null as Date | null, assigneeId: null, firstResponseAt: null, summary: null, personId: 'p1', ...chat };
  const inbox = {
    findForSystem: vi.fn(async () => ({ ...fila })),
    updateForSystem: vi.fn(async (_cuenta: string, _chat: string, cambios: Record<string, unknown>) => void Object.assign(fila, cambios)),
    addSystemNote: vi.fn(),
  };
  const queue = { add: vi.fn(async () => undefined), remove: vi.fn(async () => 0) };
  const events = { publish: vi.fn(async () => undefined) };
  const service = new RoutingService(prisma as never, {} as never, events as never, inbox as never, {} as never, {} as never, {} as never, {} as never, queue as never);
  (service as unknown as { autoAssign: unknown }).autoAssign = vi.fn(async () => null);
  return { service, fila, queue };
}

describe('Sin responder al pasar a un asesor', () => {
  it('el cliente queda esperando aunque los tiempos de respuesta estén apagados', async () => {
    const { service, fila, queue } = montar(false, { status: 'BOT', awaitingSince: null });
    await service.handoff('acc-1', 'c1', { reason: 'Redzy no está disponible' });
    expect(fila.awaitingSince).toBeInstanceOf(Date);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('una espera de antes no hace nacer vencido el plazo del asesor', async () => {
    const { service, fila } = montar(true, { status: 'OPEN', awaitingSince: HACE_DOS_HORAS });
    const antes = Date.now();
    await service.startSla('acc-1', 'c1', true);
    expect(fila.awaitingSince).toEqual(HACE_DOS_HORAS);
    expect(fila.slaDueAt!.getTime()).toBeGreaterThanOrEqual(antes + 5 * 60_000);
  });
});
