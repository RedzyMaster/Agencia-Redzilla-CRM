import { startOfDayInZone } from '../../common/time/dia-en-zona.js';

const DAY = 86_400_000;

/** Los tres periodos del tablero de Informes. */
export const PERIODOS = ['today', '7d', '30d'] as const;
export type InformePeriodo = (typeof PERIODOS)[number];

export interface RangoDePeriodo {
  period: InformePeriodo;
  /** Cuántos días de tope diario de la IA incluida caben en el periodo («hoy» = 1). */
  days: number;
  from: Date;
  to: Date;
  prevFrom: Date;
  prevTo: Date;
}

/**
 * Rango de un periodo y el rango con el que se compara.
 * - «Hoy» cuenta desde la medianoche de la zona horaria de la cuenta (no «las últimas 24 horas») y se compara con
 *   ayer hasta la misma hora, para que la variación no castigue al día que aún no termina.
 * - 7 y 30 días son ventanas móviles hacia atrás desde ahora, comparadas con la ventana anterior del mismo tamaño.
 */
export function rangoDelPeriodo(period: InformePeriodo, timezone: string, now = new Date()): RangoDePeriodo {
  if (period === 'today') {
    const from = startOfDayInZone(timezone, now);
    return { period, days: 1, from, to: now, prevFrom: new Date(from.getTime() - DAY), prevTo: new Date(now.getTime() - DAY) };
  }
  const days = period === '7d' ? 7 : 30;
  const from = new Date(now.getTime() - days * DAY);
  return { period, days, from, to: now, prevFrom: new Date(from.getTime() - days * DAY), prevTo: from };
}

/** Periodo dicho con palabras; las fechas las calcula la plataforma. */
export type Periodo =
  | { kind: 'TODAY' | 'YESTERDAY' | 'THIS_WEEK' | 'LAST_WEEK' | 'THIS_MONTH' | 'LAST_MONTH' }
  | { kind: 'LAST_N_DAYS'; days: number }
  | { kind: 'RANGE'; from: string; to: string };

const MAX_DIAS = 366;

/** Fecha del calendario en la zona de la cuenta, como número de día (días desde 1970). Una zona inválida cae a Bogotá. */
function diaLocal(timeZone: string, instante: Date): number {
  const partes = (tz: string) =>
    Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
        .formatToParts(instante)
        .map((p) => [p.type, p.value]),
    );
  let p: Record<string, string>;
  try {
    p = partes(timeZone);
  } catch {
    p = partes('America/Bogota');
  }
  return Date.UTC(+p.year, +p.month - 1, +p.day) / DAY;
}

/** Primer instante de un día del calendario en la zona de la cuenta. */
function inicioDelDia(timeZone: string, dia: number): Date {
  // Hace falta un instante que, por su fecha local, caiga en ese día. Es el mediodía en UTC, salvo donde la zona va
  // 12 horas o más por delante y ahí ya es el día siguiente: entonces es la medianoche en UTC.
  // Si tampoco cae en ese día, la zona se lo saltó y se deja el mediodía: empieza donde el siguiente y queda vacío.
  const mediodia = new Date(dia * DAY + DAY / 2);
  const medianocheUtc = new Date(dia * DAY);
  const usarMedianoche = diaLocal(timeZone, mediodia) > dia && diaLocal(timeZone, medianocheUtc) === dia;
  return startOfDayInZone(timeZone, usarMedianoche ? medianocheUtc : mediodia);
}

/**
 * Convierte un periodo en dos instantes, en la zona horaria de la cuenta: desde `from` (incluido) hasta `to` (excluido).
 * - «Últimos N días» es una ventana móvil, como los 7 y 30 días de Informes. Los demás van por días del calendario.
 * - Las semanas empiezan el lunes.
 * - Lo que termina en el futuro se corta en `now`; un rango que aún no empieza queda vacío (`to` igual a `from`).
 * - Más de 366 días pedidos devuelve `outOfRange`.
 */
