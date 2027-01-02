import type { Request, Response } from 'express';
import { env } from '../../config/env.js';

/**
 * Lo que queda anotado en ESTE navegador al aceptar una invitación o registrarse con Google o Facebook. Los enlaces se pueden
 * copiar y mandar a otra persona: nada que venga solo en la dirección vale como «aceptó los términos» ni como «esta es su cuenta».
 */
export const COOKIE_TERMINOS = 'redzy_inv_terminos';
export const COOKIE_FACEBOOK = 'redzy_inv_facebook';
export const COOKIE_REGISTRO_FACEBOOK = 'redzy_reg_facebook';
export const COOKIE_REGISTRO_GOOGLE = 'redzy_reg_google';
const VIDA_MS = 15 * 60_000;

const opciones = () => ({ httpOnly: true, secure: env().NODE_ENV === 'production', sameSite: 'lax' as const, path: '/api/auth' });

export const anotar = (res: Response, nombre: string, valor: string) => res.cookie(nombre, valor, { ...opciones(), maxAge: VIDA_MS });
export const borrar = (res: Response, nombre: string) => res.clearCookie(nombre, opciones());
export const anotado = (req: Request, nombre: string): string | undefined => {
  const v: unknown = req.cookies?.[nombre];
  return typeof v === 'string' ? v : undefined;
};
