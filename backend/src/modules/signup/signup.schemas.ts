import { z } from 'zod';
import { emailField, seisNumeros, tokenField } from '../auth/auth.schemas.js';
import { versionAceptada } from '../legal/aceptacion.js';

export const registerSchema = z.object({
  businessName: z.string().trim().min(2, 'Escribe el nombre de tu negocio').max(80, 'El nombre es demasiado largo'),
  email: emailField,
  termsVersion: versionAceptada,
});
export type RegisterInput = z.infer<typeof registerSchema>;

/** Con `codigo` se crea la cuenta sin contraseña; `password` solo sirve a los enlaces que ya se habían enviado. */
export const verifySchema = z.object({ token: tokenField, codigo: seisNumeros.optional(), password: z.string().min(1, 'Escribe tu contraseña').max(200).optional() });
export type VerifyInput = z.infer<typeof verifySchema>;
export const reenviarSchema = z.object({ token: tokenField });
export type ReenviarInput = z.infer<typeof reenviarSchema>;
