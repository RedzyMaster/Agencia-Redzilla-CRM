import { describe, expect, it } from 'vitest';
import { fechaPorCalendario } from './cobro-calendario.js';
import { planVencido } from './cuenta-bloqueada.js';
import { codigoDeAprobacion, planDelPaso, tablaDelPaso, type CuentaDelPaso } from './paso-al-calendario.js';

/** Hora de Colombia (UTC-5) escrita como se lee: `co('2027-01-15 10:00')`. */
const co = (s: string) => new Date(`${s.replace(' ', 'T')}:00-05:00`);
const AHORA = co('2026-12-22 10:00');

let n = 0;
const cuenta = (c: Partial<CuentaDelPaso>): CuentaDelPaso => ({ id: `c${++n}`, name: `Cuenta ${n}`, plan: 'Básico', planVenceEl: null, internalTeam: false, status: 'ACTIVE', ...c });
const fila = (c: Partial<CuentaDelPaso>, ahora = AHORA) => planDelPaso([cuenta(c)], ahora)[0];

describe('fechaPorCalendario', () => {
  it.each([
    ['2027-01-14 15:30', '2027-02-06 00:00'], // fecha a 30 días: pagada hasta enero
    ['2027-01-02 09:00', '2027-02-06 00:00'], // cae empezando el mes: igual cuenta enero
    ['2027-01-31 23:59', '2027-02-06 00:00'],
    ['2026-12-28 08:00', '2027-01-06 00:00'], // cambio de año
    ['2027-02-06 00:01', '2027-03-06 00:00'], // un minuto después del corte ya no es fecha de calendario
    ['2027-11-20 08:00', '2027-12-06 00:00'], // plan anual: misma regla
  ])('una fecha vieja del %s pasa al %s', (actual, nueva) => {
    expect(fechaPorCalendario(co(actual), AHORA)).toEqual(co(nueva));
  });

  it('una fecha que ya es de calendario (día 6, 00:00) queda igual', () => {
    expect(fechaPorCalendario(co('2027-01-06 00:00'), AHORA)).toEqual(co('2027-01-06 00:00'));
  });

  it('cerca de medianoche manda la hora de Colombia, no la del servidor', () => {
    // 31 de enero 23:30 en Colombia ya es 1 de febrero en UTC: sigue siendo enero.
    expect(fechaPorCalendario(co('2027-01-31 23:30'), AHORA)).toEqual(co('2027-02-06 00:00'));
  });

  it('sin fecha o con la fecha ya pasada no hay fecha de calendario', () => {
    expect(fechaPorCalendario(null, AHORA)).toBeNull();
    expect(fechaPorCalendario(co('2026-12-20 08:00'), AHORA)).toBeNull();
    expect(fechaPorCalendario(AHORA, AHORA)).toBeNull();
  });
});

