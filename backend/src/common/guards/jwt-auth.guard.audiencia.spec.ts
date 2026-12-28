import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC, PERSONA_PROPIA, PLATFORM_ADMIN, ROLES, SESION_ADMIN } from '../decorators/auth.decorators.js';

const config = { JWT_ACCESS_SECRET: 'x'.repeat(32), ADMIN_AUDIENCE_ENFORCED: true };
vi.mock('../../config/env.js', () => ({ env: () => config }));

const { JwtAuthGuard } = await import('./jwt-auth.guard.js');

type Marcas = Partial<Record<string, unknown>>;

/** X3 · Las tres barreras: sin sesión, cliente en rutas de operador y sesión de operador en rutas de clientes. */
async function intentar(opts: { aud?: 'admin' | 'cliente' | null; esOperador?: boolean; marcas?: Marcas; sinToken?: boolean; sinSegundoFactor?: boolean }) {
  const jwt = new JwtService({});
  const payload: Record<string, unknown> = { sub: 'u1' };
  if (opts.aud) payload.aud = opts.aud;
  const token = await jwt.signAsync(payload, { secret: config.JWT_ACCESS_SECRET, expiresIn: 60 });
  const marcas = opts.marcas ?? {};
  const reflector = { getAllAndOverride: vi.fn((clave: string) => marcas[clave]) } as unknown as Reflector;
  const prisma = { user: { findUnique: vi.fn(async () => ({ id: 'u1', email: 'a@b.co', name: 'A', isPlatformAdmin: opts.esOperador ?? false, lockedUntil: null, totpActivadoAt: opts.sinSegundoFactor ? null : new Date() })) } };
  // X6 · Con el interruptor encendido cada sesión llega por su dirección: la del administrador, por admin.<dominio>.
  const host = opts.aud === 'admin' ? 'admin.redzy.test' : 'redzy.test';
  const req: { headers: Record<string, string>; user?: unknown } = { headers: opts.sinToken ? { host } : { host, authorization: `Bearer ${token}` } };
  const ctx = { switchToHttp: () => ({ getRequest: () => req }), getHandler: () => 'h', getClass: () => 'c' } as unknown as ExecutionContext;
  const guard = new JwtAuthGuard(reflector, jwt, prisma as never);
  usuarioDeLaPeticion = () => req.user as { isPlatformAdmin: boolean; esDelEquipoDeLaPlataforma?: boolean } | undefined;
  return guard.canActivate(ctx).then(() => true as const, (e: unknown) => e);
}
let usuarioDeLaPeticion: () => { isPlatformAdmin: boolean; esDelEquipoDeLaPlataforma?: boolean } | undefined;

