/**
 * Rol «Personalizado»: parte de un asesor (role = ADVISOR) y lleva sus propios interruptores y su alcance de chats y contactos.
 * Sin permisos propios (`null`) manda el rol de siempre.
 */
import { z } from 'zod';

export const PERMISOS = ['responder', 'asignar', 'etiquetas', 'eliminarContactos', 'plantillas', 'difusiones', 'verAsesores', 'invitar', 'bot', 'auditoria'] as const;
export type Permiso = (typeof PERMISOS)[number];

export const ALCANCES = ['todos', 'equipos', 'suyos'] as const;

export const permisosSchema = z.object({ acciones: z.array(z.enum(PERMISOS)).max(PERMISOS.length), ve: z.enum(ALCANCES) });
export type PermisosPropios = z.infer<typeof permisosSchema>;

export function leerPermisos(guardado: unknown): PermisosPropios | null {
  if (!guardado) return null;
  const leido = permisosSchema.safeParse(guardado);
  // Algo guardado que no se entiende no da permisos: lo mínimo.
  return leido.success ? leido.data : { acciones: [], ve: 'suyos' };
}

/** Quien tiene permisos propios puede lo que tenga encendido; los demás, lo que diga su rol. */
export function puede(quien: { permisos?: PermisosPropios | null }, permiso: Permiso, segunRol: boolean): boolean {
  return quien.permisos ? quien.permisos.acciones.includes(permiso) : segunRol;
}

/** ¿Entra en el reparto de chats? Quien no puede responder, no. */
export function atiendeChats(miembro: { permisos?: unknown; role?: string }): boolean {
  const propios = miembro.role === 'ADVISOR' ? leerPermisos(miembro.permisos) : null;
  return !propios || propios.acciones.includes('responder');
}

/**
 * Lo que recibe alguien invitado por quien solo tiene permiso de «invitar personas»: lo de un asesor, sin pasar de lo que
 * tiene quien invita. `null` = asesor completo (quien invita ya tiene todo lo que un asesor puede).
 */
export function permisosDeInvitadoDe(quienInvita: PermisosPropios): PermisosPropios | null {
  const deAsesor: Permiso[] = ['responder', 'etiquetas', 'plantillas', 'difusiones'];
  const comparte = deAsesor.filter((p) => quienInvita.acciones.includes(p));
  return comparte.length === deAsesor.length ? null : { acciones: comparte, ve: 'suyos' };
}
