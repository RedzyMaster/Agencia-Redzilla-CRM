const HORA = 3_600_000;

/** Medianoche de hoy en la zona horaria de la cuenta (no la del servidor). Una zona inválida cae a Bogotá. */
export function startOfDayInZone(timeZone: string, now = new Date()): Date {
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
 * Medianoche con la que termina hoy en la zona horaria de la cuenta: hasta ahí llega «hoy» y ahí empieza «mañana».
 * Exacta también la víspera de un cambio de hora, cuando el día siguiente dura 23 o 25 horas, y donde la medianoche se repite.
 */
export function endOfDayInZone(timeZone: string, now = new Date()): Date {
  // El mediodía de mañana cae dentro del día siguiente aunque hoy o mañana cambie la hora.
  const mananaAlMediodia = new Date(startOfDayInZone(timeZone, now).getTime() + 36 * HORA);
  const fin = startOfDayInZone(timeZone, mananaAlMediodia);
  // Si mañana cambia la hora antes del mediodía, la resta queda corrida una hora: se ajusta con la hora local de ese instante.
  const sobra = fin.getTime() - startOfDayInZone(timeZone, fin).getTime();
  if (sobra === 0) {
    // Donde el reloj retrocede de la 01:00 a las 00:00 (Cuba, Azores) la medianoche ocurre dos veces: vale la primera.
    const antes = new Date(fin.getTime() - HORA);
    return startOfDayInZone(timeZone, antes).getTime() === antes.getTime() ? antes : fin;
  }
  return new Date(sobra < 12 * HORA ? fin.getTime() - sobra : fin.getTime() + (24 * HORA - sobra));
}
