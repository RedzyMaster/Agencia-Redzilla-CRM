import { describe, expect, it } from 'vitest';
import { DIAS_MINIMOS_PRIMER_PAGO, calcularCobro, redondearArriba } from './cobro-calendario.js';
import { planVencido } from './cuenta-bloqueada.js';

/** Hora de Colombia (UTC-5) escrita como se lee: `co('2027-01-15 10:00')`. */
const co = (s: string) => new Date(`${s.replace(' ', 'T')}:00-05:00`);
/** El corte: día 6 a las 00:00 de Colombia. */
const corte = (anio: number, mes: number) => co(`${anio}-${String(mes).padStart(2, '0')}-06 00:00`);

const PRECIO = 80_000;
const cobrar = (ahora: Date, planVenceEl: Date | null = null, esDemo = false) => calcularCobro({ ahora, planVenceEl, precioMensualCop: PRECIO, esDemo });

describe('redondearArriba', () => {
  it('sube al peso siguiente y deja exactos los enteros', () => {
    expect(redondearArriba(80_000, 30, 31)).toBe(77_420); // 77419.35…
    expect(redondearArriba(80_000, 31, 31)).toBe(80_000);
    expect(redondearArriba(80_000, 1, 30)).toBe(2_667); // 2666.66…
    expect(redondearArriba(10, 1, 5)).toBe(2);
  });
});

