import { describe, expect, it } from 'vitest';
import { rangoDeDias, rangoDelPeriodo, rangoFlexible, type Periodo } from './period.js';

const DAY = 86_400_000;
// 13 dic 2026, 10:30 en Bogotá (UTC-5) = 15:30 UTC
const AHORA = new Date('2026-12-13T15:30:00.000Z');

describe('rangoDelPeriodo', () => {
  it('«hoy» empieza a la medianoche de la zona de la cuenta, no 24 horas atrás', () => {
    const r = rangoDelPeriodo('today', 'America/Bogota', AHORA);
    expect(r.from.toISOString()).toBe('2026-12-13T05:00:00.000Z');
    expect(r.to).toEqual(AHORA);
    expect(r.days).toBe(1);
  });

  it('«hoy» respeta otra zona: en Madrid ya es la tarde del mismo día', () => {
    const r = rangoDelPeriodo('today', 'Europe/Madrid', AHORA);
    expect(r.from.toISOString()).toBe('2026-12-12T23:00:00.000Z');
  });

  it('«hoy» se compara con ayer hasta la misma hora', () => {
    const r = rangoDelPeriodo('today', 'America/Bogota', AHORA);
    expect(r.prevFrom.toISOString()).toBe('2026-12-12T05:00:00.000Z');
    expect(r.prevTo.toISOString()).toBe('2026-12-12T15:30:00.000Z');
  });

  it('7 y 30 días son ventanas móviles con su ventana anterior pegada', () => {
    for (const [p, dias] of [['7d', 7], ['30d', 30]] as const) {
      const r = rangoDelPeriodo(p, 'America/Bogota', AHORA);
      expect(r.days).toBe(dias);
      expect(r.to.getTime() - r.from.getTime()).toBe(dias * DAY);
      expect(r.prevTo).toEqual(r.from);
      expect(r.from.getTime() - r.prevFrom.getTime()).toBe(dias * DAY);
    }
  });
});

/** El rango en ISO, para comparar de un vistazo; «fuera de rango» se devuelve tal cual. */
function rango(p: Periodo, zona: string, now: string | Date = AHORA) {
  const r = rangoFlexible(p, zona, new Date(now));
  return 'outOfRange' in r ? r : [r.from.toISOString(), r.to.toISOString()];
}

const HOY: Periodo = { kind: 'TODAY' };
const AYER: Periodo = { kind: 'YESTERDAY' };
const ESTA_SEMANA: Periodo = { kind: 'THIS_WEEK' };
const SEMANA_PASADA: Periodo = { kind: 'LAST_WEEK' };
const ESTE_MES: Periodo = { kind: 'THIS_MONTH' };
const MES_PASADO: Periodo = { kind: 'LAST_MONTH' };
const ultimos = (days: number): Periodo => ({ kind: 'LAST_N_DAYS', days });
const entre = (from: string, to: string): Periodo => ({ kind: 'RANGE', from, to });

