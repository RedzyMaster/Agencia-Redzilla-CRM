import { env } from '../../config/env.js';
import { correoHabilitado } from '../../infrastructure/mail/mail.service.js';

export const SIN_CLAVE = 'Ya no se entra con contraseña. Usa el código que llega a tu correo, Google o Facebook.';

/** La contraseña de la app solo vale sin correo en el servidor (no habría código) o si se volvió a encender a propósito. */
export const claveEnUso = () => env().PASSWORD_LOGIN || !correoHabilitado();