describe('calcularCobro · primer pago (sin fecha, prueba o cuenta cortada)', () => {
  // [fecha, días que faltan contando hoy, monto]
  const tabla: Array<[string, number, number]> = [
    ['2027-01-01 08:00', 31, 80_000],
    ['2027-01-05 08:00', 27, 69_678], // 80000*27/31 = 69677.4…
    ['2027-01-06 08:00', 26, 67_097], // 67096.77…
    ['2027-01-15 08:00', 17, 43_871], // 43870.96…
    ['2027-01-24 08:00', 8, 20_646], // 20645.16…
  ];
  it.each(tabla)('el %s se cobra proporcional a los días que faltan', (fecha, faltan, monto) => {
    const r = cobrar(co(fecha));
    expect(r.primerPago).toBe(true);
    expect(r.montoCop).toBe(monto);
    expect(r.meses).toBe(1);
    expect(r.planVenceEl).toEqual(corte(2027, 2));
    expect(r.texto).toContain(String(faltan));
  });

  it('el período del primer pago llega hasta el inicio del mes siguiente al último cubierto', () => {
    const ahora = co('2027-01-15 08:00');
    expect(cobrar(ahora).periodo).toEqual({ desde: ahora, hasta: co('2027-02-01 00:00') });
    expect(cobrar(co('2027-01-25 08:00')).periodo.hasta).toEqual(co('2027-03-01 00:00'));
  });

  it('el 25 faltan 7: se cobra ese pedazo más el mes siguiente completo y se explica', () => {
    const r = cobrar(co('2027-01-25 08:00'));
    expect(DIAS_MINIMOS_PRIMER_PAGO).toBe(7);
    expect(r.montoCop).toBe(18_065 + PRECIO); // 80000*7/31 = 18064.5…
    expect(r.meses).toBe(2);
    expect(r.planVenceEl).toEqual(corte(2027, 3));
    expect(r.texto).toMatch(/7 días o menos/);
    expect(r.texto).toMatch(/febrero/);
  });

  it.each([
    ['2027-01-28 08:00', 4],
    ['2027-01-29 08:00', 3],
    ['2027-01-30 08:00', 2],
    ['2027-01-31 08:00', 1],
  ])('el %s faltan %i días: pedazo más mes siguiente', (fecha, faltan) => {
    const r = cobrar(co(fecha));
    expect(r.montoCop).toBe(redondearArriba(PRECIO, faltan, 31) + PRECIO);
    expect(r.planVenceEl).toEqual(corte(2027, 3));
  });

  it('mes de 30 días: el 24 faltan 7 y ya se cobra el siguiente; el 23 faltan 8 y no', () => {
    expect(cobrar(co('2027-04-24 08:00')).meses).toBe(2);
    expect(cobrar(co('2027-04-24 08:00')).montoCop).toBe(18_667 + PRECIO); // 80000*7/30 = 18666.6…
    expect(cobrar(co('2027-04-23 08:00')).meses).toBe(1);
    expect(cobrar(co('2027-04-23 08:00')).montoCop).toBe(21_334); // 80000*8/30 = 21333.3…
  });

  it('febrero normal (28 días) y bisiesto (29)', () => {
    expect(cobrar(co('2027-02-10 08:00')).montoCop).toBe(redondearArriba(PRECIO, 19, 28)); // 54285.7…
    expect(cobrar(co('2027-02-10 08:00')).montoCop).toBe(54_286);
    expect(cobrar(co('2028-02-10 08:00')).montoCop).toBe(redondearArriba(PRECIO, 20, 29)); // 55172.4…
    expect(cobrar(co('2028-02-10 08:00')).montoCop).toBe(55_173);
    expect(cobrar(co('2027-02-22 08:00')).meses).toBe(2); // faltan 7
    expect(cobrar(co('2027-02-22 08:00')).planVenceEl).toEqual(corte(2027, 4));
    expect(cobrar(co('2028-02-22 08:00')).meses).toBe(1); // faltan 8
    expect(cobrar(co('2028-02-23 08:00')).meses).toBe(2); // faltan 7
  });

  it('cambio de año: diciembre cubre hasta el 6 de enero o febrero', () => {
    expect(cobrar(co('2026-12-10 08:00')).planVenceEl).toEqual(corte(2027, 1));
    expect(cobrar(co('2026-12-26 08:00')).planVenceEl).toEqual(corte(2027, 2));
    expect(cobrar(co('2026-12-26 08:00')).montoCop).toBe(redondearArriba(PRECIO, 6, 31) + PRECIO);
  });

  it('la demo siempre es primer pago, aunque su fecha esté a futuro', () => {
    const r = cobrar(co('2027-01-15 08:00'), co('2027-01-18 08:00'), true);
    expect(r.primerPago).toBe(true);
    expect(r.montoCop).toBe(43_871);
    expect(r.planVenceEl).toEqual(corte(2027, 2));
  });

  it('pago después del corte (día 6 o más, o el mismo instante del corte) se trata como primer pago', () => {
    const r = cobrar(co('2027-02-06 00:00'), corte(2027, 2)); // pagó enero, el corte ya cayó
    expect(r.primerPago).toBe(true);
    expect(r.montoCop).toBe(redondearArriba(PRECIO, 23, 28));
    expect(r.planVenceEl).toEqual(corte(2027, 3));
    expect(cobrar(co('2027-02-20 08:00'), corte(2027, 2)).primerPago).toBe(true);
  });
});

