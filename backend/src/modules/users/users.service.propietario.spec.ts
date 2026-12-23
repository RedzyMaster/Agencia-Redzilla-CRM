import { describe, expect, it, vi } from 'vitest';
import { UsersService } from './users.service.js';

function montar(row: { user: { email: string; name: string } } | null) {
  const prisma = { membership: { findFirst: vi.fn().mockResolvedValue(row) } };
  return { service: new UsersService(prisma as never, {} as never, {} as never, {} as never), prisma };
}

describe('UsersService.propietarioDe', () => {
  it('devuelve el correo y el nombre del propietario activo de esa cuenta', async () => {
    const { service, prisma } = montar({ user: { email: 'dueno@empresa.test', name: 'Laura' } });
    await expect(service.propietarioDe('acc1')).resolves.toEqual({ email: 'dueno@empresa.test', name: 'Laura' });
    expect(prisma.membership.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { accountId: 'acc1', role: 'OWNER', isActive: true } }));
  });

  it('sin propietario activo devuelve null', async () => {
    const { service } = montar(null);
    await expect(service.propietarioDe('acc1')).resolves.toBeNull();
  });
});
