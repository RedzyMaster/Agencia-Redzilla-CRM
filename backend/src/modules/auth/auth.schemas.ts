import { z } from 'zod';
import { fotoSchema } from '../users/foto.js';
import { versionAceptada } from '../legal/aceptacion.js';

export const emailField = z.string().trim().toLowerCase().max(254).email('Correo inválido');
/** Contraseña nueva. El máximo evita pedirle a argon2 que resuma textos enormes. */
export const newPasswordField = z.string().min(10, 'La contraseña debe tener al menos 10 caracteres').max(200, 'La contraseña es demasiado larga');
export const tokenField = z.string().min(10).max(200);

export const forgotPasswordSchema = z.object({ email: emailField });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({ token: tokenField, password: newPasswordField });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo inválido'),
  password: z.string().min(1, 'Escribe tu contraseña'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const acceptInvitationSchema = z.object({
  /** Opcional. Solo se usa si la persona es nueva. */
  photo: fotoSchema.optional(),
  token: z.string().min(10),
  name: z.string().trim().min(2),
  /** El código que llegó al correo invitado. Sin correo configurado en el servidor, vale la contraseña. */
  codigo: z.string().trim().regex(/^\d{6}$/, 'El código son 6 números').optional(),
  password: z.string().min(10, 'La contraseña debe tener al menos 10 caracteres').max(200).optional(),
  /** El enlace que dejó «Continuar con Facebook»: si el código es bueno, ese Facebook queda unido a la persona. */
  facebook: tokenField.optional(),
  /** S8 · Solo lo exige la invitación de un dueño; se comprueba en el servicio. */
  termsVersion: z.string().max(40).optional(),
});
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;

export const previewInvitationSchema = z.object({ token: z.string().min(10).max(200) });
export const terminosDeInvitacionSchema = z.object({ token: z.string().min(10).max(200), termsVersion: versionAceptada });
export type TerminosDeInvitacionInput = z.infer<typeof terminosDeInvitacionSchema>;
export type PreviewInvitationInput = z.infer<typeof previewInvitationSchema>;

export const seisNumeros = z.string().trim().regex(/^\d{6}$/, 'El código son 6 números');
export const pedirCodigoSchema = z.object({ email: emailField, solicitud: tokenField.optional() });
export type PedirCodigoInput = z.infer<typeof pedirCodigoSchema>;
export const entrarConCodigoSchema = z.object({ email: emailField, codigo: seisNumeros, solicitud: tokenField });
export type EntrarConCodigoInput = z.infer<typeof entrarConCodigoSchema>;

/** X7 · Segundo factor. El código es de 6 cifras o uno de recuperación (XXXXX-XXXXX). */
const codigoField = z.string().trim().min(6, 'Escribe el código').max(20, 'El código es demasiado largo');
const desafioField = z.string().min(10).max(600);
export const codigoSchema = z.object({ desafio: desafioField, codigo: codigoField });
export type CodigoInput = z.infer<typeof codigoSchema>;
export const activarSchema = codigoSchema;
export type ActivarInput = CodigoInput;
export const cambiarTelefonoSchema = z.object({ codigo: codigoField });
export type CambiarTelefonoInput = z.infer<typeof cambiarTelefonoSchema>;
export const reiniciarSegundoFactorSchema = z.object({ motivo: z.string().trim().min(5, 'Escribe el motivo (mínimo 5 letras)').max(300) });
export type ReiniciarSegundoFactorInput = z.infer<typeof reiniciarSegundoFactorSchema>;