describe('calcularCobro · cuenta que ya pagó', () => {
  it('pago entre el 1 y el 5 cubre el mes que empezó', () => {
    for (const dia of ['01', '03', '05']) {
      const r = cobrar(co(`2027-02-${dia} 09:00`), corte(2027, 2)); // pagó enero
      expect(r.primerPago).toBe(false);
      expect(r.montoCop).toBe(PRECIO);
      expect(r.meses).toBe(1);
      expect(r.planVenceEl).toEqual(corte(2027, 3));
      expect(r.periodo).toEqual({ desde: co('2027-02-01 00:00'), hasta: co('2027-03-01 00:00') });
    }
  });

  it('pago antes del día 1 con el mes ya pagado cobra el mes siguiente completo', () => {
    const r = cobrar(co('2027-01-20 09:00'), corte(2027, 2)); // enero pagado
    expect(r.montoCop).toBe(PRECIO);
    expect(r.planVenceEl).toEqual(corte(2027, 3));
    expect(r.texto).toMatch(/febrero/);
    expect(cobrar(co('2027-01-31 23:00'), corte(2027, 2)).planVenceEl).toEqual(corte(2027, 3));
    expect(cobrar(co('2027-01-02 09:00'), corte(2027, 2)).planVenceEl).toEqual(corte(2027, 3));
  });

  it('pago doble: el segundo pago cubre el mes siguiente al que ya estaba pagado', () => {
    const primero = cobrar(co('2027-01-20 09:00'), corte(2027, 2));
    const segundo = cobrar(co('2027-01-21 09:00'), primero.planVenceEl);
    expect(segundo.montoCop).toBe(PRECIO);
    expect(segundo.planVenceEl).toEqual(corte(2027, 4));
  });

  it('cambio de año: pagar el 3 de enero un diciembre pagado cubre enero', () => {
    const r = cobrar(co('2027-01-03 09:00'), corte(2027, 1));
    expect(r.planVenceEl).toEqual(corte(2027, 2));
    expect(r.montoCop).toBe(PRECIO);
    expect(cobrar(co('2026-12-15 09:00'), corte(2026, 12)).planVenceEl).toEqual(corte(2027, 1)); // diciembre ya pagado: cobra enero
  });

  it('una fecha vieja (de 30 días) a futuro cuenta como mes pagado hasta ese mes', () => {
    const r = cobrar(co('2027-01-10 09:00'), co('2027-01-20 11:30'));
    expect(r.primerPago).toBe(false);
    expect(r.montoCop).toBe(PRECIO);
    expect(r.planVenceEl).toEqual(corte(2027, 3));
  });
});

describe('calcularCobro · hora de Colombia (UTC-5)', () => {
  it('31 de enero 23:59 en Colombia (04:59 UTC del 1) sigue siendo 31 de enero', () => {
    const r = cobrar(new Date('2027-02-01T04:59:59Z'));
    expect(r.montoCop).toBe(redondearArriba(PRECIO, 1, 31) + PRECIO);
    expect(r.planVenceEl).toEqual(corte(2027, 3));
  });

  it('1 de febrero 00:00 en Colombia (05:00 UTC) ya es febrero', () => {
    const r = cobrar(new Date('2027-02-01T05:00:00Z'));
    expect(r.montoCop).toBe(PRECIO); // faltan 28 de 28
    expect(r.planVenceEl).toEqual(corte(2027, 3));
  });

  it('la fecha escrita es el día 6 a las 00:00 de Colombia = 05:00 UTC', () => {
    expect(cobrar(co('2027-01-10 08:00')).planVenceEl.toISOString()).toBe('2027-02-06T05:00:00.000Z');
  });

  it('con el reloj del servidor en otro día UTC el resultado no cambia', () => {
    // 2027-03-01 02:00 UTC = 28 de febrero 21:00 en Colombia
    const r = cobrar(new Date('2027-03-01T02:00:00Z'));
    expect(r.planVenceEl).toEqual(corte(2027, 4));
    expect(r.montoCop).toBe(redondearArriba(PRECIO, 1, 28) + PRECIO);
  });
});

describe('calcularCobro · la regla de bloqueo no cambia', () => {
  it('la cuenta sigue activa hasta el día 6 a las 00:00 y se corta ahí', () => {
    const r = cobrar(co('2027-01-10 08:00'));
    expect(planVencido(r.planVenceEl, co('2027-02-05 23:59'))).toBe(false);
    expect(planVencido(r.planVenceEl, co('2027-02-06 00:00'))).toBe(true);
  });
});

