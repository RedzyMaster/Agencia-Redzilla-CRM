import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { TenantContext } from '../context/tenant-context.js';
import { LECTURA_DE_SOPORTE } from '../decorators/auth.decorators.js';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { AccountGuard } from './account.guard.js';

type Fila = { action: string; createdAt: Date };
const hace = (min: number) => new Date(Date.now() - min * 60_000);
const ENTRO: Fila = { action: 'account.entered', createdAt: hace(20) };
const PERMISO: Fila = { action: 'account.write_granted', createdAt: hace(5) };

/** G3 y X5 · El operador que no es miembro entra solo con el motivo anotado, y en la cuenta de otro lee todo pero no escribe sin permiso. */
function montar(opts: { esMiembro?: boolean; esOperador?: boolean; delEquipo?: boolean; deLaAgencia?: boolean; filas?: Fila[]; metodo?: string; lecturaDeSoporte?: boolean; url?: string }) {
  const reflector = { getAllAndOverride: vi.fn((clave: string) => (clave === LECTURA_DE_SOPORTE && opts.lecturaDeSoporte ? true : undefined)) } as unknown as Reflector;
  // La misma consulta sirve para «¿existe la cuenta?» (operador) y «¿es de su agencia?» (quien no lleva poderes de operador).
  const count = vi.fn(async () => (opts.esOperador === false ? (opts.deLaAgencia ? 1 : 0) : 1));
  const prisma = {
    membership: { findUnique: vi.fn(async () => (opts.esMiembro ? { role: 'OWNER', isActive: true, account: { status: 'ACTIVE' } } : null)) },
    account: { count, findUnique: vi.fn(async () => ({ planVenceEl: null })) },
    auditLog: {
      findMany: vi.fn(async (_q: unknown) => [...(opts.filas ?? [])].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())),
      create: vi.fn(async (_q: unknown) => undefined),
    },
  };
  const req = { user: { id: 'op1', isPlatformAdmin: opts.esOperador ?? true, esDelEquipoDeLaPlataforma: opts.delEquipo ?? opts.esOperador ?? true }, headers: { 'x-account-id': 'a1' }, method: opts.metodo, originalUrl: opts.url ?? '/api/contacts?x=1' };
  const ctx = { switchToHttp: () => ({ getRequest: () => req }), getHandler: () => 'h', getClass: () => 'c' } as unknown as ExecutionContext;
  return { guard: new AccountGuard(reflector, prisma as never), ctx, prisma };
}
const pasar = (m: ReturnType<typeof montar>) => TenantContext.open(() => m.guard.canActivate(m.ctx)).catch((e: unknown) => e);

describe('AccountGuard · entrar a una cuenta con motivo (G3)', () => {
  it('el operador sin motivo anotado se rechaza con ENTRADA_SIN_MOTIVO', async () => {
    const error = await pasar(montar({ filas: [] }));
    expect(error).toBeInstanceOf(ForbiddenException);
    expect((error as ForbiddenException).getResponse()).toMatchObject({ code: 'ENTRADA_SIN_MOTIVO' });
  });

  it('pregunta por ESE operador y ESA cuenta, no por otra entrada', async () => {
    const m = montar({ filas: [ENTRO] });
    await pasar(m);
    expect(m.prisma.auditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ actorId: 'op1', entity: 'Account', entityId: 'a1' }) }));
  });

  it('una cuenta que no existe da «sin acceso», no pide motivo', async () => {
    const m = montar({ filas: [] });
    m.prisma.account.count.mockResolvedValue(0);
    expect(((await pasar(m)) as ForbiddenException).message).toMatch(/No tienes acceso/);
  });

  it('el operador con la entrada anotada ve la cuenta completa (como propietario) en sesión de soporte de solo lectura', async () => {
    const { guard, ctx } = montar({ filas: [ENTRO] });
    await TenantContext.open(async () => {
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
      expect(TenantContext.current().role).toBe('OWNER');
      expect(TenantContext.current().soporte).toEqual({ escritura: false });
    });
  });

  it('el operador que salió ya no entra con la misma anotación', async () => {
    const error = await pasar(montar({ filas: [ENTRO, { action: 'account.left', createdAt: hace(1) }] }));
    expect((error as ForbiddenException).getResponse()).toMatchObject({ code: 'ENTRADA_SIN_MOTIVO' });
  });

  it('el operador que es miembro de su propia cuenta pasa sin motivo, escribe y no es sesión de soporte', async () => {
    const { guard, ctx, prisma } = montar({ esMiembro: true, filas: [], metodo: 'POST' });
    await TenantContext.open(async () => {
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
      expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
      expect(prisma.auditLog.create).not.toHaveBeenCalled();
      expect(TenantContext.current().soporte).toBeUndefined();
    });
  });

  it('quien no es operador ni miembro sigue sin entrar (otra cuenta no pasa)', async () => {
    const error = await pasar(montar({ esOperador: false, filas: [ENTRO, PERMISO] }));
    expect(error).toBeInstanceOf(ForbiddenException);
    expect((error as ForbiddenException).message).toMatch(/No tienes acceso/);
  });
});

/** Todos los archivos de código (sin pruebas) bajo una carpeta. */
function archivos(carpeta: string): string[] {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? archivos(join(carpeta, e.name)) : e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') ? [join(carpeta, e.name)] : []));
}

