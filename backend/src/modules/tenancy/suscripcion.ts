/** Lo que cambia en la cuenta cuando se confirma un pago de suscripción (A3). Funciones puras: se prueban sin base de datos. */

const limpio = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** ¿Está en el plan de prueba? Se escriba como se escriba («Demo», « DEMO »). */
export const esPlanDemo = (plan: string) => limpio(plan) === 'demo';

/** Plan que deja un pago aprobado: la demo pasa a «Básico»; cualquier otro conserva su nombre. La fecha la calcula `calcularCobro`. */
export const planTrasPago = (plan: string) => (esPlanDemo(plan) ? 'Básico' : plan);

/** A2 · Toda cuenta nueva nace en prueba gratuita por esta cantidad de días. */
export const DIAS_DE_PRUEBA = 5;
const DIA_MS = 86_400_000;

/** Cuándo vence la prueba de una cuenta que se registra en `ahora`. */
export function vencimientoDePrueba(ahora: Date): Date {
  return new Date(ahora.getTime() + DIAS_DE_PRUEBA * DIA_MS);
}

/**
 * Qué día de la prueba va la cuenta (1 a 5), o null si ya venció o no tiene fecha. Es 6 menos los días que le quedan,
 * contados igual que el contador de la pantalla («Te quedan N días»): el día 4 quedan 2 y el día 5 queda 1.
 */
export function diaDeLaPrueba(venceEl: Date | null, ahora: Date): number | null {
  if (!venceEl) return null;
  const quedan = Math.ceil((venceEl.getTime() - ahora.getTime()) / DIA_MS);
  if (quedan < 1 || quedan > DIAS_DE_PRUEBA) return null;
  return DIAS_DE_PRUEBA + 1 - quedan;
}