describe('calcularCobro · lo que muestra la pantalla (P3)', () => {
  it('pedazo más mes siguiente: dos renglones, la suma y hasta cuándo queda activo, sin fórmula', () => {
    const r = cobrar(co('2026-12-25 08:00'));
    expect(r.desglose).toEqual([
      { concepto: '7 días de diciembre', montoCop: 18_065 },
      { concepto: 'Enero completo', montoCop: 80_000 },
    ]);
    expect(r.activoHasta).toBe('5 de febrero');
    expect(r.explicacion).toBe('Pagas 7 días de diciembre ($18.065) más enero completo ($80.000) = $98.065. Tu plan queda activo hasta el 5 de febrero.');
    expect(r.motivo).toBe('Como faltan 7 días o menos para terminar diciembre, este pago incluye enero completo.');
  });

  it('un solo día: se dice «1 día», en singular', () => {
    const r = cobrar(co('2027-01-31 08:00'));
    // La razón nombra el tope (7), no los días que faltan hoy.
    expect(r.motivo).toBe('Como faltan 7 días o menos para terminar enero, este pago incluye febrero completo.');
    expect(r.desglose[0]).toEqual({ concepto: '1 día de enero', montoCop: 2_581 });
    expect(r.explicacion).toMatch(/^Pagas 1 día de enero \(\$2\.581\) más febrero completo/);
  });

  it('primer pago con más de 7 días: un renglón con los días que faltan del mes', () => {
    const r = cobrar(co('2027-01-15 08:00'));
    expect(r.desglose).toEqual([{ concepto: '17 días de enero', montoCop: 43_871 }]);
    expect(r.activoHasta).toBe('5 de febrero');
    expect(r.explicacion).toBe('Pagas los 17 días que faltan de enero: $43.871. Tu plan queda activo hasta el 5 de febrero.');
    expect(r.motivo).toBeNull();
  });

  it('mes completo: un renglón con el mes', () => {
    const r = cobrar(co('2027-01-20 09:00'), corte(2027, 2));
    expect(r.desglose).toEqual([{ concepto: 'Febrero completo', montoCop: 80_000 }]);
    expect(r.activoHasta).toBe('5 de marzo');
    expect(r.explicacion).toBe('Pagas febrero completo: $80.000. Tu plan queda activo hasta el 5 de marzo.');
    expect(r.motivo).toBeNull();
  });

  it('el desglose siempre suma lo que se cobra y nunca dice «prorrateo» ni muestra la cuenta', () => {
    for (const [fecha, vence] of [['2026-12-25 08:00', null], ['2027-01-15 08:00', null], ['2027-02-03 09:00', corte(2027, 2)], ['2027-04-24 08:00', null]] as const) {
      const r = cobrar(co(fecha), vence);
      expect(r.desglose.reduce((s, l) => s + l.montoCop, 0)).toBe(r.montoCop);
      expect(`${r.explicacion} ${r.motivo ?? ''}`).not.toMatch(/prorrat|×|÷/i);
    }
  });
});

describe('calcularCobro · el desglose usa el precio del plan, no un valor fijo (P3)', () => {
  const con120 = (ahora: Date, planVenceEl: Date | null = null) => calcularCobro({ ahora, planVenceEl, precioMensualCop: 120_000 });

  it('dos meses con un plan de 120.000', () => {
    const r = con120(co('2026-12-25 08:00'));
    expect(r.desglose).toEqual([
      { concepto: '7 días de diciembre', montoCop: 27_097 }, // 120000*7/31 = 27096.7…
      { concepto: 'Enero completo', montoCop: 120_000 },
    ]);
    expect(r.montoCop).toBe(147_097);
    expect(r.explicacion).toBe('Pagas 7 días de diciembre ($27.097) más enero completo ($120.000) = $147.097. Tu plan queda activo hasta el 5 de febrero.');
  });

  it('mes completo con un plan de 120.000', () => {
    const r = con120(co('2027-01-20 09:00'), corte(2027, 2));
    expect(r.desglose).toEqual([{ concepto: 'Febrero completo', montoCop: 120_000 }]);
    expect(r.explicacion).toBe('Pagas febrero completo: $120.000. Tu plan queda activo hasta el 5 de marzo.');
  });
});

