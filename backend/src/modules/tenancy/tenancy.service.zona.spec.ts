import { ForbiddenException } from '@nestjs/common';
import { TenantContext } from '../../common/context/tenant-context.js';
import { TenancyService } from './tenancy.service.js';

/** La zona horaria con la que se cuenta «hoy»: la de la cuenta en curso, y de ninguna otra. */
function setup(cuenta: { timezone: string } | null) {
  const findUnique = vi.fn(async (_a: Record<string, any>) => cuenta);
  const service = new TenancyService({ account: { findUnique } } as never, {} as never, {} as never, {} as never, {} as never, {} as never);
  return { service, findUnique };
}
const en = <T>(accountId: string, fn: () => Promise<T>) => TenantContext.run({ userId: 'u1', accountId, role: 'ADVISOR', isPlatformAdmin: false }, fn);

describe('zonaHorariaActual', () => {
  it('devuelve la zona guardada de la cuenta del contexto, y pregunta solo por esa cuenta', async () => {
    const { service, findUnique } = setup({ timezone: 'Asia/Tokyo' });
    await expect(en('cuenta-A', () => service.zonaHorariaActual())).resolves.toBe('Asia/Tokyo');
    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(findUnique.mock.calls[0][0]).toEqual({ where: { id: 'cuenta-A' }, select: { timezone: true } });
  });

  it('cada cuenta recibe la suya', async () => {
    const { service, findUnique } = setup({ timezone: 'Europe/Madrid' });
    await en('cuenta-B', () => service.zonaHorariaActual());
    expect(findUnique.mock.calls[0][0].where).toEqual({ id: 'cuenta-B' });
  });

  it('si la cuenta no existe cae a Bogotá', async () => {
    const { service } = setup(null);
    await expect(en('cuenta-A', () => service.zonaHorariaActual())).resolves.toBe('America/Bogota');
  });

  it('sin una cuenta en curso no responde', async () => {
    const { service, findUnique } = setup({ timezone: 'Asia/Tokyo' });
    await expect(service.zonaHorariaActual()).rejects.toThrow(ForbiddenException);
    expect(findUnique).not.toHaveBeenCalled();
  });
});