export function rangoFlexible(p: Periodo, timezone: string, now = new Date()): { from: Date; to: Date } | { outOfRange: true } {
  if (p.kind === 'LAST_N_DAYS') {
    return p.days > MAX_DIAS ? { outOfRange: true } : { from: new Date(now.getTime() - p.days * DAY), to: now };
  }

  const hoy = diaLocal(timezone, now);
  const entre = (desde: number, hastaSinIncluir: number) => {
    const from = inicioDelDia(timezone, desde);
    const fin = inicioDelDia(timezone, hastaSinIncluir);
    return { from, to: new Date(Math.max(from.getTime(), Math.min(fin.getTime(), now.getTime()))) };
  };
  const lunes = hoy - ((new Date(hoy * DAY).getUTCDay() + 6) % 7);
  const primeroDelMes = (meses: number) => {
    const d = new Date(hoy * DAY);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + meses, 1) / DAY;
  };

  switch (p.kind) {
    case 'TODAY':
      return { from: startOfDayInZone(timezone, now), to: now };
    case 'YESTERDAY':
      return entre(hoy - 1, hoy);
    case 'THIS_WEEK':
      return entre(lunes, hoy + 1);
    case 'LAST_WEEK':
      return entre(lunes - 7, lunes);
    case 'THIS_MONTH':
      return entre(primeroDelMes(0), hoy + 1);
    case 'LAST_MONTH':
      return entre(primeroDelMes(-1), primeroDelMes(0));
    case 'RANGE': {
      const [primero, ultimo] = [p.from, p.to].map((f) => Date.parse(`${f}T00:00:00Z`) / DAY).sort((a, b) => a - b);
      return ultimo - primero + 1 > MAX_DIAS ? { outOfRange: true } : entre(primero, ultimo + 1);
    }
  }
}

export interface RangoDeDias {
  from: Date;
  to: Date;
  prevFrom: Date;
  prevTo: Date;
  /** Primer y último día del calendario de la cuenta, «AAAA-MM-DD». */
  desde: string;
  hasta: string;
  /** Con más de 31 días las gráficas van por semanas. */
  unidad: 'day' | 'week';
  /** La fecha de inicio de cada barra de las gráficas, incluidas las que quedan en cero. */
  cubos: string[];
}

const iso = (dia: number) => new Date(dia * DAY).toISOString().slice(0, 10);

/**
 * A1 · Los días del calendario que elige la persona en el Resumen (sin fechas: los últimos 7, contando hoy).
 * Se compara con los mismos días justo antes y, si el último es hoy, hasta la misma hora.
 */
export function rangoDeDias(timezone: string, fechas: { desde?: string; hasta?: string }, now = new Date()): RangoDeDias | { outOfRange: true } {
  const hoy = diaLocal(timezone, now);
  const numero = (f: string) => Date.parse(`${f}T00:00:00Z`) / DAY;
  const a = fechas.desde ? numero(fechas.desde) : hoy - 6;
  const b = fechas.hasta ? numero(fechas.hasta) : hoy;
  const primero = Math.min(a, b, hoy);
  const ultimo = Math.min(Math.max(a, b), hoy);
  const dias = ultimo - primero + 1;
  if (dias > MAX_DIAS) return { outOfRange: true };
  const from = inicioDelDia(timezone, primero);
  const to = ultimo === hoy ? now : inicioDelDia(timezone, ultimo + 1);
  const prevFrom = inicioDelDia(timezone, primero - dias);
  const prevTo = new Date(Math.min(from.getTime(), to.getTime() - dias * DAY));
  const unidad = dias > 31 ? 'week' : 'day';
  const paso = unidad === 'week' ? 7 : 1;
  const inicio = unidad === 'week' ? primero - ((new Date(primero * DAY).getUTCDay() + 6) % 7) : primero;
  const cubos: string[] = [];
  for (let d = inicio; d <= ultimo; d += paso) cubos.push(iso(d));
  return { from, to, prevFrom, prevTo, desde: iso(primero), hasta: iso(ultimo), unidad, cubos };
}
