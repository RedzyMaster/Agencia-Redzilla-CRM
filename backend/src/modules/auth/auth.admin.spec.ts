import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../config/env.js', () => ({ env: () => ({ JWT_ACCESS_SECRET: 'x'.repeat(32), PASSWORD_LOGIN: true }) }));
const { AuthService } = await import('./auth.service.js');

/** X3 · El ingreso del administrador solo abre para operadores y anota su propia audiencia. */
function montar(opts: { operador: boolean; claveBuena?: boolean; sinSegundoFactor?: boolean; llave?: { audience: string; userId?: string; revokedAt?: Date | null } | null }) {
  const usuario = { id: 'u1', email: 'op@redzy.co', passwordHash: 'h', failedLoginAttempts: 0, lockedUntil: null, isPlatformAdmin: opts.operador, totpActivadoAt: opts.sinSegundoFactor ? null : new Date() };
  const prisma = {
    user: { findUnique: vi.fn(async () => usuario), findMany: vi.fn(async () => []), update: vi.fn(async () => usuario) },
    refreshToken: {
      create: vi.fn(async () => ({})),
      findUnique: vi.fn(async () => (opts.llave ? { id: 'r1', userId: 'u1', revokedAt: null, expiresAt: new Date(Date.now() + 1e6), ...opts.llave } : null)),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
  };
  const jwt = { signAsync: vi.fn(async (_p: unknown) => 'jwt') };
  const crypto = { randomToken: () => 'tok', sha256: (s: string) => `h:${s}` };
  const passwords = { verify: vi.fn(async () => opts.claveBuena ?? true) };
  const servicio = new AuthService(prisma as never, jwt as never, crypto as never, passwords as never, undefined, { getAll: vi.fn() } as never);
  const yo = vi.spyOn(servicio, 'me').mockResolvedValue({ id: 'u1' } as never);
  return { servicio, prisma, jwt, yo };
}

describe('AuthService · ingreso del administrador (X3)', () => {
  it('X7 · la clave buena sola no abre sesión: solo dice quién es', async () => {
    const { servicio, jwt, prisma } = montar({ operador: true });
    await expect(servicio.comprobarOperador({ email: 'op@redzy.co', password: 'una-clave-larga' })).resolves.toBe('u1');
    expect(jwt.signAsync).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('X7 · sin segundo factor activado la llave de administrador no renueva', async () => {
    const { servicio } = montar({ operador: true, sinSegundoFactor: true, llave: { audience: 'admin' } });
    await expect(servicio.refreshAdmin('x')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('tras el código, la sesión sale con audiencia admin y su llave queda anotada como admin', async () => {
    const { servicio, jwt, prisma } = montar({ operador: true });
    await servicio.abrirSesionAdmin('u1');
    expect((jwt.signAsync.mock.calls[0] as unknown[])[0]).toMatchObject({ sub: 'u1', aud: 'admin' });
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({ data: expect.objectContaining({ audience: 'admin' }) });
  });

  it('un cliente con la clave BUENA no entra y recibe el mismo mensaje que con la clave mala', async () => {
    const bueno = montar({ operador: false, claveBuena: true });
    const malo = montar({ operador: false, claveBuena: false });
    const a = await bueno.servicio.comprobarOperador({ email: 'c@x.co', password: 'x' }).catch((e: unknown) => e);
    const b = await malo.servicio.comprobarOperador({ email: 'c@x.co', password: 'x' }).catch((e: unknown) => e);
    expect(a).toBeInstanceOf(UnauthorizedException);
    expect((a as Error).message).toBe((b as Error).message);
    expect(bueno.prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('el ingreso de clientes sigue emitiendo audiencia cliente', async () => {
    const { servicio, jwt } = montar({ operador: false });
    await servicio.login({ email: 'c@x.co', password: 'x' });
    expect((jwt.signAsync.mock.calls[0] as unknown[])[0]).toMatchObject({ aud: 'cliente' });
  });

  it('una llave de renovación de administrador no se canjea en la app de clientes, ni al revés', async () => {
    const deAdmin = montar({ operador: true, llave: { audience: 'admin' } });
    await expect(deAdmin.servicio.refresh('x')).rejects.toBeInstanceOf(UnauthorizedException);
    const deCliente = montar({ operador: true, llave: { audience: 'cliente' } });
    await expect(deCliente.servicio.refreshAdmin('x')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('la renovación de administrador con su propia llave funciona', async () => {
    const { servicio, jwt } = montar({ operador: true, llave: { audience: 'admin' } });
    await servicio.refreshAdmin('x');
    expect((jwt.signAsync.mock.calls[0] as unknown[])[0]).toMatchObject({ aud: 'admin' });
  });

  it('si la persona dejó de ser operador, su llave de administrador ya no renueva', async () => {
    const { servicio } = montar({ operador: false, llave: { audience: 'admin' } });
    await expect(servicio.refreshAdmin('x')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('un reintento legítimo (llave gastada hace segundos) renueva con la MISMA audiencia', async () => {
    const { servicio, jwt, prisma } = montar({ operador: true, llave: { audience: 'admin', revokedAt: new Date(Date.now() - 10_000) } });
    await servicio.refreshAdmin('x');
    expect((jwt.signAsync.mock.calls[0] as unknown[])[0]).toMatchObject({ aud: 'admin' });
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({ data: expect.objectContaining({ audience: 'admin' }) });
  });

  it('reusar una llave de administrador vieja cierra solo las del administrador, no las de cliente', async () => {
    const { servicio, prisma } = montar({ operador: true, llave: { audience: 'admin', revokedAt: new Date(Date.now() - 120_000) } });
    await expect(servicio.refreshAdmin('x')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({ where: { userId: 'u1', audience: 'admin', revokedAt: null }, data: { revokedAt: expect.any(Date) } });
  });

  it('la llave del administrador dura 7 días y la de clientes 30', async () => {
    const dias = (ms: number) => Math.round(ms / 86_400_000);
    const a = montar({ operador: true });
    await a.servicio.abrirSesionAdmin('u1');
    const dataA = (a.prisma.refreshToken.create.mock.calls[0] as unknown as [{ data: { expiresAt: Date } }])[0].data;
    expect(dias(dataA.expiresAt.getTime() - Date.now())).toBe(7);
    const c = montar({ operador: false });
    await c.servicio.login({ email: 'c@x.co', password: 'x' });
    const dataC = (c.prisma.refreshToken.create.mock.calls[0] as unknown as [{ data: { expiresAt: Date } }])[0].data;
    expect(dias(dataC.expiresAt.getTime() - Date.now())).toBe(30);
  });
});
