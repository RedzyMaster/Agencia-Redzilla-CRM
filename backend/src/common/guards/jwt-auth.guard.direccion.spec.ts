import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC, PERSONA_PROPIA, PLATFORM_ADMIN, ROLES, SESION_ADMIN } from '../decorators/auth.decorators.js';

const config = { JWT_ACCESS_SECRET: 'x'.repeat(32), ADMIN_AUDIENCE_ENFORCED: true, NODE_ENV: 'production' };
vi.mock('../../config/env.js', () => ({ env: () => config }));

const { JwtAuthGuard } = await import('./jwt-auth.guard.js');

const CLIENTES = 'redzy.ejemplo.test';
const ADMIN = `admin.${CLIENTES}`;
const SOLO_EN_SU_DIRECCION = 'La sesión del administrador solo vale en su dirección';
const SOLO_DEL_ADMIN = 'Esta dirección es solo del administrador de la plataforma';
/** Así llega a la API, en producción, una petición que dio un rodeo por la web: otro `Host` y el original reenviado. */
const INTERNO = 'redzilla-backend:4000';

type Marcas = Partial<Record<string, unknown>>;

/** X6 · Cada sesión en su dirección: la del administrador solo vale en admin.<dominio> y la de clientes no vale allí. */
async function intentar(o: { aud?: 'admin' | 'cliente' | null; host: string; reenviado?: string; marcas?: Marcas; sinToken?: boolean; esOperador?: boolean }) {
  const jwt = new JwtService({});
  const payload: Record<string, unknown> = { sub: 'u1' };
  if (o.aud) payload.aud = o.aud;
  const token = await jwt.signAsync(payload, { secret: config.JWT_ACCESS_SECRET, expiresIn: 60 });
  const marcas = o.marcas ?? {};
  const reflector = { getAllAndOverride: vi.fn((clave: string) => marcas[clave]) } as unknown as Reflector;
  buscarUsuario = vi.fn(async () => ({ id: 'u1', email: 'a@b.co', name: 'A', isPlatformAdmin: o.esOperador ?? true, lockedUntil: null, totpActivadoAt: new Date() }));
  const headers: Record<string, string> = { host: o.host };
  if (!o.sinToken) headers.authorization = `Bearer ${token}`;
  if (o.reenviado) headers['x-forwarded-host'] = o.reenviado;
  const req = { headers };
  const ctx = { switchToHttp: () => ({ getRequest: () => req }), getHandler: () => 'h', getClass: () => 'c' } as unknown as ExecutionContext;
  return new JwtAuthGuard(reflector, jwt, { user: { findUnique: buscarUsuario } } as never).canActivate(ctx).then(() => true as const, (e: unknown) => e);
}
let buscarUsuario: ReturnType<typeof vi.fn>;

const RUTAS: [string, Marcas][] = [
  ['de operador', { [PLATFORM_ADMIN]: true }],
  ['de la propia sesión del administrador', { [SESION_ADMIN]: true }],
  ['de una cuenta (sesión de soporte)', { [ROLES]: [] }],
  ['de la persona', { [PERSONA_PROPIA]: true }],
];

