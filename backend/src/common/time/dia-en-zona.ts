const HORA = 3_600_000;

/** `now` menos su hora local. Es la medianoche de ese día, salvo si entre ambas cambió la hora: ahí queda corrida ese salto. */
function restarHoraLocal(timeZone: string, now: Date): Date {
  const parts = (tz: string) =>
    Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
        .formatToParts(now)
        .map((p) => [p.type, p.value]),
    );
  let p: Record<string, string>;
  try {
    p = parts(timeZone);
  } catch {
    p = parts('America/Bogota');
  }
  return new Date(now.getTime() - (((+p.hour * 60 + +p.minute) * 60 + +p.second) * 1000 + now.getMilliseconds()));
}

/**
 * Medianoche de hoy en la zona horaria de la cuenta (no la del servidor). Una zona inválida cae a Bogotá.
 * Exacta también el día de un cambio de hora; donde la medianoche no existe, es el primer instante del día.
 */
export function startOfDayInZone(timeZone: string, now = new Date()): Date {
  const aproximada = restarHoraLocal(timeZone, now);
  // Si la hora cambió entre la medianoche y `now`, lo calculado no cae a las 00:00: se ajusta con la hora local de ese instante.
  const sobra = aproximada.getTime() - restarHoraLocal(timeZone, aproximada).getTime();
  const inicio =
    sobra === 0 ? aproximada : new Date(sobra < 12 * HORA ? aproximada.getTime() - sobra : aproximada.getTime() + (24 * HORA - sobra));
  // Donde el reloj retrocede de la 01:00 a las 00:00 (Cuba, Azores) la medianoche ocurre dos veces: vale la primera.
  const antes = new Date(inicio.getTime() - HORA);
  return restarHoraLocal(timeZone, antes).getTime() === antes.getTime() ? antes : inicio;
}

/**
 * Medianoche con la que termina hoy en la zona horaria de la cuenta: hasta ahí llega «hoy» y ahí empieza «mañana».
 * Exacta también la víspera de un cambio de hora, cuando el día siguiente dura 23 o 25 horas.
 */
export function endOfDayInZone(timeZone: string, now = new Date()): Date {
  // 36 horas después del inicio de hoy siempre es mañana, aunque hoy o mañana cambie la hora.
  return startOfDayInZone(timeZone, new Date(startOfDayInZone(timeZone, now).getTime() + 36 * HORA));
}
