import 'reflect-metadata';
import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

const config = { ADMIN_LOGIN_PER_MINUTE: 5 };
vi.mock('../../config/env.js', () => ({ env: () => config }));
const { AdminAuthController } = await import('./admin-auth.controller.js');
const { IS_PUBLIC, SESION_ADMIN } = await import('../../common/decorators/auth.decorators.js');

/** X3 · El ingreso del administrador tiene su propio límite de intentos, más estricto que el de clientes (10 por minuto). */
describe('AdminAuthController', () => {
  it('limita el ingreso a 5 intentos por minuto por defecto y es público (no tiene sesión aún)', async () => {
    const limite = Reflect.getMetadata('THROTTLER:LIMITdefault', AdminAuthController.prototype.login) as (c: ExecutionContext) => number;
    expect(await limite({} as ExecutionContext)).toBe(5);
    expect(Reflect.getMetadata('THROTTLER:TTLdefault', AdminAuthController.prototype.login)).toBe(60_000);
    expect(Reflect.getMetadata(IS_PUBLIC, AdminAuthController.prototype.login)).toBe(true);
  });

  it('el límite se puede subir solo por configuración (pruebas)', async () => {
    config.ADMIN_LOGIN_PER_MINUTE = 100;
    const limite = Reflect.getMetadata('THROTTLER:LIMITdefault', AdminAuthController.prototype.login) as (c: ExecutionContext) => number;
    expect(await limite({} as ExecutionContext)).toBe(100);
  });

  it('«me» solo responde a la sesión de administrador', () => {
    expect(Reflect.getMetadata(SESION_ADMIN, AdminAuthController.prototype.me)).toBe(true);
  });
});
