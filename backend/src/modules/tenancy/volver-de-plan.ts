import type { Prisma } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

const MOTIVO = 'Cancelado al cambiar de plan';

/**
 * R1 · Al pasar de la versión recortada a un plan completo, lo que quedó a medias se cancela: nada atrasado sale de golpe.
 * Las secuencias y los flujos siguen configurados y encendidos, y atienden lo que pase desde ese momento. Lo que alguien
 * programó para más adelante se respeta. Se puede repetir sin efecto.
 */
export async function cancelarPendientes(db: PrismaService, accountId: string, ahora = new Date()): Promise<void> {
  await db.sequenceEnrollment.updateMany({
    where: { accountId, status: 'ACTIVE' },
    data: { status: 'STOPPED', stopReason: 'MANUAL', finishedAt: ahora, lastError: MOTIVO },
  });
  // Las etiquetas puestas antes de este momento ya no inscriben a nadie.
  await db.sequence.updateMany({ where: { accountId }, data: { tagScanAt: ahora } });
  await db.scheduledReminder.updateMany({
    where: { accountId, kind: 'FLOW', status: 'PENDING', runAt: { lte: ahora } },
    data: { status: 'CANCELED', executedAt: ahora, error: MOTIVO },
  });
  await db.task.updateMany({
    where: { accountId, isReminder: true, status: 'OPEN', remindedAt: null, dueAt: { lte: ahora } },
    data: { remindedAt: ahora },
  });
  const enEspera = await db.automationRun.findMany({ where: { accountId, status: 'WAITING' }, select: { id: true, log: true } });
  for (const run of enEspera) {
    const log = [...((run.log as Prisma.JsonArray | null) ?? []), { node: '-', result: MOTIVO, at: ahora.toISOString() }];
    await db.automationRun.updateMany({
      where: { id: run.id, status: 'WAITING' },
      data: { status: 'FAILED', finishedAt: ahora, awaitingNodeId: null, log: log as Prisma.InputJsonValue },
    });
  }
}
