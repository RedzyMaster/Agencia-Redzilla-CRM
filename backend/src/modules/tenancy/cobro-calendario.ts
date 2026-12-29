/**
 * Cobro por calendario (P1). ÚNICA copia de las reglas de cuánto se cobra y hasta cuándo queda activa la cuenta.
 *
 * El período es el mes calendario, contado con la hora de Colombia (America/Bogota, UTC-5 todo el año, sin horario de verano):
 * nunca con la hora ni la zona del servidor. El día 1 empieza el cobro del mes; del 1 al 5 hay gracia y la cuenta sigue activa;
 * el día 6 a las 00:00 se corta. La regla de bloqueo (`planVencido`) no cambia: solo mira `planVenceEl`; aquí se decide qué fecha se escribe.
 * Funciones puras: se prueban sin base de datos.
 */

/** Si al pagar faltan estos días o menos para fin de mes, se cobra ese pedazo más el mes siguiente completo. */
export const DIAS_MINIMOS_PRIMER_PAGO = 7;
/** Día del mes (1 a 5 de gracia) en que se corta la cuenta que no pagó, a las 00:00 de Colombia. */
export const DIA_DE_CORTE = 6;

const DESFASE_MS = 5 * 3_600_000; // Colombia = UTC-5
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** El único redondeo del cobro: `precio × parte ÷ total` hacia arriba, al peso, con enteros (sin errores de decimales). */
export function redondearArriba(precioCop: number, parte: number, total: number): number {
  return Math.floor((precioCop * parte + total - 1) / total);
}

/** Mes contado desde el año 0 (año × 12 + mes), para sumar y restar meses sin pensar en el cambio de año. */
type MesAbsoluto = number;
const mesAbsoluto = (anio: number, mes: number): MesAbsoluto => anio * 12 + mes;
const anioDe = (m: MesAbsoluto) => Math.floor(m / 12);
const mesDe = (m: MesAbsoluto) => ((m % 12) + 12) % 12;
const diasDelMes = (m: MesAbsoluto) => new Date(Date.UTC(anioDe(m), mesDe(m) + 1, 0)).getUTCDate();
/** El instante en que empieza (00:00 en Colombia) el día `dia` de ese mes. */
const inicioDeDia = (m: MesAbsoluto, dia: number) => new Date(Date.UTC(anioDe(m), mesDe(m), dia) + DESFASE_MS);
const nombreDe = (m: MesAbsoluto) => MESES[mesDe(m)];
/** El mes con su año solo cuando hace falta para no confundirlo: a un año o más de hoy («marzo de 2028»). */
const nombreConAnio = (m: MesAbsoluto, hoy: MesAbsoluto) => (m - hoy >= 12 ? `${nombreDe(m)} de ${anioDe(m)}` : nombreDe(m));

/** Año, mes y día que marca el calendario de Colombia en ese instante. */
function enColombia(fecha: Date) {
  const c = new Date(fecha.getTime() - DESFASE_MS);
  return { mes: mesAbsoluto(c.getUTCFullYear(), c.getUTCMonth()), dia: c.getUTCDate() };
}

/** La fecha de corte que corresponde a haber pagado hasta ese mes: el día 6 a las 00:00 (Colombia) del mes siguiente. */
export const fechaDeCorte = (ultimoMesPagado: MesAbsoluto): Date => inicioDeDia(ultimoMesPagado + 1, DIA_DE_CORTE);

/**
 * Último mes ya pagado según la fecha de la cuenta, o null si no hay nada pagado vigente (sin fecha o ya cortada).
 * Una fecha de corte normal (día 6, 00:00) significa «pagado hasta el mes anterior»; una fecha de otro tipo (las de 30 días del
 * sistema anterior) se toma como pagada hasta el mes en que cae.
 */
function ultimoMesPagado(planVenceEl: Date | null, ahora: Date): MesAbsoluto | null {
  if (!planVenceEl || planVenceEl.getTime() <= ahora.getTime()) return null;
  const { mes } = enColombia(planVenceEl);
  return planVenceEl.getTime() === inicioDeDia(mes, DIA_DE_CORTE).getTime() ? mes - 1 : mes;
}

/**
 * P2 · La fecha de corte por calendario que le corresponde a una cuenta según lo que ya tiene pagado: el día 6 a las 00:00 (Colombia)
 * del mes siguiente al último mes pagado. Nunca queda antes de la fecha que ya tenía. Sin nada pagado vigente (sin fecha o ya cortada), null.
 */
export function fechaPorCalendario(planVenceEl: Date | null, ahora: Date): Date | null {
  const pagado = ultimoMesPagado(planVenceEl, ahora);
  return pagado === null ? null : fechaDeCorte(pagado);
}

