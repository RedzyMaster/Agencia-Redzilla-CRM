import { enHorario, leerReglas, REGLAS_POR_DEFECTO, reglasSchema } from './reglas-de-reparto.js';

const HORARIO = { dias: [1, 2, 3, 4, 5], desde: '08:00', hasta: '18:00' };

describe('Reglas de reparto', () => {
  it('sin nada guardado, o con algo ilegible, quedan las de siempre', () => {
    expect(leerReglas(null)).toEqual(REGLAS_POR_DEFECTO);
    expect(leerReglas({ modo: 'inventado' })).toEqual(REGLAS_POR_DEFECTO);
    expect(leerReglas({ tope: 3 })).toEqual({ ...REGLAS_POR_DEFECTO, tope: 3 });
  });

  it('rechaza un horario que cierra antes de abrir y un tope de cero', () => {
    expect(reglasSchema.safeParse({ ...REGLAS_POR_DEFECTO, horario: { ...HORARIO, hasta: '07:00' } }).success).toBe(false);
    expect(reglasSchema.safeParse({ ...REGLAS_POR_DEFECTO, tope: 0 }).success).toBe(false);
  });

  it('mira el horario en la zona de la cuenta, con apertura incluida y cierre excluido', () => {
    const bogota = (iso: string) => enHorario(HORARIO, new Date(iso), 'America/Bogota');
    // 2026-12-31 es jueves; Bogotá va 5 horas detrás de UTC.
    expect(bogota('2026-12-31T13:00:00Z')).toBe(true);
    expect(bogota('2026-12-31T12:59:00Z')).toBe(false);
    expect(bogota('2026-12-31T23:00:00Z')).toBe(false);
    expect(bogota('2027-01-02T15:00:00Z')).toBe(false); // sábado
    expect(enHorario(null, new Date(), 'America/Bogota')).toBe(true);
  });
});
