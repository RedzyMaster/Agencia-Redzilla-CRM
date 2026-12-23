import { describe, expect, it } from 'vitest';
import { DIAS_DE_PRUEBA, diaDeLaPrueba, esPlanDemo, planTrasPago, vencimientoDePrueba } from './suscripcion.js';

const d = (s: string) => new Date(`${s}T12:00:00.000Z`);

describe('plan tras el pago', () => {
  it('la demo pasa a Básico, escrita como se escriba', () => {
    expect(planTrasPago('Demo')).toBe('Básico');
    expect(planTrasPago(' DEMO ')).toBe('Básico');
    expect(esPlanDemo('demo')).toBe(true);
  });
  it('otro plan conserva su nombre', () => {
    expect(planTrasPago('Profesional')).toBe('Profesional');
    expect(esPlanDemo('Básico')).toBe(false);
  });
});

describe('prueba gratuita de 5 días (A2)', () => {
  it('dura 5 días', () => expect(DIAS_DE_PRUEBA).toBe(5));
  it('vence 5 días completos después del registro', () => {
    expect(vencimientoDePrueba(d('2027-03-10'))).toEqual(d('2027-03-15'));
  });
  it('el día 4 de la prueba quedan 2 días y el día 5 queda 1', () => {
    const inicio = d('2027-03-10');
    const vence = vencimientoDePrueba(inicio);
    expect(diaDeLaPrueba(vence, new Date(inicio.getTime() + 2.5 * 86_400_000))).toBe(3);
    expect(diaDeLaPrueba(vence, new Date(inicio.getTime() + 3.5 * 86_400_000))).toBe(4);
    expect(diaDeLaPrueba(vence, new Date(inicio.getTime() + 4.5 * 86_400_000))).toBe(5);
    expect(diaDeLaPrueba(vence, new Date(inicio.getTime() + 0.5 * 86_400_000))).toBe(1);
  });
  it('vencida o sin fecha no tiene día de prueba', () => {
    expect(diaDeLaPrueba(d('2027-03-15'), d('2027-03-16'))).toBeNull();
    expect(diaDeLaPrueba(null, d('2027-03-16'))).toBeNull();
  });
});
