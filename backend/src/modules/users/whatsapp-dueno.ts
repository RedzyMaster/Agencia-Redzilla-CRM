import { z } from 'zod';

/** Largo (sin el «+») que admite el formato internacional de WhatsApp. */
const MIN_DIGITOS = 8;
const MAX_DIGITOS = 15;
const MENSAJE = 'Escribe el WhatsApp con indicativo del país, por ejemplo +57 300 123 4567.';

/**
 * El WhatsApp del dueño de la cuenta, a formato internacional: «+» y solo dígitos. Devuelve null si no es un número válido.
 * Un celular de Colombia (+57) tiene 10 dígitos y empieza por 3.
 */
export function normalizarWhatsapp(entrada: string): string | null {
  const limpio = entrada.trim().replace(/[\s\-().]/g, '');
  if (!/^\+\d+$/.test(limpio)) return null;
  const digitos = limpio.slice(1);
  if (digitos.length < MIN_DIGITOS || digitos.length > MAX_DIGITOS) return null;
  if (digitos.startsWith('57') && !/^573\d{9}$/.test(digitos)) return null;
  return `+${digitos}`;
}

/** Cuerpo de «guardar mi WhatsApp»: un número válido, o null para quitarlo. */
export const whatsappDuenoSchema = z.object({
  whatsapp: z
    .string()
    .transform((v, ctx) => {
      const n = normalizarWhatsapp(v);
      if (!n) ctx.addIssue({ code: 'custom', message: MENSAJE });
      return n as string;
    })
    .nullable(),
});
export type WhatsappDuenoInput = z.infer<typeof whatsappDuenoSchema>;

/** Para los registros del servidor: nunca el número completo (dato personal). */
export function enmascararWhatsapp(numero: string | null | undefined): string {
  if (!numero) return '';
  return `${numero.slice(0, 3)}${'*'.repeat(Math.max(0, numero.length - 7))}${numero.slice(-4)}`;
}
