import { randomBytes, createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { VERSION_TERMINOS } from '../legal/version.js';
import { env } from '../../config/env.js';

/**
 * A8 · Lo que Redzy recuerda entre «ir a Google» y «volver de Google». Vive en una cookie que solo lee el servidor,
 * dura 10 minutos y se borra al volver. `state` protege de que alguien te mande a entrar a SU cuenta; `nonce`, de que se
 * repita una identidad vieja; `verifier`, de que otro canjee el código (PKCE).
 */
export const GOOGLE_COOKIE = 'redzy_google';
const VIDA_MS = 10 * 60_000;

/** Pantallas a las que puede volver la persona: una lista cerrada, nunca una dirección que llegue en la petición. */
export const ORIGENES = ['login', 'registro', 'invitacion'] as const;
export type Origen = (typeof ORIGENES)[number];

/** El enlace de invitación desde el que se salió, y si ya aceptó los términos (solo se le piden al propietario). */
export interface DeInvitacion {
  token: string;
  terminos: boolean;
}
const TOKEN_INVITACION = /^[A-Za-z0-9_-]{10,200}$/;
export const invitacionEnCookie = (i?: DeInvitacion) => (i ? `.${i.token}.${i.terminos ? 1 : 0}` : '');
/** `null` si lo que queda de la cookie no corresponde al origen. */
export function leerInvitacion(origen: string, resto: string[]): { invitacion?: DeInvitacion } | null {
  if (origen !== 'invitacion') return resto.length ? null : {};
  const [token, terminos, ...sobra] = resto;
  if (sobra.length || !token || !TOKEN_INVITACION.test(token) || (terminos !== '0' && terminos !== '1')) return null;
  return { invitacion: { token, terminos: terminos === '1' } };
}

/** Lo que llega en la dirección al empezar desde una invitación. */
export const consultaDeInicio = {
  invitacion: z.string().regex(TOKEN_INVITACION).optional(),
  terminos: z.string().max(40).optional(),
};
export const conInvitacion = (q: { from: Origen; invitacion?: string }) => q.from !== 'invitacion' || !!q.invitacion;
export const deInvitacion = (q: { invitacion?: string; terminos?: string }): DeInvitacion | undefined =>
  q.invitacion ? { token: q.invitacion, terminos: q.terminos === VERSION_TERMINOS } : undefined;

export interface GoogleFlow {
  state: string;
  nonce: string;
  verifier: string;
  origen: Origen;
  invitacion?: DeInvitacion;
}

const aleatorio = () => randomBytes(32).toString('base64url');

export function newFlow(origen: Origen, invitacion?: DeInvitacion): GoogleFlow {
  return { state: aleatorio(), nonce: aleatorio(), verifier: aleatorio(), origen, ...(origen === 'invitacion' && invitacion ? { invitacion } : {}) };
}

export const challengeOf = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

const BASE64URL = /^[A-Za-z0-9_-]{20,100}$/;

export function parseFlow(raw: unknown): GoogleFlow | null {
  if (typeof raw !== 'string') return null;
  const [state, nonce, verifier, origen, ...resto] = raw.split('.');
  if (!state || !nonce || !verifier) return null;
  if (![state, nonce, verifier].every((p) => BASE64URL.test(p))) return null;
  if (!(ORIGENES as readonly string[]).includes(origen ?? '')) return null;
  const extra = leerInvitacion(origen!, resto);
  return extra && { state, nonce, verifier, origen: origen as Origen, ...extra };
}

const opciones = () => ({
  httpOnly: true,
  secure: env().NODE_ENV === 'production',
  // «lax»: la cookie viaja en la vuelta desde Google (una navegación de arriba a otra), no en peticiones de terceros.
  sameSite: 'lax' as const,
  path: '/api/auth/google',
});

export function setFlowCookie(res: Response, flow: GoogleFlow) {
  res.cookie(GOOGLE_COOKIE, [flow.state, flow.nonce, flow.verifier, flow.origen].join('.') + invitacionEnCookie(flow.invitacion), { ...opciones(), maxAge: VIDA_MS });
}

export function clearFlowCookie(res: Response) {
  res.clearCookie(GOOGLE_COOKIE, opciones());
}

export const readFlow = (req: Request) => parseFlow(req.cookies?.[GOOGLE_COOKIE]);
