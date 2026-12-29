import { endOfDayInZone, startOfDayInZone } from './dia-en-zona.js';

describe('endOfDayInZone', () => {
  it('es la medianoche siguiente en la zona pedida, no en la del servidor', () => {
    // 28 de diciembre, 15:30 en Bogotá; 29 de diciembre, 05:30 en Tokio.
    const ahora = new Date('2026-12-28T20:30:00.000Z');
    expect(endOfDayInZone('America/Bogota', ahora).toISOString()).toBe('2026-12-29T05:00:00.000Z');
    expect(endOfDayInZone('Asia/Tokyo', ahora).toISOString()).toBe('2026-12-29T15:00:00.000Z');
    expect(endOfDayInZone('UTC', ahora).toISOString()).toBe('2026-12-29T00:00:00.000Z');
  });

  it('un segundo antes de la medianoche todavía es hoy; en la medianoche ya es el día siguiente', () => {
    expect(endOfDayInZone('America/Bogota', new Date('2026-12-29T04:59:59.000Z')).toISOString()).toBe('2026-12-29T05:00:00.000Z');
    expect(endOfDayInZone('America/Bogota', new Date('2026-12-29T05:00:00.000Z')).toISOString()).toBe('2026-12-30T05:00:00.000Z');
  });

  it('la víspera de un cambio de hora sigue siendo exacta (Madrid adelanta el 28 de marzo y atrasa el 31 de octubre de 2027)', () => {
    expect(endOfDayInZone('Europe/Madrid', new Date('2027-03-27T12:00:00.000Z')).toISOString()).toBe('2027-03-27T23:00:00.000Z');
    expect(endOfDayInZone('Europe/Madrid', new Date('2027-10-30T12:00:00.000Z')).toISOString()).toBe('2027-10-30T22:00:00.000Z');
  });

  it('donde el reloj retrocede de la 01:00 a las 00:00 y la medianoche ocurre dos veces, vale la primera (Cuba y Azores)', () => {
    expect(endOfDayInZone('America/Havana', new Date('2026-10-31T12:00:00.000Z')).toISOString()).toBe('2026-11-01T04:00:00.000Z');
    expect(endOfDayInZone('Atlantic/Azores', new Date('2026-10-24T12:00:00.000Z')).toISOString()).toBe('2026-10-25T00:00:00.000Z');
  });

  it('zonas con media hora o tres cuartos de desfase (India y Nepal)', () => {
    expect(endOfDayInZone('Asia/Kolkata', new Date('2026-12-28T20:30:00.000Z')).toISOString()).toBe('2026-12-29T18:30:00.000Z');
    expect(endOfDayInZone('Asia/Kathmandu', new Date('2026-12-28T20:30:00.000Z')).toISOString()).toBe('2026-12-29T18:15:00.000Z');
  });

  it('una zona inválida cae a Bogotá, igual que el inicio del día', () => {
    const ahora = new Date('2026-12-28T20:30:00.000Z');
    expect(endOfDayInZone('Zona/Inventada', ahora).toISOString()).toBe('2026-12-29T05:00:00.000Z');
    expect(startOfDayInZone('Zona/Inventada', ahora).toISOString()).toBe('2026-12-28T05:00:00.000Z');
  });
});

describe('startOfDayInZone el mismo día del cambio de hora, después del salto', () => {
  const casos: [string, string, string, string][] = [
    ['Madrid, al adelantar', 'Europe/Madrid', '2027-03-28T15:00:00.000Z', '2027-03-27T23:00:00.000Z'],
    ['Madrid, al atrasar', 'Europe/Madrid', '2027-10-31T15:00:00.000Z', '2027-10-30T22:00:00.000Z'],
    ['Santiago, sin medianoche: el día empieza a la 01:00', 'America/Santiago', '2027-09-05T18:00:00.000Z', '2027-09-05T04:00:00.000Z'],
    ['La Habana, medianoche repetida: vale la primera', 'America/Havana', '2026-11-01T18:00:00.000Z', '2026-11-01T04:00:00.000Z'],
    ['La Habana, en la segunda vuelta de las 00:30', 'America/Havana', '2026-11-01T05:30:00.000Z', '2026-11-01T04:00:00.000Z'],
    ['Azores, medianoche repetida: vale la primera', 'Atlantic/Azores', '2026-10-25T15:00:00.000Z', '2026-10-25T00:00:00.000Z'],
    ['Lord Howe, al adelantar media hora', 'Australia/Lord_Howe', '2027-10-03T04:00:00.000Z', '2027-10-02T13:30:00.000Z'],
    ['Lord Howe, al atrasar media hora', 'Australia/Lord_Howe', '2027-04-04T04:00:00.000Z', '2027-04-03T13:00:00.000Z'],
  ];

  it.each(casos)('%s', (_nombre, zona, ahora, inicio) => {
    expect(startOfDayInZone(zona, new Date(ahora)).toISOString()).toBe(inicio);
  });
});
