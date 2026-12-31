import { describe, expect, it } from 'vitest';
import { enHorario, minutosConectado, paisDelTelefono, percentil, porcentaje, quienContesto, reparto } from './informes.calculos.js';

const a = (hora: string) => new Date(`2026-12-01T${hora}:00Z`);

describe('cuentas de Informes', () => {
  it('saca el país del indicativo, con República Dominicana antes que el 1', () => {
    expect(paisDelTelefono('+57 300 123 4567')).toBe('Colombia');
    expect(paisDelTelefono('18095551234')).toBe('República Dominicana');
    expect(paisDelTelefono('12025551234')).toBe('Estados Unidos y Canadá');
    expect(paisDelTelefono(null)).toBe('Sin país');
    expect(paisDelTelefono('123')).toBe('Sin país');
  });

  it('percentiles y porcentajes sin datos no inventan cifras', () => {
    expect(percentil([], 0.5)).toBeNull();
    expect(percentil([10, 2, 4], 0.5)).toBe(4);
    expect(porcentaje(1, 0)).toBeNull();
    expect(porcentaje(1, 3)).toBe(33);
  });

  it('dice quién contestó', () => {
    expect([quienContesto(true, true), quienContesto(true, false), quienContesto(false, true), quienContesto(false, false)]).toEqual(['paso', 'ia', 'equipo', 'sin']);
  });

  it('reparte los tiempos en cubetas, con los sin respuesta aparte', () => {
    expect(reparto([0.5, 3, 10, 40, 90, null])).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it('horario de lunes a sábado de 8 a 18', () => {
    expect([enHorario(1, 8), enHorario(6, 17), enHorario(7, 10), enHorario(2, 18)]).toEqual([true, true, false, false]);
  });

  it('suma el tiempo disponible y no cuenta más de 12 horas seguidas', () => {
    const cambios = [
      { userId: 'u', presence: 'ONLINE', createdAt: a('08:00') },
      { userId: 'u', presence: 'ONLINE', createdAt: a('08:30') },
      { userId: 'u', presence: 'AWAY', createdAt: a('09:00') },
      { userId: 'v', presence: 'ONLINE', createdAt: a('00:00') },
    ];
    const total = minutosConectado(cambios, a('23:00'));
    expect(total.get('u')).toBe(60);
    expect(total.get('v')).toBe(720);
  });
});
