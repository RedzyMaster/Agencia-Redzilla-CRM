import { z } from 'zod';
import { versionAceptada } from '../legal/aceptacion.js';
import { ORIGENES } from './google-state.js';
import { conInvitacion, consultaDeInicio } from '../google-auth/google-state.js';

export const startQuerySchema = z.object({ from: z.enum(ORIGENES).default('login'), ...consultaDeInicio }).refine(conInvitacion, 'Falta la invitación');
export type StartQuery = z.infer<typeof startQuerySchema>;

export const pendingSchema = z.object({ token: z.string().min(10).max(200) });
export type PendingInput = z.infer<typeof pendingSchema>;

export const completeSchema = z.object({
  token: z.string().min(10).max(200),
  businessName: z.string().trim().min(2, 'Escribe el nombre de tu negocio').max(80, 'El nombre es demasiado largo'),
  termsVersion: versionAceptada,
});
export type CompleteInput = z.infer<typeof completeSchema>;
