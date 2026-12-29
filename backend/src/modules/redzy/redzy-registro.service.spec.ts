import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { TenantContext } from '../../common/context/tenant-context.js';
import { RedzyRegistroService } from './redzy-registro.service.js';

const fila = (type: string) => ({ id: type, accountId: 'acc-1', type, title: type, affected: 1, approvedById: 'yo', createdAt: new Date(), status: 'DONE', reversible: true, undoneAt: null, undoneById: null, undoneCount: null, undo: null });

function armar() {
  const filas = ['MOVE_STAGE', 'CREATE_FOLLOWUP', 'TAG_CONTACTS'].map(fila);
  const prisma = {
    redzyAction: {
      findMany: vi.fn(async () => filas),
      findFirst: vi.fn(async ({ where }: { where: { id: string } }) => filas.find((f) => f.id === where.id) ?? null),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    user: { findMany: vi.fn(async () => []) },
  };
  const service = new RedzyRegistroService(prisma as never, {} as never, {} as never, {} as never, {} as never, {} as never);
  return { prisma, service };
}
const correr = <T>(basico: boolean, fn: () => Promise<T>) => TenantContext.run({ userId: 'yo', accountId: 'acc-1', role: 'OWNER', isPlatformAdmin: false, basico }, fn);

describe('Redzy · deshacer en el plan Básico (R1)', () => {
  it('no ofrece deshacer lo que el plan oculta; lo demás sigue igual', async () => {
    const { items } = await correr(true, () => armar().service.listar());
    expect(items.map((i) => [i.type, i.canUndo, i.cannotUndoReason])).toEqual([
      ['MOVE_STAGE', false, 'El embudo no está incluido en tu plan.'],
      ['CREATE_FOLLOWUP', false, 'Los seguimientos no están incluidos en tu plan.'],
      ['TAG_CONTACTS', true, null],
    ]);
  });

  it.each(['MOVE_STAGE', 'CREATE_FOLLOWUP'])('tampoco lo deshace si le llega desde una lista vieja: %s', async (id) => {
    const { service, prisma } = armar();
    await expect(correr(true, () => service.deshacer(id))).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.redzyAction.updateMany).not.toHaveBeenCalled();
  });

  it('en los demás planes se puede deshacer como siempre', async () => {
    const { items } = await correr(false, () => armar().service.listar());
    expect(items.every((i) => i.canUndo)).toBe(true);
  });
});