describe('planDelPaso · qué fecha le toca a cada cuenta', () => {
  it('una cuenta pagada con fecha a 30 días se alarga al día 6 del mes siguiente', () => {
    const f = fila({ planVenceEl: co('2027-01-14 15:30') });
    expect(f).toMatchObject({ motivo: 'SE_ALARGA', cambia: true, actual: co('2027-01-14 15:30'), nueva: co('2027-02-06 00:00') });
  });

  it('una cuenta que ya está en día 6 no cambia', () => {
    const f = fila({ planVenceEl: co('2027-01-06 00:00') });
    expect(f).toMatchObject({ motivo: 'YA_EN_CALENDARIO', cambia: false, nueva: co('2027-01-06 00:00') });
  });

  it('una cuenta en prueba conserva sus días, se escriba el plan como se escriba', () => {
    for (const plan of ['Demo', ' DEMO ', 'demo']) {
      const f = fila({ plan, planVenceEl: co('2026-12-25 09:00') });
      expect(f).toMatchObject({ motivo: 'EN_PRUEBA', cambia: false, nueva: co('2026-12-25 09:00') });
    }
  });

  it('una prueba ya terminada y una cuenta de pago ya vencida no se tocan: ya estaban bloqueadas', () => {
    expect(fila({ plan: 'Demo', planVenceEl: co('2026-12-01 09:00') })).toMatchObject({ motivo: 'PRUEBA_VENCIDA', cambia: false, nueva: co('2026-12-01 09:00') });
    expect(fila({ planVenceEl: co('2026-12-21 09:00') })).toMatchObject({ motivo: 'YA_BLOQUEADA', cambia: false, nueva: co('2026-12-21 09:00') });
    // Vence justo ahora: la regla del servidor ya la da por vencida.
    expect(fila({ planVenceEl: AHORA })).toMatchObject({ motivo: 'YA_BLOQUEADA', cambia: false });
  });

  it('una cuenta sin fecha sigue sin fecha', () => {
    expect(fila({ planVenceEl: null })).toMatchObject({ motivo: 'SIN_FECHA', cambia: false, actual: null, nueva: null });
  });

  it('una cuenta interna del equipo no se toca aunque tenga una fecha vieja, y sale marcada', () => {
    const f = fila({ internalTeam: true, planVenceEl: co('2027-01-14 15:30') });
    expect(f).toMatchObject({ motivo: 'INTERNA', interna: true, cambia: false, nueva: co('2027-01-14 15:30') });
    expect(fila({ internalTeam: true, planVenceEl: null })).toMatchObject({ motivo: 'INTERNA', cambia: false, nueva: null });
  });

  it('una cuenta suspendida a mano sigue la misma regla y muestra su estado', () => {
    expect(fila({ status: 'SUSPENDED', planVenceEl: co('2027-01-14 15:30') })).toMatchObject({ estado: 'SUSPENDED', motivo: 'SE_ALARGA', cambia: true });
  });

  it('a nadie se le acorta el plazo ni queda bloqueado por el cambio, sea cual sea su fecha', () => {
    const cuentas: CuentaDelPaso[] = [];
    // Una fecha cada 7 horas durante 14 meses, antes y después de hoy, en plan de pago, en prueba e interna.
    for (let t = co('2026-10-01 00:00').getTime(); t < co('2027-12-10 00:00').getTime(); t += 7 * 3_600_000) {
      cuentas.push(cuenta({ planVenceEl: new Date(t) }), cuenta({ plan: 'Demo', planVenceEl: new Date(t) }), cuenta({ internalTeam: true, planVenceEl: new Date(t) }));
    }
    cuentas.push(cuenta({ planVenceEl: null }));
    const filas = planDelPaso(cuentas, AHORA);
    expect(filas).toHaveLength(cuentas.length);
    for (const f of filas) {
      if (f.actual === null) {
        expect(f.nueva).toBeNull();
        continue;
      }
      expect(f.nueva!.getTime()).toBeGreaterThanOrEqual(f.actual.getTime());
      expect(planVencido(f.nueva, AHORA)).toBe(planVencido(f.actual, AHORA));
      expect(f.cambia).toBe(f.nueva!.getTime() !== f.actual.getTime());
      // Toda cuenta de pago al día queda en fecha de calendario: día 6 a las 00:00 de Colombia.
      if (f.motivo === 'SE_ALARGA' || f.motivo === 'YA_EN_CALENDARIO') {
        const local = new Date(f.nueva!.getTime() - 5 * 3_600_000);
        expect([local.getUTCDate(), local.getUTCHours(), local.getUTCMinutes(), local.getUTCSeconds(), local.getUTCMilliseconds()]).toEqual([6, 0, 0, 0, 0]);
      }
    }
    expect(filas.some((f) => f.motivo === 'SE_ALARGA')).toBe(true);
  });

  it('las filas salen ordenadas: primero las que cambian, luego por nombre', () => {
    const filas = planDelPaso(
      [cuenta({ name: 'Zeta', planVenceEl: null }), cuenta({ name: 'Beta', planVenceEl: co('2027-01-14 10:00') }), cuenta({ name: 'Alfa', planVenceEl: null }), cuenta({ name: 'Ana', planVenceEl: co('2027-01-20 10:00') })],
      AHORA,
    );
    expect(filas.map((f) => f.nombre)).toEqual(['Ana', 'Beta', 'Alfa', 'Zeta']);
  });
});

describe('codigoDeAprobacion', () => {
  const base = () => [cuenta({ id: 'a', planVenceEl: co('2027-01-14 10:00') }), cuenta({ id: 'b', planVenceEl: null })];

  it('es el mismo para la misma tabla, sin importar el orden ni la hora en que se mire', () => {
    const uno = codigoDeAprobacion(planDelPaso(base(), AHORA));
    const dos = codigoDeAprobacion(planDelPaso(base().reverse(), co('2026-12-23 18:00')));
    expect(uno).toMatch(/^[0-9A-F]{10}$/);
    expect(dos).toBe(uno);
  });

  it('cambia si una cuenta cambió de fecha, si llegó una cuenta nueva o si una fecha nueva sería otra', () => {
    const uno = codigoDeAprobacion(planDelPaso(base(), AHORA));
    const pago = base();
    pago[0].planVenceEl = co('2027-02-06 00:00');
    expect(codigoDeAprobacion(planDelPaso(pago, AHORA))).not.toBe(uno);
    expect(codigoDeAprobacion(planDelPaso([...base(), cuenta({ id: 'z' })], AHORA))).not.toBe(uno);
    // La misma cuenta mirada cuando ya venció: su fecha nueva ya no es la de la tabla aprobada.
    expect(codigoDeAprobacion(planDelPaso(base(), co('2027-01-20 10:00')))).not.toBe(uno);
  });
});

describe('tablaDelPaso', () => {
  it('muestra nombre, fecha actual y fecha nueva en hora de Colombia, con lo que pasa en palabras', () => {
    const texto = tablaDelPaso(planDelPaso([cuenta({ name: 'Clínica Sonrisa', planVenceEl: co('2027-01-14 15:30') }), cuenta({ name: 'Equipo Redzy', internalTeam: true })], AHORA));
    const [, , sonrisa, equipo] = texto.split('\n');
    expect(sonrisa).toContain('Clínica Sonrisa');
    expect(sonrisa).toContain('14 ene 2027 15:30');
    expect(sonrisa).toContain('6 feb 2027 00:00');
    expect(sonrisa).toContain('Se alarga');
    expect(equipo).toContain('Equipo Redzy');
    expect(equipo).toContain('sin fecha');
    expect(equipo).toContain('Interna');
  });
});