describe('calcularCobro · gracia del 1 al 5 (P3)', () => {
  it.each([
    ['01', 5, 'Te quedan 5 días.'],
    ['03', 3, 'Te quedan 3 días.'],
    ['04', 2, 'Te quedan 2 días.'],
    ['05', 1, 'Hoy es el último día.'],
  ])('el día %s con el mes sin pagar quedan %i días', (dia, quedan, frase) => {
    const r = cobrar(co(`2027-02-${dia} 09:00`), corte(2027, 2)); // pagó enero, febrero ya empezó
    expect(r.gracia).toEqual({ diasQueQuedan: quedan, texto: 'Ya empezó tu mes. Paga antes del 5 para no perder el servicio.', quedan: frase });
  });

  it('el último minuto del día 5 sigue en gracia; el 6 a las 00:00 ya no (cuenta cortada)', () => {
    expect(cobrar(co('2027-02-05 23:59'), corte(2027, 2)).gracia?.diasQueQuedan).toBe(1);
    expect(cobrar(co('2027-02-06 00:00'), corte(2027, 2)).gracia).toBeNull();
  });

  it('no hay gracia si el mes ya está pagado, si es la prueba o si no hay fecha', () => {
    expect(cobrar(co('2027-02-03 09:00'), corte(2027, 3)).gracia).toBeNull(); // febrero pagado
    expect(cobrar(co('2027-01-20 09:00'), corte(2027, 2)).gracia).toBeNull(); // enero pagado, aún no empieza febrero
    expect(cobrar(co('2027-02-03 09:00'), co('2027-02-05 09:00'), true).gracia).toBeNull(); // prueba
    expect(cobrar(co('2027-02-03 09:00')).gracia).toBeNull();
  });

  it('la gracia se cuenta con el día de Colombia, no con el del servidor', () => {
    // 2027-02-04 03:00 UTC = 3 de febrero 22:00 en Colombia
    expect(cobrar(new Date('2027-02-04T03:00:00Z'), corte(2027, 2)).gracia?.diasQueQuedan).toBe(3);
  });
});