describe('rangoFlexible en Bogotá', () => {
  // AHORA es domingo 13 dic 2026, 10:30 en Bogotá
  const casos: [string, Periodo, string, string][] = [
    ['hoy: de la medianoche a ahora', HOY, '2026-12-13T05:00:00.000Z', '2026-12-13T15:30:00.000Z'],
    ['ayer: el día completo', AYER, '2026-12-12T05:00:00.000Z', '2026-12-13T05:00:00.000Z'],
    ['esta semana: desde el lunes aunque hoy sea domingo', ESTA_SEMANA, '2026-12-07T05:00:00.000Z', '2026-12-13T15:30:00.000Z'],
    ['semana pasada: de lunes a lunes', SEMANA_PASADA, '2026-11-30T05:00:00.000Z', '2026-12-07T05:00:00.000Z'],
    ['este mes: desde el día 1', ESTE_MES, '2026-12-01T05:00:00.000Z', '2026-12-13T15:30:00.000Z'],
    ['mes pasado: completo', MES_PASADO, '2026-11-01T05:00:00.000Z', '2026-12-01T05:00:00.000Z'],
    ['últimos 3 días: 72 horas hacia atrás', ultimos(3), '2026-12-10T15:30:00.000Z', '2026-12-13T15:30:00.000Z'],
    ['entre dos fechas: ambos días incluidos', entre('2026-12-01', '2026-12-05'), '2026-12-01T05:00:00.000Z', '2026-12-06T05:00:00.000Z'],
    ['un solo día', entre('2026-12-05', '2026-12-05'), '2026-12-05T05:00:00.000Z', '2026-12-06T05:00:00.000Z'],
  ];

  it.each(casos)('%s', (_nombre, periodo, desde, hasta) => {
    expect(rango(periodo, 'America/Bogota')).toEqual([desde, hasta]);
  });

  it('cuando hoy es lunes, la semana empieza hoy y la pasada termina hoy', () => {
    const lunes = '2026-12-14T15:30:00.000Z';
    expect(rango(ESTA_SEMANA, 'America/Bogota', lunes)).toEqual(['2026-12-14T05:00:00.000Z', lunes]);
    expect(rango(SEMANA_PASADA, 'America/Bogota', lunes)).toEqual(['2026-12-07T05:00:00.000Z', '2026-12-14T05:00:00.000Z']);
  });

  it('el 1 de enero, «mes pasado» y «semana pasada» caen en el año anterior', () => {
    const anoNuevo = '2027-01-01T15:00:00.000Z';
    expect(rango(ESTE_MES, 'America/Bogota', anoNuevo)).toEqual(['2027-01-01T05:00:00.000Z', anoNuevo]);
    expect(rango(MES_PASADO, 'America/Bogota', anoNuevo)).toEqual(['2026-12-01T05:00:00.000Z', '2027-01-01T05:00:00.000Z']);
    expect(rango(ESTA_SEMANA, 'America/Bogota', anoNuevo)).toEqual(['2026-12-28T05:00:00.000Z', anoNuevo]);
    expect(rango(SEMANA_PASADA, 'America/Bogota', anoNuevo)).toEqual(['2026-12-21T05:00:00.000Z', '2026-12-28T05:00:00.000Z']);
  });

  it('manda la fecha de la cuenta, no la de UTC: a las 22:00 del 31 dic todavía es diciembre', () => {
    const nochevieja = '2027-01-01T03:00:00.000Z';
    expect(rango(HOY, 'America/Bogota', nochevieja)).toEqual(['2026-12-31T05:00:00.000Z', nochevieja]);
    expect(rango(MES_PASADO, 'America/Bogota', nochevieja)).toEqual(['2026-11-01T05:00:00.000Z', '2026-12-01T05:00:00.000Z']);
  });

  it('una zona inválida cae a Bogotá', () => {
    expect(rango(MES_PASADO, 'Zona/Inventada')).toEqual(['2026-11-01T05:00:00.000Z', '2026-12-01T05:00:00.000Z']);
  });

  it('acierta la fecha en zonas a más de 12 horas de UTC', () => {
    // En Kiritimati (UTC+14) ya es lunes 14 a las 05:30
    expect(rango(HOY, 'Pacific/Kiritimati')).toEqual(['2026-12-13T10:00:00.000Z', '2026-12-13T15:30:00.000Z']);
    expect(rango(entre('2026-12-01', '2026-12-01'), 'Pacific/Kiritimati')).toEqual(['2026-11-30T10:00:00.000Z', '2026-12-01T10:00:00.000Z']);
  });
});

describe('rangoFlexible: límites', () => {
  it('«hoy», «últimos 7» y «últimos 30» son idénticos a los de Informes', () => {
    for (const zona of ['America/Bogota', 'Europe/Madrid', 'Asia/Tokyo']) {
      for (const [periodo, informe] of [[HOY, 'today'], [ultimos(7), '7d'], [ultimos(30), '30d']] as const) {
        const { from, to } = rangoDelPeriodo(informe, zona, AHORA);
        expect(rangoFlexible(periodo, zona, AHORA)).toEqual({ from, to });
      }
    }
  });

  it('«hoy» coincide con Informes, y es la medianoche real, también los días de cambio de hora', () => {
    for (const [ahora, medianoche] of [
      ['2027-03-28T15:00:00.000Z', '2027-03-27T23:00:00.000Z'],
      ['2027-10-31T15:00:00.000Z', '2027-10-30T22:00:00.000Z'],
    ]) {
      const { from, to } = rangoDelPeriodo('today', 'Europe/Madrid', new Date(ahora));
      expect(rangoFlexible(HOY, 'Europe/Madrid', new Date(ahora))).toEqual({ from, to });
      expect(from.toISOString()).toBe(medianoche);
    }
  });

  it('366 días caben y 367 no', () => {
    expect(rango(entre('2025-01-01', '2026-01-01'), 'America/Bogota')).toEqual(['2025-01-01T05:00:00.000Z', '2026-01-02T05:00:00.000Z']);
    expect(rango(entre('2025-01-01', '2026-01-02'), 'America/Bogota')).toEqual({ outOfRange: true });
    expect(rango(ultimos(366), 'America/Bogota')).toEqual(['2025-12-12T15:30:00.000Z', '2026-12-13T15:30:00.000Z']);
    expect(rango(ultimos(367), 'America/Bogota')).toEqual({ outOfRange: true });
  });

  it('las fechas al revés se ordenan, también para medir el máximo', () => {
    expect(rango(entre('2026-12-05', '2026-12-01'), 'America/Bogota')).toEqual(['2026-12-01T05:00:00.000Z', '2026-12-06T05:00:00.000Z']);
    expect(rango(entre('2026-01-02', '2025-01-01'), 'America/Bogota')).toEqual({ outOfRange: true });
  });

  it('un rango que termina en el futuro se corta en ahora', () => {
    expect(rango(entre('2026-12-10', '2026-12-31'), 'America/Bogota')).toEqual(['2026-12-10T05:00:00.000Z', '2026-12-13T15:30:00.000Z']);
  });

  it('un rango que aún no empieza queda vacío, nunca invertido', () => {
    expect(rango(entre('2026-12-20', '2026-12-25'), 'America/Bogota')).toEqual(['2026-12-20T05:00:00.000Z', '2026-12-20T05:00:00.000Z']);
  });
});