/** ¿Es una fecha de corte del calendario (día 6 a las 00:00 de Colombia)? Es la que deja un pago; una puesta a mano desde el panel no lo es. */
function esFechaDeCorte(fecha: Date): boolean {
  return fecha.getTime() === inicioDeDia(enColombia(fecha).mes, DIA_DE_CORTE).getTime();
}

const pesos = (n: number) => `$${n.toLocaleString('es-CO')}`;
const conMayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Hasta qué día queda activa la cuenta si paga hasta ese mes: el último día de gracia del mes siguiente («5 de febrero»). */
const activoHastaDe = (ultimoMes: MesAbsoluto) => `${DIA_DE_CORTE - 1} de ${nombreDe(ultimoMes + 1)}`;

/** Un renglón del desglose que ve el cliente antes de pagar. */
export interface RenglonDeCobro {
  /** Qué se paga, en palabras: «7 días de diciembre», «Enero completo». */
  concepto: string;
  montoCop: number;
}

/** Aviso de los días de gracia (del 1 al 5 con el mes sin pagar). */
export interface GraciaDeCobro {
  /** Días que quedan para pagar, contando hoy: el día 1 quedan 5 y el día 5 queda 1. */
  diasQueQuedan: number;
  texto: string;
  /** Los días que quedan, en palabras: «Te quedan 3 días.» o «Hoy es el último día.». */
  quedan: string;
}

export interface CobroCalculado {
  /** Lo que se cobra, en pesos. */
  montoCop: number;
  /** Cuántos meses de calendario toca el pago (1, o 2 si lleva el mes siguiente completo). */
  meses: number;
  /** Verdadero si es el primer pago (proporcional): sin fecha, en prueba o ya cortada. */
  primerPago: boolean;
  /** Período que cubre: desde `desde` hasta el instante en que empieza el mes siguiente al último pagado. */
  periodo: { desde: Date; hasta: Date };
  /** La nueva `planVenceEl`: el día 6 a las 00:00 (Colombia) del mes siguiente al último mes pagado. */
  planVenceEl: Date;
  /** Explicación del cálculo en palabras claras, para mostrarla antes de pagar. */
  texto: string;
  /** P3 · Los renglones que suman `montoCop`. La pantalla los pinta tal cual: no calcula nada. */
  desglose: RenglonDeCobro[];
  /** P3 · Cuánto, por qué y hasta cuándo en una frase sencilla, sin la cuenta ni palabras técnicas. */
  explicacion: string;
  /** P3 · Por qué el pago lleva también el mes siguiente; null si no lo lleva. */
  motivo: string | null;
  /** P3 · Hasta qué día queda activa la cuenta al pagar: «5 de febrero». */
  activoHasta: string;
  /** P3 · Días de gracia que quedan si el mes ya empezó y no está pagado; null en cualquier otro caso. */
  gracia: GraciaDeCobro | null;
  /** P3 · Frase para quien no debe nada todavía (su mes ya está pagado y este pago adelanta el siguiente); null si sí debe. */
  alDia: string | null;
}

export interface EntradaCobro {
  ahora: Date;
  /** La `planVenceEl` actual de la cuenta. */
  planVenceEl: Date | null;
  /** El precio mensual del plan, tomado del catálogo. */
  precioMensualCop: number;
  /** La cuenta sigue en el plan de prueba: su fecha es el fin de la prueba, no un mes pagado. */
  esDemo?: boolean;
}

