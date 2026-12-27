/**
 * P2 · Pasar las cuentas existentes al calendario, contra la base de pruebas: mostrar no escribe, aplicar solo con el código de la
 * tabla vista, cada cambio queda en la auditoría del equipo y revertir devuelve las fechas sin quitarle nada a quien pagó después.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { planVencido } from '../src/modules/tenancy/cuenta-bloqueada.js';
import { ACCION_PASO_AL_CALENDARIO, ACCION_PASO_REVERTIDO, TablaCambioError, aplicarPaso, mostrarPaso, revertirPaso, type BaseDelPaso } from '../src/modules/tenancy/paso-al-calendario.js';

const co = (s: string) => new Date(`${s.replace(' ', 'T')}:00-05:00`);
const AHORA = co('2026-12-22 10:00');
const MARCA = `p2e2e-${Date.now()}`;

describe('Paso de las cuentas existentes al calendario (P2)', () => {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  const db = prisma as unknown as BaseDelPaso;
  let agencyId: string;
  const ids: Record<string, string> = {};

  /** Las fechas de mis cuentas tal como están en la base. */
  const fechas = async () => Object.fromEntries((await prisma.account.findMany({ where: { id: { in: Object.values(ids) } }, select: { id: true, planVenceEl: true } })).map((c) => [Object.keys(ids).find((k) => ids[k] === c.id)!, c.planVenceEl]));
  const anotaciones = (action: string, corrida: string) => prisma.auditLog.findMany({ where: { action, diff: { path: ['corrida'], equals: corrida } } });
  const poner = (clave: string, planVenceEl: Date | null) => prisma.account.update({ where: { id: ids[clave] }, data: { planVenceEl } });

  const INICIAL: Record<string, { plan?: string; planVenceEl: Date | null; internalTeam?: boolean }> = {
    vieja: { planVenceEl: co('2027-01-14 15:30') },
    otraVieja: { planVenceEl: co('2026-12-28 09:00') },
    calendario: { planVenceEl: co('2027-01-06 00:00') },
    prueba: { plan: 'Demo', planVenceEl: co('2026-12-25 09:00') },
    pruebaVencida: { plan: 'Demo', planVenceEl: co('2026-12-01 09:00') },
    bloqueada: { planVenceEl: co('2026-12-10 09:00') },
    sinFecha: { planVenceEl: null },
    interna: { planVenceEl: co('2027-01-14 15:30'), internalTeam: true },
  };

  beforeAll(async () => {
    // Esta prueba aplica el paso a TODAS las cuentas de la base: solo corre contra una base de pruebas.
    const base = new URL(process.env.DATABASE_URL!).pathname;
    if (!/e2e|test|prueba/i.test(base)) throw new Error(`Esta prueba cambia las fechas de todas las cuentas: no corre contra «${base}», que no parece una base de pruebas.`);
    const agencia = await prisma.agency.create({ data: { name: `Agencia ${MARCA}`, slug: MARCA } });
    agencyId = agencia.id;
    for (const [clave, datos] of Object.entries(INICIAL)) {
      const c = await prisma.account.create({ data: { agencyId, name: `${MARCA} ${clave}`, slug: `${MARCA}-${clave.toLowerCase()}`, ...datos } });
      ids[clave] = c.id;
    }
  });

  beforeEach(async () => {
    for (const [clave, datos] of Object.entries(INICIAL)) await poner(clave, datos.planVenceEl);
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { entityId: { in: Object.values(ids) } } });
    await prisma.account.deleteMany({ where: { agencyId } });
    await prisma.agency.delete({ where: { id: agencyId } });
    await prisma.$disconnect();
  });

  it('mostrar arma la tabla de todas las cuentas y no escribe nada', async () => {
    const antes = await fechas();
    const auditoria = await prisma.auditLog.count();
    const { filas, codigo, cambian } = await mostrarPaso(db, AHORA);

    const mia = (clave: string) => filas.find((f) => f.id === ids[clave])!;
    expect(mia('vieja')).toMatchObject({ motivo: 'SE_ALARGA', nueva: co('2027-02-06 00:00') });
    expect(mia('otraVieja')).toMatchObject({ motivo: 'SE_ALARGA', nueva: co('2027-01-06 00:00') });
    expect(mia('calendario').motivo).toBe('YA_EN_CALENDARIO');
    expect(mia('prueba').motivo).toBe('EN_PRUEBA');
    expect(mia('pruebaVencida').motivo).toBe('PRUEBA_VENCIDA');
    expect(mia('bloqueada').motivo).toBe('YA_BLOQUEADA');
    expect(mia('sinFecha').motivo).toBe('SIN_FECHA');
    expect(mia('interna').motivo).toBe('INTERNA');
    expect(filas).toHaveLength(await prisma.account.count());
    expect(cambian).toBeGreaterThanOrEqual(2);
    expect(codigo).toMatch(/^[0-9A-F]{10}$/);

    expect(await fechas()).toEqual(antes);
    expect(await prisma.auditLog.count()).toBe(auditoria);
  });

  it('aplicar con un código que no es el de la tabla no cambia nada', async () => {
    const antes = await fechas();
    await expect(aplicarPaso(db, 'NOESELCODI', AHORA)).rejects.toBeInstanceOf(TablaCambioError);
    expect(await fechas()).toEqual(antes);
  });

  it('si una cuenta paga entre mirar y aplicar, se niega y no queda nada a medias', async () => {
    const { codigo } = await mostrarPaso(db, AHORA);
    await poner('otraVieja', co('2027-02-06 00:00')); // pagó: su fecha ya es otra
    const antes = await fechas();
    await expect(aplicarPaso(db, codigo, AHORA)).rejects.toBeInstanceOf(TablaCambioError);
    expect(await fechas()).toEqual(antes);
    expect(await prisma.auditLog.count({ where: { action: ACCION_PASO_AL_CALENDARIO, entityId: { in: Object.values(ids) } } })).toBe(0);
  });

  /** La misma base, pero justo después de leer las cuentas dentro de la transacción ocurre algo por fuera (un pago que llega en ese instante). */
  const conSorpresa = (sorpresa: () => Promise<unknown>): BaseDelPaso =>
    ({
      $transaction: (fn: (tx: unknown) => Promise<unknown>, opciones: object) =>
        prisma.$transaction(async (tx) => {
          const leer = tx.account.findMany.bind(tx.account) as (a: unknown) => Promise<unknown>;
          const cuenta = Object.assign(Object.create(tx.account), { findMany: async (a: unknown) => { const r = await leer(a); await sorpresa(); return r; }, updateMany: tx.account.updateMany.bind(tx.account) });
          return fn({ account: cuenta, auditLog: tx.auditLog });
        }, opciones),
    }) as unknown as BaseDelPaso;

  it('si una cuenta paga justo mientras se aplica, no queda nada a medias: ni fechas ni anotaciones', async () => {
    const antes = await fechas();
    const { codigo, filas } = await mostrarPaso(db, AHORA);
    // «vieja» se escribe después de «otraVieja» (van por nombre): cuando le toca, ya no tiene la fecha que se leyó.
    const mias = filas.filter((f) => f.cambia).map((f) => f.id);
    expect(mias.indexOf(ids.otraVieja)).toBeLessThan(mias.indexOf(ids.vieja));
    const pago = co('2027-03-06 00:00');
    await expect(aplicarPaso(conSorpresa(() => poner('vieja', pago)), codigo, AHORA)).rejects.toBeInstanceOf(TablaCambioError);
    // «otraVieja» alcanzó a escribirse dentro de la transacción y se deshizo; «vieja» conserva su pago.
    expect(await fechas()).toEqual({ ...antes, vieja: pago });
    expect(await prisma.auditLog.count({ where: { action: ACCION_PASO_AL_CALENDARIO, entityId: { in: Object.values(ids) } } })).toBe(0);
  });

  it('si una cuenta paga justo mientras se revierte, a esa no se le quita el pago ni se anota como devuelta', async () => {
    const { codigo } = await mostrarPaso(db, AHORA);
    const { corrida } = await aplicarPaso(db, codigo, AHORA);
    const pago = co('2027-03-06 00:00');
    const filas = await revertirPaso(conSorpresa(() => poner('vieja', pago)), corrida, true, AHORA);
    expect(filas.find((f) => f.id === ids.vieja)!.vuelve).toBe(false);
    expect(filas.find((f) => f.id === ids.otraVieja)!.vuelve).toBe(true);
    const alFinal = await fechas();
    expect(alFinal.vieja).toEqual(pago);
    expect(alFinal.otraVieja).toEqual(INICIAL.otraVieja.planVenceEl);
    expect((await anotaciones(ACCION_PASO_REVERTIDO, corrida)).map((a) => a.entityId)).not.toContain(ids.vieja);
  });

  it('revertir avisa cuando la fecha anterior ya pasó y la cuenta quedaría bloqueada', async () => {
    const { codigo } = await mostrarPaso(db, AHORA);
    const { corrida } = await aplicarPaso(db, codigo, AHORA);
    // El 20 de enero: «otraVieja» volvería al 28 de diciembre (ya pasó) y «vieja» al 14 de enero (ya pasó); el 30 de diciembre solo la primera.
    const tarde = await revertirPaso(db, corrida, false, co('2026-12-30 10:00'));
    expect(tarde.find((f) => f.id === ids.otraVieja)).toMatchObject({ vuelve: true, quedaBloqueada: true });
    expect(tarde.find((f) => f.id === ids.vieja)).toMatchObject({ vuelve: true, quedaBloqueada: false });
    const aTiempo = await revertirPaso(db, corrida, true, AHORA);
    expect(aTiempo.every((f) => !f.quedaBloqueada)).toBe(true);
  });

  it('aplicar escribe las fechas nuevas, no acorta ni bloquea a nadie y anota cada cambio; revertir las devuelve', async () => {
    const antes = await fechas();
    const { codigo } = await mostrarPaso(db, AHORA);
    const { corrida, cambiadas } = await aplicarPaso(db, codigo.toLowerCase(), AHORA);

    const despues = await fechas();
    expect(despues.vieja).toEqual(co('2027-02-06 00:00'));
    expect(despues.otraVieja).toEqual(co('2027-01-06 00:00'));
    for (const clave of ['calendario', 'prueba', 'pruebaVencida', 'bloqueada', 'sinFecha', 'interna']) expect(despues[clave]).toEqual(antes[clave]);
    for (const clave of Object.keys(ids)) {
      if (antes[clave]) expect(despues[clave]!.getTime()).toBeGreaterThanOrEqual(antes[clave]!.getTime());
      expect(planVencido(despues[clave], AHORA)).toBe(planVencido(antes[clave], AHORA));
    }

    // Una anotación por cuenta cambiada, del equipo de la plataforma, con la fecha anterior y la nueva.
    const notas = await anotaciones(ACCION_PASO_AL_CALENDARIO, corrida);
    expect(notas).toHaveLength(cambiadas.length);
    const deVieja = notas.find((a) => a.entityId === ids.vieja)!;
    expect(deVieja).toMatchObject({ accountId: null, actorId: null, actorKind: 'PLATFORM', entity: 'Account' });
    expect(deVieja.diff).toMatchObject({ corrida, antes: co('2027-01-14 15:30').toISOString(), despues: co('2027-02-06 00:00').toISOString() });
    expect(notas.some((a) => a.entityId === ids.interna || a.entityId === ids.prueba)).toBe(false);

    // Ya aplicada, la tabla no tiene nada más que cambiar en mis cuentas, y el código viejo ya no sirve.
    const otra = await mostrarPaso(db, AHORA);
    expect(otra.filas.filter((f) => f.cambia && Object.values(ids).includes(f.id))).toHaveLength(0);
    await expect(aplicarPaso(db, codigo, AHORA)).rejects.toBeInstanceOf(TablaCambioError);

    // Después del cambio, «otraVieja» paga: su fecha avanza. Revertir no le quita lo que pagó.
    await poner('otraVieja', co('2027-02-06 00:00'));

    // Sin confirmar, revertir solo dice qué haría.
    const ensayo = await revertirPaso(db, corrida, false, AHORA);
    expect(ensayo.find((f) => f.id === ids.vieja)).toMatchObject({ vuelve: true, antes: co('2027-01-14 15:30') });
    expect(ensayo.find((f) => f.id === ids.otraVieja)).toMatchObject({ vuelve: false });
    expect((await fechas()).vieja).toEqual(co('2027-02-06 00:00'));

    const hecho = await revertirPaso(db, corrida, true, AHORA);
    expect(hecho.find((f) => f.id === ids.vieja)!.vuelve).toBe(true);
    expect(hecho.find((f) => f.id === ids.otraVieja)!.vuelve).toBe(false);
    const alFinal = await fechas();
    expect(alFinal.vieja).toEqual(antes.vieja);
    expect(alFinal.otraVieja).toEqual(co('2027-02-06 00:00'));
    const reversas = await anotaciones(ACCION_PASO_REVERTIDO, corrida);
    expect(reversas.map((a) => a.entityId)).toContain(ids.vieja);
    expect(reversas.map((a) => a.entityId)).not.toContain(ids.otraVieja);

    // Revertir otra vez no vuelve a tocar la cuenta ya devuelta.
    const repetido = await revertirPaso(db, corrida, true);
    expect(repetido.find((f) => f.id === ids.vieja)).toBeUndefined();
    expect((await fechas()).vieja).toEqual(antes.vieja);
  });

  it('una corrida que no existe no devuelve nada', async () => {
    expect(await revertirPaso(db, 'p2-no-existe', true)).toEqual([]);
  });
});