describe('rutas marcadas como lectura de soporte (X5)', () => {
  it('solo están marcadas la vista previa de una difusión y quitar el propio dispositivo: marcar otra deja escribir al operador sin permiso ni anotación', () => {
    const marcadas = archivos(join(import.meta.dirname, '..', '..', 'modules')).flatMap((ruta) => {
      const lineas = readFileSync(ruta, 'utf8').split(/\r?\n/);
      return lineas.flatMap((l, i) => (l.includes('@LecturaDeSoporte()') ? [`${ruta.replaceAll('\\', '/').split('/modules/')[1]} → ${lineas.slice(i, i + 4).find((x) => /@(Post|Put|Patch|Delete)\(/.test(x))?.trim()}`] : []));
    });
    expect(marcadas.sort((a, b) => a.localeCompare(b))).toEqual(["broadcasts/broadcasts.controller.ts → @Post('preview')", "notifications/push.controller.ts → @Delete('subscriptions')"]);
  });
});

describe('AccountGuard · la puerta de agencia no es para el equipo de la plataforma (X5)', () => {
  it('un administrador de agencia que no es del equipo entra a las cuentas de su agencia como ADMIN y escribe, como siempre', async () => {
    const m = montar({ esOperador: false, deLaAgencia: true, metodo: 'POST' });
    await TenantContext.open(async () => {
      await expect(m.guard.canActivate(m.ctx)).resolves.toBe(true);
      expect(TenantContext.current()).toMatchObject({ role: 'ADMIN', isPlatformAdmin: false });
      expect(TenantContext.current().soporte).toBeUndefined();
    });
  });

  it.each(['GET', 'POST'])('quien es del equipo, con una sesión sin poderes de operador, no entra por su membresía de agencia (%s)', async (metodo) => {
    const m = montar({ esOperador: false, delEquipo: true, deLaAgencia: true, metodo });
    const error = await pasar(m);
    expect(error).toBeInstanceOf(ForbiddenException);
    expect((error as ForbiddenException).message).toMatch(/usa el administrador e indica el motivo/);
    // Ni siquiera se pregunta por la agencia: no hay forma de que esa puerta le abra.
    expect(m.prisma.account.count).not.toHaveBeenCalled();
    expect(m.prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('quien es del equipo sigue entrando a una cuenta de la que es miembro directo (la suya), aunque la sesión no lleve poderes', async () => {
    const m = montar({ esOperador: false, delEquipo: true, esMiembro: true, metodo: 'POST' });
    expect(await pasar(m)).toBe(true);
  });

  it('con poderes de operador y miembro de la agencia, entra solo con motivo y en solo lectura: la agencia no le da escritura', async () => {
    const sinMotivo = await pasar(montar({ deLaAgencia: true, filas: [] }));
    expect((sinMotivo as ForbiddenException).getResponse()).toMatchObject({ code: 'ENTRADA_SIN_MOTIVO' });
    const escribe = await pasar(montar({ deLaAgencia: true, filas: [ENTRO], metodo: 'POST' }));
    expect((escribe as ForbiddenException).getResponse()).toMatchObject({ code: 'SOPORTE_SOLO_LECTURA' });
  });
});

describe('AccountGuard · sesión de soporte en solo lectura (X5)', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'post'])('sin permiso, %s se rechaza con SOPORTE_SOLO_LECTURA y no se anota nada', async (metodo) => {
    const m = montar({ filas: [ENTRO], metodo });
    const error = await pasar(m);
    expect(error).toBeInstanceOf(ForbiddenException);
    expect((error as ForbiddenException).getResponse()).toMatchObject({ code: 'SOPORTE_SOLO_LECTURA' });
    expect(m.prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it.each(['GET', 'HEAD', 'OPTIONS'])('sin permiso, %s pasa y no se anota como escritura', async (metodo) => {
    const m = montar({ filas: [ENTRO], metodo });
    expect(await pasar(m)).toBe(true);
    expect(m.prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('una ruta marcada como lectura de soporte (vista previa por POST) pasa sin permiso', async () => {
    const m = montar({ filas: [ENTRO], metodo: 'POST', lecturaDeSoporte: true });
    expect(await pasar(m)).toBe(true);
    expect(m.prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('con el permiso vigente la escritura pasa y queda anotada con quién, cuenta, método y ruta sin la consulta', async () => {
    const m = montar({ filas: [ENTRO, PERMISO], metodo: 'DELETE', url: '/api/contacts/c1?forzar=1' });
    await TenantContext.open(async () => {
      await expect(m.guard.canActivate(m.ctx)).resolves.toBe(true);
      expect(TenantContext.current().soporte).toEqual({ escritura: true });
    });
    expect(m.prisma.auditLog.create).toHaveBeenCalledTimes(1);
    expect(m.prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ actorId: 'op1', action: 'account.support_write', entityId: 'a1', diff: { metodo: 'DELETE', ruta: '/api/contacts/c1' }, actorKind: 'PLATFORM' }),
    });
  });

  it('con el permiso vigente, leer no se anota como escritura', async () => {
    const m = montar({ filas: [ENTRO, PERMISO], metodo: 'GET' });
    expect(await pasar(m)).toBe(true);
    expect(m.prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('con el permiso caducado vuelve a solo lectura', async () => {
    const m = montar({ filas: [{ action: 'account.entered', createdAt: hace(90) }, { action: 'account.write_granted', createdAt: hace(31) }], metodo: 'POST' });
    expect(((await pasar(m)) as ForbiddenException).getResponse()).toMatchObject({ code: 'SOPORTE_SOLO_LECTURA' });
  });

  it('si la escritura no se puede anotar, no pasa', async () => {
    const m = montar({ filas: [ENTRO, PERMISO], metodo: 'POST' });
    m.prisma.auditLog.create.mockRejectedValue(new Error('sin base'));
    expect(await pasar(m)).toBeInstanceOf(Error);
  });
});