export function calcularCobro({ ahora, planVenceEl, precioMensualCop: precio, esDemo = false }: EntradaCobro): CobroCalculado {
  const hoy = enColombia(ahora);
  const pagado = esDemo ? null : ultimoMesPagado(planVenceEl, ahora);

  // Cuenta al día o en gracia (pagó hasta el mes anterior): el pago cubre el mes siguiente al último pagado, completo.
  if (pagado !== null && pagado >= hoy.mes - 1) {
    const mes = pagado + 1;
    const nuevaFecha = fechaDeCorte(mes);
    const texto =
      mes === hoy.mes
        ? `Pagas ${nombreDe(mes)} completo: ${pesos(precio)}. Ese mes ya empezó y tu cuenta sigue activa hasta que pagues; queda cubierto hasta el 5 de ${nombreDe(mes + 1)}.`
        : `Tu cuenta ya está pagada hasta ${nombreDe(pagado)}. Pagas ${nombreDe(mes)} completo: ${pesos(precio)}, y queda cubierta hasta el 5 de ${nombreDe(mes + 1)}.`;
    const activoHasta = activoHastaDe(mes);
    // Gracia: el mes que se paga es el que ya empezó (solo pasa del 1 al 5, antes del corte).
    const quedan = DIA_DE_CORTE - hoy.dia;
    const gracia: GraciaDeCobro | null =
      mes === hoy.mes
        ? { diasQueQuedan: quedan, texto: `Ya empezó tu mes. Paga antes del ${DIA_DE_CORTE - 1} para no perder el servicio.`, quedan: quedan === 1 ? 'Hoy es el último día.' : `Te quedan ${quedan} días.` }
        : null;
    return {
      montoCop: precio,
      meses: 1,
      primerPago: false,
      periodo: { desde: inicioDeDia(mes, 1), hasta: inicioDeDia(mes + 1, 1) },
      planVenceEl: nuevaFecha,
      texto,
      desglose: [{ concepto: `${conMayuscula(nombreDe(mes))} completo`, montoCop: precio }],
      explicacion: `Pagas ${nombreDe(mes)} completo: ${pesos(precio)}. Tu plan queda activo hasta el ${activoHasta}.`,
      motivo: null,
      activoHasta,
      gracia,
      // Al día: el mes que se paga todavía no empieza. Nunca coincide con la gracia (ahí el mes ya empezó sin pagar).
      // Solo se afirma con una fecha de corte del calendario: con una fecha puesta a mano no se sabe hasta qué mes pagó, y decirle
      // «estás al día» a quien está por quedar cortado sería peor que no decir nada.
      alDia: mes === hoy.mes || !planVenceEl || !esFechaDeCorte(planVenceEl) ? null : `Ya estás al día: tienes pagado hasta ${nombreConAnio(pagado, hoy.mes)}. Si pagas ahora, adelantas ${nombreConAnio(mes, hoy.mes)}.`,
    };
  }

  // Primer pago (o cuenta ya cortada): lo que falta del mes, contando hoy, y si es muy poco, más el mes siguiente completo.
  const dias = diasDelMes(hoy.mes);
  const faltan = dias - hoy.dia + 1;
  const parte = redondearArriba(precio, faltan, dias);
  const conSiguiente = faltan <= DIAS_MINIMOS_PRIMER_PAGO;
  const ultimo = conSiguiente ? hoy.mes + 1 : hoy.mes;
  const diasTxt = `${faltan} ${faltan === 1 ? 'día' : 'días'}`;
  const calculo = `${pesos(precio)} × ${faltan} ÷ ${dias} = ${pesos(parte)}`;
  const texto = conSiguiente
    ? `Faltan ${diasTxt} para terminar ${nombreDe(hoy.mes)} (${calculo}). Como son 7 días o menos, pagas esos días más ${nombreDe(ultimo)} completo (${pesos(precio)}): total ${pesos(parte + precio)}. Queda cubierta hasta el 5 de ${nombreDe(ultimo + 1)}.`
    : `Pagas los ${diasTxt} que faltan de ${nombreDe(hoy.mes)} (${calculo}). Queda cubierta hasta el 5 de ${nombreDe(ultimo + 1)}.`;
  const activoHasta = activoHastaDe(ultimo);
  const diasDe = `${diasTxt} de ${nombreDe(hoy.mes)}`;
  return {
    desglose: conSiguiente
      ? [{ concepto: diasDe, montoCop: parte }, { concepto: `${conMayuscula(nombreDe(ultimo))} completo`, montoCop: precio }]
      : [{ concepto: diasDe, montoCop: parte }],
    explicacion: conSiguiente
      ? `Pagas ${diasDe} (${pesos(parte)}) más ${nombreDe(ultimo)} completo (${pesos(precio)}) = ${pesos(parte + precio)}. Tu plan queda activo hasta el ${activoHasta}.`
      : `Pagas los ${faltan === 1 ? '' : `${faltan} `}días que faltan de ${nombreDe(hoy.mes)}: ${pesos(parte)}. Tu plan queda activo hasta el ${activoHasta}.`,
    motivo: conSiguiente ? `Como faltan ${DIAS_MINIMOS_PRIMER_PAGO} días o menos para terminar ${nombreDe(hoy.mes)}, este pago incluye ${nombreDe(ultimo)} completo.` : null,
    activoHasta,
    gracia: null,
    alDia: null,
    montoCop: conSiguiente ? parte + precio : parte,
    meses: conSiguiente ? 2 : 1,
    primerPago: true,
    periodo: { desde: ahora, hasta: inicioDeDia(ultimo + 1, 1) },
    planVenceEl: fechaDeCorte(ultimo),
    texto,
  };
}