describe('rangoFlexible en los cambios de hora', () => {
  // Madrid adelanta el reloj el 28 mar 2027 (día de 23 horas) y lo atrasa el 31 oct 2027 (día de 25 horas)
  it('Madrid, el día que se adelanta: «hoy» empieza en la medianoche real', () => {
    const ahora = '2027-03-28T10:00:00.000Z';
    expect(rango(HOY, 'Europe/Madrid', ahora)).toEqual(['2027-03-27T23:00:00.000Z', ahora]);
    expect(rango(AYER, 'Europe/Madrid', ahora)).toEqual(['2027-03-26T23:00:00.000Z', '2027-03-27T23:00:00.000Z']);
  });

  it('Madrid, después de adelantar: ayer duró 23 horas', () => {
    const ahora = '2027-03-29T10:00:00.000Z';
    expect(rango(AYER, 'Europe/Madrid', ahora)).toEqual(['2027-03-27T23:00:00.000Z', '2027-03-28T22:00:00.000Z']);
    expect(rango(SEMANA_PASADA, 'Europe/Madrid', ahora)).toEqual(['2027-03-21T23:00:00.000Z', '2027-03-28T22:00:00.000Z']);
    expect(rango(entre('2027-03-28', '2027-03-28'), 'Europe/Madrid', ahora)).toEqual(['2027-03-27T23:00:00.000Z', '2027-03-28T22:00:00.000Z']);
  });

  it('Madrid, el día que se atrasa: «hoy» empieza en la medianoche real', () => {
    const ahora = '2027-10-31T12:00:00.000Z';
    expect(rango(HOY, 'Europe/Madrid', ahora)).toEqual(['2027-10-30T22:00:00.000Z', ahora]);
  });

  it('Madrid, después de atrasar: ayer duró 25 horas', () => {
    const ahora = '2027-11-01T10:00:00.000Z';
    expect(rango(AYER, 'Europe/Madrid', ahora)).toEqual(['2027-10-30T22:00:00.000Z', '2027-10-31T23:00:00.000Z']);
    expect(rango(SEMANA_PASADA, 'Europe/Madrid', ahora)).toEqual(['2027-10-24T22:00:00.000Z', '2027-10-31T23:00:00.000Z']);
    expect(rango(MES_PASADO, 'Europe/Madrid', ahora)).toEqual(['2027-09-30T22:00:00.000Z', '2027-10-31T23:00:00.000Z']);
  });

  // Santiago cambia la hora justo a medianoche
  it('Santiago, el día sin medianoche (5 sep 2027) empieza a la 01:00', () => {
    const ahora = '2027-09-06T15:00:00.000Z';
    expect(rango(AYER, 'America/Santiago', ahora)).toEqual(['2027-09-05T04:00:00.000Z', '2027-09-06T03:00:00.000Z']);
    expect(rango(ESTE_MES, 'America/Santiago', ahora)).toEqual(['2027-09-01T04:00:00.000Z', ahora]);
    expect(rango(entre('2027-09-04', '2027-09-04'), 'America/Santiago', ahora)).toEqual(['2027-09-04T04:00:00.000Z', '2027-09-05T04:00:00.000Z']);
  });

  it('Santiago, el día que repite las 23:00 (3 abr 2027) dura 25 horas', () => {
    const ahora = '2027-04-04T15:00:00.000Z';
    expect(rango(AYER, 'America/Santiago', ahora)).toEqual(['2027-04-03T03:00:00.000Z', '2027-04-04T04:00:00.000Z']);
    expect(rango(HOY, 'America/Santiago', ahora)).toEqual(['2027-04-04T04:00:00.000Z', ahora]);
  });
});

