import { describe, expect, it, vi } from 'vitest';
import { cancelarPendientes } from './volver-de-plan.js';

const ahora = new Date('2027-01-10T12:00:00.000Z');

function base(runs: { id: string; log: unknown }[] = []) {
  const cambia = () => vi.fn().mockResolvedValue({ count: 0 });
  return {
    sequenceEnrollment: { updateMany: cambia() },
    sequence: { updateMany: cambia() },
    scheduledReminder: { updateMany: cambia() },
    task: { updateMany: cambia() },
    automationRun: { findMany: vi.fn().mockResolvedValue(runs), updateMany: cambia() },
  };
}

describe('volver a un plan completo: lo que quedó a medias no sale', () => {
  it('detiene las secuencias a medias', async () => {
    const db = base();
    await cancelarPendientes(db as never, 'a1', ahora);
    expect(db.sequenceEnrollment.updateMany).toHaveBeenCalledWith({
      where: { accountId: 'a1', status: 'ACTIVE' },
      data: { status: 'STOPPED', stopReason: 'MANUAL', finishedAt: ahora, lastError: 'Cancelado al cambiar de plan' },
    });
  });

  it('las etiquetas puestas durante el plan recortado no inscriben a nadie', async () => {
    const db = base();
    await cancelarPendientes(db as never, 'a1', ahora);
    expect(db.sequence.updateMany).toHaveBeenCalledWith({ where: { accountId: 'a1' }, data: { tagScanAt: ahora } });
  });

  it('cancela solo los flujos programados ya vencidos: los de más adelante y los mensajes programados se quedan', async () => {
    const db = base();
    await cancelarPendientes(db as never, 'a1', ahora);
    expect(db.scheduledReminder.updateMany).toHaveBeenCalledWith({
      where: { accountId: 'a1', kind: 'FLOW', status: 'PENDING', runAt: { lte: ahora } },
      data: { status: 'CANCELED', executedAt: ahora, error: 'Cancelado al cambiar de plan' },
    });
  });

  it('los avisos de seguimientos vencidos se dan por avisados, sin cerrar la tarea', async () => {
    const db = base();
    await cancelarPendientes(db as never, 'a1', ahora);
    expect(db.task.updateMany).toHaveBeenCalledWith({
      where: { accountId: 'a1', isReminder: true, status: 'OPEN', remindedAt: null, dueAt: { lte: ahora } },
      data: { remindedAt: ahora },
    });
  });

  it('cierra los flujos en espera y deja escrito por qué, sin perder su historial', async () => {
    const db = base([{ id: 'r1', log: [{ node: 'n1', result: 'espera 60 min', at: 'x' }] }]);
    await cancelarPendientes(db as never, 'a1', ahora);
    expect(db.automationRun.findMany).toHaveBeenCalledWith({ where: { accountId: 'a1', status: 'WAITING' }, select: { id: true, log: true } });
    expect(db.automationRun.updateMany).toHaveBeenCalledWith({
      where: { id: 'r1', status: 'WAITING' },
      data: {
        status: 'FAILED',
        finishedAt: ahora,
        awaitingNodeId: null,
        log: [{ node: 'n1', result: 'espera 60 min', at: 'x' }, { node: '-', result: 'Cancelado al cambiar de plan', at: ahora.toISOString() }],
      },
    });
  });
});