describe('JwtAuthGuard · cada sesión en su dirección (X6)', () => {
  beforeEach(() => {
    config.ADMIN_AUDIENCE_ENFORCED = true;
    config.NODE_ENV = 'production';
  });

  for (const [nombre, marcas] of RUTAS) {
    it(`la sesión del administrador no vale en la dirección de clientes: ruta ${nombre}`, async () => {
      const fuera = await intentar({ aud: 'admin', host: CLIENTES, marcas });
      expect(fuera).toBeInstanceOf(ForbiddenException);
      expect((fuera as ForbiddenException).message).toBe(SOLO_EN_SU_DIRECCION);
      // Se rechaza por la dirección, sin llegar a consultar a la persona.
      expect(buscarUsuario).not.toHaveBeenCalled();
      expect(await intentar({ aud: 'admin', host: ADMIN, marcas })).toBe(true);
    });
  }

  // Cualquier ruta: las de una cuenta, las de la persona, las del operador y las que no llevan ninguna marca.
  for (const [nombre, marcas] of [...RUTAS, ['sin ninguna marca', {}] as [string, Marcas], ['de una cuenta con rol', { [ROLES]: ['OWNER'] }] as [string, Marcas]]) {
    it(`la sesión de clientes no vale en la dirección del administrador: ruta ${nombre}`, async () => {
      for (const aud of ['cliente', null] as const) {
        for (const esOperador of [true, false]) {
          const dentro = await intentar({ aud, host: ADMIN, esOperador, marcas });
          expect(dentro).toBeInstanceOf(ForbiddenException);
          expect((dentro as ForbiddenException).message).toBe(SOLO_DEL_ADMIN);
          expect(buscarUsuario).not.toHaveBeenCalled();
        }
      }
    });
  }

  it('la sesión de clientes sigue valiendo en la dirección de clientes', async () => {
    expect(await intentar({ aud: 'cliente', host: CLIENTES, esOperador: false, marcas: { [ROLES]: ['OWNER'] } })).toBe(true);
    expect(await intentar({ aud: 'cliente', host: CLIENTES, esOperador: false, marcas: { [PERSONA_PROPIA]: true } })).toBe(true);
    expect(await intentar({ aud: null, host: CLIENTES, esOperador: false, marcas: { [ROLES]: ['OWNER'] } })).toBe(true);
  });

  it('en producción X-Forwarded-Host no abre nada del administrador en la dirección de clientes', async () => {
    for (const [, marcas] of RUTAS) {
      const fuera = await intentar({ aud: 'admin', host: CLIENTES, reenviado: ADMIN, marcas });
      expect(fuera).toBeInstanceOf(ForbiddenException);
      expect((fuera as ForbiddenException).message).toBe(SOLO_EN_SU_DIRECCION);
    }
  });

  it('el rodeo por la web (Host interno y la dirección del administrador reenviada) no deja pasar ninguna de las dos sesiones', async () => {
    // En producción, admin.<dominio>/API/… no va directo a la API: pasa por la web, que cambia el Host y reenvía el original.
    for (const [, marcas] of [...RUTAS, ['', {}] as [string, Marcas]]) {
      const cliente = await intentar({ aud: 'cliente', host: INTERNO, reenviado: ADMIN, esOperador: false, marcas });
      expect(cliente).toBeInstanceOf(ForbiddenException);
      expect((cliente as ForbiddenException).message).toBe(SOLO_DEL_ADMIN);
      const admin = await intentar({ aud: 'admin', host: INTERNO, reenviado: ADMIN, marcas });
      expect(admin).toBeInstanceOf(ForbiddenException);
      expect((admin as ForbiddenException).message).toBe(SOLO_EN_SU_DIRECCION);
    }
    // Basta con que uno de los dos nombres sea el del administrador para cerrar lo de clientes.
    expect(await intentar({ aud: 'cliente', host: CLIENTES, reenviado: ADMIN, esOperador: false, marcas: { [ROLES]: ['OWNER'] } })).toBeInstanceOf(ForbiddenException);
    // Y al revés: en la propia dirección del administrador, que lo reenviado diga «clientes» no deja pasar a un cliente.
    expect(await intentar({ aud: 'cliente', host: ADMIN, reenviado: CLIENTES, esOperador: false, marcas: { [ROLES]: ['OWNER'] } })).toBeInstanceOf(ForbiddenException);
    expect(await intentar({ aud: 'admin', host: ADMIN, reenviado: CLIENTES, marcas: { [PLATFORM_ADMIN]: true } })).toBe(true);
    // El mismo rodeo en la dirección de clientes no cambia nada para un cliente.
    expect(await intentar({ aud: 'cliente', host: INTERNO, reenviado: CLIENTES, esOperador: false, marcas: { [ROLES]: ['OWNER'] } })).toBe(true);
  });

  it('fuera de producción la dirección llega reenviada por la web', async () => {
    config.NODE_ENV = 'development';
    expect(await intentar({ aud: 'admin', host: 'localhost:4338', reenviado: 'admin.localhost:3338', marcas: { [PLATFORM_ADMIN]: true } })).toBe(true);
    expect(await intentar({ aud: 'admin', host: 'localhost:4338', reenviado: 'localhost:3338', marcas: { [PLATFORM_ADMIN]: true } })).toBeInstanceOf(ForbiddenException);
  });

  it('sin sesión sigue siendo 401 en las dos direcciones, y una ruta pública no pide nada', async () => {
    for (const host of [CLIENTES, ADMIN]) {
      expect(await intentar({ sinToken: true, host, marcas: { [PLATFORM_ADMIN]: true } })).toBeInstanceOf(UnauthorizedException);
      expect(await intentar({ sinToken: true, host, marcas: { [IS_PUBLIC]: true } })).toBe(true);
    }
  });

  describe('con el interruptor apagado (vuelta atrás)', () => {
    beforeEach(() => {
      config.ADMIN_AUDIENCE_ENFORCED = false;
    });

    it('las dos sesiones valen en las dos direcciones, como antes', async () => {
      expect(await intentar({ aud: 'admin', host: CLIENTES, marcas: { [PLATFORM_ADMIN]: true } })).toBe(true);
      expect(await intentar({ aud: 'admin', host: CLIENTES, marcas: { [ROLES]: [] } })).toBe(true);
      expect(await intentar({ aud: 'cliente', host: ADMIN, esOperador: false, marcas: { [ROLES]: ['OWNER'] } })).toBe(true);
      expect(await intentar({ aud: 'cliente', host: ADMIN, esOperador: true, marcas: { [PLATFORM_ADMIN]: true } })).toBe(true);
    });
  });
});