describe('calcularCobro · quien ya está al día (P3)', () => {
  it('con el mes pagado dice que no debe nada y que el pago es para adelantar el siguiente', () => {
    const r = cobrar(co('2026-12-22 09:00'), corte(2027, 2)); // enero ya pagado
    expect(r.alDia).toBe('Ya estás al día: tienes pagado hasta enero. Si pagas ahora, adelantas febrero.');
    expect(r.desglose).toEqual([{ concepto: 'Febrero completo', montoCop: 80_000 }]);
  });

  it('con el mes en curso pagado (día 20) también', () => {
    expect(cobrar(co('2027-01-20 09:00'), corte(2027, 2)).alDia).toBe('Ya estás al día: tienes pagado hasta enero. Si pagas ahora, adelantas febrero.');
  });

  it('cambio de año', () => {
    expect(cobrar(co('2026-12-15 09:00'), corte(2027, 1)).alDia).toBe('Ya estás al día: tienes pagado hasta diciembre. Si pagas ahora, adelantas enero.');
  });

  it('quien ya pagó el mes que empezó lo sigue leyendo del 1 al 5', () => {
    for (const dia of ['01', '03', '05']) {
      const r = cobrar(co(`2027-02-${dia} 09:00`), corte(2027, 3)); // febrero ya pagado
      expect(r.alDia).toBe('Ya estás al día: tienes pagado hasta febrero. Si pagas ahora, adelantas marzo.');
      expect(r.gracia).toBeNull();
    }
  });

  it('con dos meses pagados por adelantado nombra el último pagado y el que sigue', () => {
    expect(cobrar(co('2026-12-22 09:00'), corte(2027, 4)).alDia).toBe('Ya estás al día: tienes pagado hasta marzo. Si pagas ahora, adelantas abril.');
  });

  it('con una fecha que no es de corte (vieja de 30 días o puesta a mano desde el panel) no afirma nada', () => {
    // El panel guarda a las 12:00 UTC (07:00 de Colombia), nunca a las 00:00 del día 6: no se sabe hasta qué mes pagó.
    expect(cobrar(co('2027-02-03 09:00'), new Date('2027-02-06T12:00:00Z')).alDia).toBeNull(); // a 3 días de quedar cortada
    expect(cobrar(co('2027-01-18 09:00'), new Date('2027-01-20T12:00:00Z')).alDia).toBeNull(); // vence en 2 días
    expect(cobrar(co('2027-01-10 09:00'), co('2027-01-20 11:30')).alDia).toBeNull(); // vieja de 30 días
    expect(cobrar(co('2027-01-10 09:00'), new Date('2028-01-20T12:00:00Z')).alDia).toBeNull(); // a mano, a más de un año
    // El monto y la fecha de esos casos siguen siendo los de P1: aquí solo se calla la frase.
    expect(cobrar(co('2027-01-10 09:00'), co('2027-01-20 11:30')).planVenceEl).toEqual(corte(2027, 3));
  });

  it('a un año o más de hoy el mes lleva su año, para no confundirlo con el de este año', () => {
    expect(cobrar(co('2026-12-22 09:00'), corte(2028, 4)).alDia).toBe('Ya estás al día: tienes pagado hasta marzo de 2028. Si pagas ahora, adelantas abril de 2028.');
    // Justo en el borde: el último pagado queda a 11 meses (sin año) y el que se adelanta a 12 (con año, porque repite el mes de hoy).
    expect(cobrar(co('2026-12-22 09:00'), corte(2027, 12)).alDia).toBe('Ya estás al día: tienes pagado hasta noviembre. Si pagas ahora, adelantas diciembre de 2027.');
  });

  it('solo cuenta como fecha de corte el día 6 a las 00:00 en punto de Colombia: un minuto antes o después no', () => {
    const enPunto = corte(2027, 2);
    expect(cobrar(co('2026-12-22 09:00'), enPunto).alDia).not.toBeNull();
    expect(cobrar(co('2026-12-22 09:00'), new Date(enPunto.getTime() + 60_000)).alDia).toBeNull();
    expect(cobrar(co('2026-12-22 09:00'), new Date(enPunto.getTime() - 60_000)).alDia).toBeNull();
    expect(cobrar(co('2026-12-22 09:00'), new Date(enPunto.getTime() + 1)).alDia).toBeNull();
  });

  it('no lo dice a quien sí debe: en gracia, en la prueba, sin fecha o ya cortado', () => {
    expect(cobrar(co('2027-02-03 09:00'), corte(2027, 2)).alDia).toBeNull(); // gracia: febrero empezó sin pagar
    expect(cobrar(co('2027-01-15 08:00'), co('2027-01-18 08:00'), true).alDia).toBeNull(); // prueba
    expect(cobrar(co('2027-01-15 08:00')).alDia).toBeNull(); // sin fecha
    expect(cobrar(co('2027-02-06 00:00'), corte(2027, 2)).alDia).toBeNull(); // cortado
    expect(cobrar(co('2027-01-25 08:00')).alDia).toBeNull(); // primer pago de dos meses
    expect(cobrar(co('2027-01-25 08:00'), co('2027-01-28 08:00'), true).alDia).toBeNull(); // prueba, pago de dos meses
  });

  it('nunca hay gracia y «al día» a la vez', () => {
    for (const vence of [corte(2027, 2), corte(2027, 3)]) {
      for (const dia of ['01', '05', '06', '20']) {
        const r = cobrar(co(`2027-02-${dia} 09:00`), vence);
        expect(r.gracia !== null && r.alDia !== null).toBe(false);
      }
    }
  });
});