describe('JwtAuthGuard · audiencia del token (X3)', () => {
  beforeEach(() => {
    config.ADMIN_AUDIENCE_ENFORCED = true;
  });

  it('X7 · un token de administrador sin segundo factor activado no vale', async () => {
    expect(await intentar({ aud: 'admin', esOperador: true, sinSegundoFactor: true, marcas: { [PLATFORM_ADMIN]: true } })).toBeInstanceOf(UnauthorizedException);
  });

  it('X5 · aunque la sesión de clientes no lleve poderes, queda dicho que la persona es del equipo; un cliente nunca lo es', async () => {
    await intentar({ aud: 'cliente', esOperador: true, marcas: { [ROLES]: ['OWNER'] } });
    expect(usuarioDeLaPeticion()).toMatchObject({ isPlatformAdmin: false, esDelEquipoDeLaPlataforma: true });
    await intentar({ aud: 'cliente', esOperador: false, marcas: { [ROLES]: ['OWNER'] } });
    expect(usuarioDeLaPeticion()).toMatchObject({ isPlatformAdmin: false, esDelEquipoDeLaPlataforma: false });
  });

  it('X7 · la sesión de clientes de un operador no lleva poderes de operador cuando la audiencia se exige', async () => {
    expect(await intentar({ aud: 'cliente', esOperador: true, marcas: { [ROLES]: ['OWNER'] } })).toBe(true);
    expect(usuarioDeLaPeticion()?.isPlatformAdmin).toBe(false);
    config.ADMIN_AUDIENCE_ENFORCED = false;
    await intentar({ aud: 'cliente', esOperador: true, marcas: { [ROLES]: ['OWNER'] } });
    expect(usuarioDeLaPeticion()?.isPlatformAdmin).toBe(true);
  });

  it('sin sesión: una ruta de operador responde 401', async () => {
    expect(await intentar({ sinToken: true, marcas: { [PLATFORM_ADMIN]: true } })).toBeInstanceOf(UnauthorizedException);
  });

  it('un cliente con su token no pasa a una ruta de operador (403)', async () => {
    expect(await intentar({ aud: 'cliente', esOperador: false, marcas: { [PLATFORM_ADMIN]: true } })).toBeInstanceOf(ForbiddenException);
  });

  it('un operador con token de CLIENTE tampoco pasa a una ruta de operador cuando la audiencia se exige', async () => {
    expect(await intentar({ aud: 'cliente', esOperador: true, marcas: { [PLATFORM_ADMIN]: true } })).toBeInstanceOf(ForbiddenException);
  });

  it('un token sin audiencia (anterior a X3) cuenta como de cliente', async () => {
    expect(await intentar({ aud: null, esOperador: true, marcas: { [PLATFORM_ADMIN]: true } })).toBeInstanceOf(ForbiddenException);
  });

  it('el operador con token de administrador pasa a su ruta', async () => {
    expect(await intentar({ aud: 'admin', esOperador: true, marcas: { [PLATFORM_ADMIN]: true } })).toBe(true);
  });

  it('un token de administrador de alguien que ya no es operador se rechaza (401)', async () => {
    expect(await intentar({ aud: 'admin', esOperador: false, marcas: { [PLATFORM_ADMIN]: true } })).toBeInstanceOf(UnauthorizedException);
  });

  it('el token de administrador entra a una ruta de cuenta (sesión de soporte)', async () => {
    expect(await intentar({ aud: 'admin', esOperador: true, marcas: { [ROLES]: [] } })).toBe(true);
  });

  it('el token de administrador no sirve en una ruta que no es de operador ni de cuenta (la app de clientes)', async () => {
    expect(await intentar({ aud: 'admin', esOperador: true, marcas: {} })).toBeInstanceOf(ForbiddenException);
  });

  it('una ruta de la persona (bienvenida, tour) la abren ambas sesiones', async () => {
    expect(await intentar({ aud: 'admin', esOperador: true, marcas: { [PERSONA_PROPIA]: true } })).toBe(true);
    expect(await intentar({ aud: 'cliente', esOperador: false, marcas: { [PERSONA_PROPIA]: true } })).toBe(true);
  });

  it('la ruta propia de la sesión de administrador rechaza el token de cliente', async () => {
    expect(await intentar({ aud: 'cliente', esOperador: true, marcas: { [SESION_ADMIN]: true } })).toBeInstanceOf(ForbiddenException);
    expect(await intentar({ aud: 'admin', esOperador: true, marcas: { [SESION_ADMIN]: true } })).toBe(true);
  });

  it('una ruta pública no pide token', async () => {
    expect(await intentar({ sinToken: true, marcas: { [IS_PUBLIC]: true } })).toBe(true);
  });

  describe('con el interruptor apagado (vuelta atrás)', () => {
    beforeEach(() => {
      config.ADMIN_AUDIENCE_ENFORCED = false;
    });

    it('el operador con token de cliente sigue entrando a su ruta como hoy', async () => {
      expect(await intentar({ aud: 'cliente', esOperador: true, marcas: { [PLATFORM_ADMIN]: true } })).toBe(true);
    });

    it('el 403 de quien no es operador se mantiene', async () => {
      expect(await intentar({ aud: 'cliente', esOperador: false, marcas: { [PLATFORM_ADMIN]: true } })).toBeInstanceOf(ForbiddenException);
    });
  });
});
