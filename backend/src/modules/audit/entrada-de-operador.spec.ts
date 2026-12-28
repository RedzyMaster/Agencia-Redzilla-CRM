import { describe, expect, it, vi } from 'vitest';
import { anotarEscrituraDeSoporte, operadorEntroConMotivo, sesionDeSoporte } from './entrada-de-operador.js';

const ahora = new Date('2027-01-10T15:00:00.000Z');
const hace = (min: number) => new Date(ahora.getTime() - min * 60_000);
type Fila = { action: string; createdAt: Date };
/** Las anotaciones llegan como las devuelve la base: la más reciente primero. */
const base = (filas: Fila[]) => {
  const findMany = vi.fn(async (_q: unknown) => [...filas].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()));
  return { prisma: { auditLog: { findMany } } as never, findMany };
};

describe('sesionDeSoporte (X5)', () => {
  it('pregunta por ESE operador y ESA cuenta, dentro de las 8 horas exactas de vigencia', async () => {
    const { prisma, findMany } = base([]);
    await sesionDeSoporte(prisma, 'op1', 'a1', ahora);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          action: { in: ['account.entered', 'account.left', 'account.write_granted'] },
          actorId: 'op1',
          entity: 'Account',
          entityId: 'a1',
          createdAt: { gte: new Date(ahora.getTime() - 8 * 60 * 60 * 1000) },
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
  });

  it('sin entrada anotada no hay sesión', async () => {
    expect(await sesionDeSoporte(base([]).prisma, 'op1', 'a1', ahora)).toEqual({ vigente: false, venceEl: null, escribeHasta: null });
  });

  it('con la entrada anotada hay sesión en solo lectura, y vence 8 horas después de entrar', async () => {
    const s = await sesionDeSoporte(base([{ action: 'account.entered', createdAt: hace(60) }]).prisma, 'op1', 'a1', ahora);
    expect(s).toEqual({ vigente: true, venceEl: new Date(hace(60).getTime() + 8 * 60 * 60 * 1000), escribeHasta: null });
  });

  it('después de «Salir» la entrada ya no vale', async () => {
    const s = await sesionDeSoporte(base([{ action: 'account.entered', createdAt: hace(60) }, { action: 'account.left', createdAt: hace(5) }]).prisma, 'op1', 'a1', ahora);
    expect(s.vigente).toBe(false);
    expect(s.escribeHasta).toBeNull();
  });

  it('una entrada nueva después de salir vuelve a valer', async () => {
    const filas = [{ action: 'account.entered', createdAt: hace(60) }, { action: 'account.left', createdAt: hace(30) }, { action: 'account.entered', createdAt: hace(5) }];
    expect((await sesionDeSoporte(base(filas).prisma, 'op1', 'a1', ahora)).vigente).toBe(true);
  });

  it('el permiso de escritura vale 30 minutos desde que se pidió', async () => {
    const filas = [{ action: 'account.entered', createdAt: hace(60) }, { action: 'account.write_granted', createdAt: hace(10) }];
    expect((await sesionDeSoporte(base(filas).prisma, 'op1', 'a1', ahora)).escribeHasta).toEqual(new Date(hace(10).getTime() + 30 * 60_000));
  });

  it('con dos permisos tras la misma entrada vale el más reciente: renovar el permiso sí alarga la escritura', async () => {
    const filas = [{ action: 'account.entered', createdAt: hace(60) }, { action: 'account.write_granted', createdAt: hace(45) }, { action: 'account.write_granted', createdAt: hace(5) }];
    expect((await sesionDeSoporte(base(filas).prisma, 'op1', 'a1', ahora)).escribeHasta).toEqual(new Date(hace(5).getTime() + 30 * 60_000));
  });

  it('pide suficientes anotaciones para no perder la entrada detrás de varios permisos', async () => {
    const { prisma, findMany } = base([]);
    await sesionDeSoporte(prisma, 'op1', 'a1', ahora);
    expect((findMany.mock.calls[0]![0] as { take: number }).take).toBeGreaterThanOrEqual(100);
  });

  it('pasados los 30 minutos vuelve a solo lectura (el minuto 30 exacto ya no escribe)', async () => {
    const filas = (min: number) => [{ action: 'account.entered', createdAt: hace(120) }, { action: 'account.write_granted', createdAt: hace(min) }];
    expect((await sesionDeSoporte(base(filas(30)).prisma, 'op1', 'a1', ahora)).escribeHasta).toBeNull();
    expect((await sesionDeSoporte(base(filas(29)).prisma, 'op1', 'a1', ahora)).escribeHasta).not.toBeNull();
  });

  it('un permiso pedido antes de la entrada vigente no se hereda: la entrada nueva empieza en solo lectura', async () => {
    const filas = [{ action: 'account.entered', createdAt: hace(40) }, { action: 'account.write_granted', createdAt: hace(10) }, { action: 'account.entered', createdAt: hace(5) }];
    const s = await sesionDeSoporte(base(filas).prisma, 'op1', 'a1', ahora);
    expect(s.vigente).toBe(true);
    expect(s.escribeHasta).toBeNull();
  });

  it('el permiso nunca dura más que la entrada', async () => {
    const entro = hace(8 * 60 - 10); // a la entrada le quedan 10 minutos
    const s = await sesionDeSoporte(base([{ action: 'account.entered', createdAt: entro }, { action: 'account.write_granted', createdAt: hace(1) }]).prisma, 'op1', 'a1', ahora);
    expect(s.escribeHasta).toEqual(s.venceEl);
  });

  it('un permiso sin entrada vigente no vale nada', async () => {
    const s = await sesionDeSoporte(base([{ action: 'account.write_granted', createdAt: hace(1) }]).prisma, 'op1', 'a1', ahora);
    expect(s).toEqual({ vigente: false, venceEl: null, escribeHasta: null });
  });
});

describe('operadorEntroConMotivo (G3)', () => {
  it('es verdadero con la entrada vigente y falso sin ella o después de salir', async () => {
    expect(await operadorEntroConMotivo(base([{ action: 'account.entered', createdAt: hace(1) }]).prisma, 'op1', 'a1', ahora)).toBe(true);
    expect(await operadorEntroConMotivo(base([]).prisma, 'op1', 'a1', ahora)).toBe(false);
    expect(await operadorEntroConMotivo(base([{ action: 'account.entered', createdAt: hace(9) }, { action: 'account.left', createdAt: hace(1) }]).prisma, 'op1', 'a1', ahora)).toBe(false);
  });
});

describe('anotarEscrituraDeSoporte (X5)', () => {
  it('anota quién escribió, en qué cuenta y qué, como acción del equipo (sin accountId)', async () => {
    const create = vi.fn(async (_q: unknown) => undefined);
    await anotarEscrituraDeSoporte({ auditLog: { create } } as never, 'op1', 'a1', 'POST', '/api/contacts');
    expect(create).toHaveBeenCalledWith({
      data: { accountId: null, actorId: 'op1', action: 'account.support_write', entity: 'Account', entityId: 'a1', diff: { metodo: 'POST', ruta: '/api/contacts' }, actorKind: 'PLATFORM' },
    });
  });
});
