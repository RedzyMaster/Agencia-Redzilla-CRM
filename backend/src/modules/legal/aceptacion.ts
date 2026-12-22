import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { VERSION_TERMINOS } from './version.js';

export const FALTA_ACEPTAR = 'Para crear tu cuenta debes aceptar los términos y la política de privacidad. Si ya marcaste la casilla, actualiza la página.';

/** El campo que llega del formulario: solo vale la versión vigente, así nadie queda aceptando un texto que ya cambió. */
export const versionAceptada = z.literal(VERSION_TERMINOS, { error: FALTA_ACEPTAR });

export type ViaDeAcceso = 'correo' | 'google' | 'facebook' | 'invitacion';

/** Deja constancia en la misma transacción que crea el acceso: si algo falla, no queda ni lo uno ni lo otro. */
export async function guardarAceptacion(tx: Prisma.TransactionClient, datos: { accountId: string; userId: string; version: string; via: ViaDeAcceso; acceptedAt?: Date }) {
  await tx.termsAcceptance.create({ data: datos });
}
