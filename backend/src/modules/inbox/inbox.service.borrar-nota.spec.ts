import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { TenantContext } from '../../common/context/tenant-context.js';
import { InboxService } from './inbox.service.js';

/** Borrar una nota interna del chat: solo notas del equipo; las borra quien las escribió o la gerencia. */
function setup(f: { role?: 'ADMIN' | 'MANAGER' | 'ADVISOR' | 'VIEWER'; found?: unknown } = {}) {
  const prisma = {
    message: {
      findFirst: vi.fn(async (_a?: unknown) => (f.found === undefined ? { id: 'm1', senderUserId: 'otro' } : f.found)),
      delete: vi.fn(async (a: unknown) => a),
    },
  };
  const service = new InboxService(prisma as never, {} as never, {} as never, {} as never, {} as never, {} as never);
  const as = <T>(fn: () => Promise<T>) => TenantContext.run({ userId: 'u1', accountId: 'acc-1', role: f.role ?? 'MANAGER', isPlatformAdmin: false }, fn);
  return { service, as, prisma };
}

describe('Borrar nota interna', () => {
  it('la gerencia borra cualquier nota; solo busca notas de una persona del equipo', async () => {
    const { service, as, prisma } = setup();
    await as(() => service.deleteNote('c1', 'm1'));
    expect(prisma.message.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'm1', accountId: 'acc-1', conversationId: 'c1', type: 'NOTE', senderType: 'USER' } }));
    expect(prisma.message.delete).toHaveBeenCalledWith({ where: { id: 'm1' } });
  });
  it('un asesor borra la suya pero no la de otra persona', async () => {
    const propia = setup({ role: 'ADVISOR', found: { id: 'm1', senderUserId: 'u1' } });
    await propia.as(() => propia.service.deleteNote('c1', 'm1'));
    expect(propia.prisma.message.delete).toHaveBeenCalled();
    const ajena = setup({ role: 'ADVISOR' });
    await expect(ajena.as(() => ajena.service.deleteNote('c1', 'm1'))).rejects.toBeInstanceOf(ForbiddenException);
    expect(ajena.prisma.message.delete).not.toHaveBeenCalled();
  });
  it('el observador no puede y una nota que no existe da «no encontrada»', async () => {
    const v = setup({ role: 'VIEWER' });
    await expect(v.as(() => v.service.deleteNote('c1', 'm1'))).rejects.toBeInstanceOf(ForbiddenException);
    const n = setup({ found: null });
    await expect(n.as(() => n.service.deleteNote('c1', 'm1'))).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('Cambiar nota interna', () => {
  function conEdicion(f: { role?: 'MANAGER' | 'ADVISOR' | 'VIEWER'; found?: unknown } = {}) {
    const base = setup(f);
    const update = vi.fn(async (a: { data: { body: string } }) => ({ id: 'm1', body: a.data.body }));
    (base.prisma.message as Record<string, unknown>).update = update;
    const toAccount = vi.fn();
    const service = new InboxService(base.prisma as never, { toAccount } as never, {} as never, {} as never, {} as never, {} as never);
    vi.spyOn(service as never, 'conNombreDeAutor' as never).mockImplementation((async (l: unknown[]) => l) as never);
    return { ...base, service, update, toAccount };
  }
  it('guarda el texto limpio y avisa en vivo', async () => {
    const t = conEdicion();
    await t.as(() => t.service.editNote('c1', 'm1', '  nuevo texto '));
    expect(t.update).toHaveBeenCalledWith({ where: { id: 'm1' }, data: { body: 'nuevo texto' } });
    expect(t.toAccount).toHaveBeenCalledWith('acc-1', 'message.updated', expect.objectContaining({ body: 'nuevo texto' }));
  });
  it('un asesor no cambia la nota de otra persona; el observador no cambia nada; vacía no se guarda', async () => {
    const a = conEdicion({ role: 'ADVISOR' });
    await expect(a.as(() => a.service.editNote('c1', 'm1', 'x'))).rejects.toBeInstanceOf(ForbiddenException);
    const v = conEdicion({ role: 'VIEWER' });
    await expect(v.as(() => v.service.editNote('c1', 'm1', 'x'))).rejects.toBeInstanceOf(ForbiddenException);
    const m = conEdicion();
    await expect(m.as(() => m.service.editNote('c1', 'm1', '   '))).rejects.toThrow('vacía');
    expect(m.update).not.toHaveBeenCalled();
  });
});
