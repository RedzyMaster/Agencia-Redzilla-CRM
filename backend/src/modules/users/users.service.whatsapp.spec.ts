import { describe, expect, it, vi } from 'vitest';
import { UsersService } from './users.service.js';

function armar() {
  const prisma = {
    membership: { findFirst: vi.fn(async () => ({ user: { id: 'u1', whatsapp: '+573001234567' } })) },
    user: { update: vi.fn(async () => ({})) },
  };
  const service = new UsersService(prisma as never, {} as never, {} as never, {} as never);
  return { service, prisma };
}

describe('UsersService · WhatsApp del dueño', () => {
  it('busca al dueño activo más antiguo de la cuenta y devuelve su WhatsApp', async () => {
    const { service, prisma } = armar();
    await expect(service.duenoDeCuenta('a1')).resolves.toEqual({ userId: 'u1', whatsapp: '+573001234567' });
    expect(prisma.membership.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { accountId: 'a1', isActive: true, role: 'OWNER' }, orderBy: { createdAt: 'asc' } }));
  });

  it('una cuenta sin dueño activo devuelve null', async () => {
    const { service, prisma } = armar();
    prisma.membership.findFirst.mockResolvedValueOnce(null as never);
    await expect(service.duenoDeCuenta('a1')).resolves.toBeNull();
  });

  it('guarda el WhatsApp solo en la fila de esa persona', async () => {
    const { service, prisma } = armar();
    await expect(service.guardarWhatsapp('u1', '+573001234567')).resolves.toEqual({ whatsapp: '+573001234567' });
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { whatsapp: '+573001234567' } });
  });

  it('quitarlo deja el campo en null', async () => {
    const { service, prisma } = armar();
    await expect(service.guardarWhatsapp('u1', null)).resolves.toEqual({ whatsapp: null });
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { whatsapp: null } });
  });
});
