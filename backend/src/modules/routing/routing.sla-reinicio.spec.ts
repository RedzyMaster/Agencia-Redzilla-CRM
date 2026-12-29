import { describe, expect, it, vi } from 'vitest';
import { RoutingService } from './routing.service.js';

/** A52: tras devolver el chat a la IA y pasarlo de nuevo a un asesor, el aviso de demora es el del plazo nuevo. */
describe('Aviso de demora al volver a pasar a un asesor', () => {
  it('el aviso que queda en cola vence con el plazo nuevo, no con el de antes', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-29T10:00:00Z') });
    const cuenta = { slaEnabled: true, slaNewLeadMinutes: 5, slaOngoingMinutes: 5 };
    const prisma = { account: { findUniqueOrThrow: vi.fn(async () => cuenta) } };
    const fila = { id: 'c1', status: 'OPEN', awaitingSince: null as Date | null, slaDueAt: null as Date | null };
    const inbox = {
      findForSystem: vi.fn(async () => ({ ...fila })),
      updateForSystem: vi.fn(async (_cuenta: string, _chat: string, cambios: Record<string, unknown>) => void Object.assign(fila, cambios)),
    };
    // Como BullMQ: agregar un identificador que ya está en cola no cambia nada.
    const enCola = new Map<string, number>();
    const queue = {
      add: vi.fn(async (_nombre: string, _datos: unknown, o: { jobId: string; delay: number }) => {
        if (!enCola.has(o.jobId)) enCola.set(o.jobId, Date.now() + o.delay);
      }),
      remove: vi.fn(async (id: string) => Number(enCola.delete(id))),
    };
    const routing = Object.create(RoutingService.prototype) as RoutingService;
    Object.assign(routing, { prisma, inbox, slaQueue: queue });

    await routing.startSla('acc-1', 'c1', true);
    vi.setSystemTime(new Date('2026-12-29T10:03:00Z'));
    fila.slaDueAt = null; // «activar Redzy» apaga el reloj y conserva la espera
    await routing.startSla('acc-1', 'c1', true);

    expect([...enCola.values()]).toEqual([fila.slaDueAt!.getTime()]);
    vi.useRealTimers();
  });
});