describe('rangoFlexible donde el cambio de hora cruza las 12 horas de desfase', () => {
  // Norfolk está en UTC+11 y pasa a UTC+12 el domingo 4 oct 2026 a las 02:00: el 4 dura 23 horas
  const NORFOLK = 'Pacific/Norfolk';

  it('la víspera del cambio es un día completo, no un rango vacío', () => {
    expect(rango(entre('2026-10-03', '2026-10-03'), NORFOLK)).toEqual(['2026-10-02T13:00:00.000Z', '2026-10-03T13:00:00.000Z']);
  });

  it('el día del cambio empieza en su propia medianoche, no en la del día anterior', () => {
    expect(rango(entre('2026-10-04', '2026-10-04'), NORFOLK)).toEqual(['2026-10-03T13:00:00.000Z', '2026-10-04T12:00:00.000Z']);
  });

  it('«ayer» del 5 de octubre es solo el 4', () => {
    expect(rango(AYER, NORFOLK, '2026-10-05T03:00:00.000Z')).toEqual(['2026-10-03T13:00:00.000Z', '2026-10-04T12:00:00.000Z']);
  });

  it('un día cualquiera, ya en UTC+12', () => {
    expect(rango(entre('2026-10-10', '2026-10-10'), NORFOLK)).toEqual(['2026-10-09T12:00:00.000Z', '2026-10-10T12:00:00.000Z']);
  });

  // Samoa saltó del 29 al 31 de diciembre de 2011: el 30 no existió
  it('un día que la zona se saltó queda vacío, sin tomar el anterior', () => {
    expect(rango(entre('2011-12-30', '2011-12-30'), 'Pacific/Apia')).toEqual(['2011-12-30T10:00:00.000Z', '2011-12-30T10:00:00.000Z']);
    expect(rango(entre('2011-12-31', '2011-12-31'), 'Pacific/Apia')).toEqual(['2011-12-30T10:00:00.000Z', '2011-12-31T10:00:00.000Z']);
  });
});

describe('rangoDeDias (A1)', () => {
  const ahora = new Date('2026-12-29T20:00:00Z'); // 15:00 en Bogotá
  const ok = (f: { desde?: string; hasta?: string }) => {
    const r = rangoDeDias('America/Bogota', f, ahora);
    if ('outOfRange' in r) throw new Error('fuera de rango');
    return r;
  };

  it('sin fechas son los últimos 7 días del calendario, contando hoy', () => {
    const r = ok({});
    expect([r.desde, r.hasta, r.unidad]).toEqual(['2026-12-23', '2026-12-29', 'day']);
    expect(r.cubos).toHaveLength(7);
    expect(r.from.toISOString()).toBe('2026-12-23T05:00:00.000Z');
    expect(r.to).toEqual(ahora);
  });

  it('«hoy» se compara con ayer hasta la misma hora', () => {
    const r = ok({ desde: '2026-12-29', hasta: '2026-12-29' });
    expect([r.prevFrom.toISOString(), r.prevTo.toISOString()]).toEqual(['2026-12-28T05:00:00.000Z', '2026-12-28T20:00:00.000Z']);
  });

  it('un rango pasado se compara con los mismos días de antes', () => {
    const r = ok({ desde: '2026-12-10', hasta: '2026-12-12' });
    expect(r.to.toISOString()).toBe('2026-12-13T05:00:00.000Z');
    expect([r.prevFrom.toISOString(), r.prevTo.toISOString()]).toEqual(['2026-12-07T05:00:00.000Z', '2026-12-10T05:00:00.000Z']);
  });

  it('ordena las fechas al revés, corta el futuro y agrupa por semanas desde el lunes', () => {
    expect(ok({ desde: '2027-01-05', hasta: '2026-12-28' })).toMatchObject({ desde: '2026-12-28', hasta: '2026-12-29' });
    const r = ok({ desde: '2026-11-01' });
    expect(r.unidad).toBe('week');
    expect(r.cubos[0]).toBe('2026-10-26');
  });
});
