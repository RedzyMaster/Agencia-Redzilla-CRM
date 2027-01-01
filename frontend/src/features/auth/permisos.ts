import { ROLE_LABEL, type AccountRole } from "./types";

/** Rol «Personalizado»: un asesor con sus propios interruptores. Es la misma lista que valida el servidor. */
export type Permiso = "responder" | "asignar" | "etiquetas" | "eliminarContactos" | "plantillas" | "difusiones" | "verAsesores" | "invitar" | "bot" | "auditoria";
export type Alcance = "todos" | "equipos" | "suyos";
export interface PermisosPropios {
  acciones: Permiso[];
  ve: Alcance;
}

export const GRUPOS_DE_PERMISOS: { titulo: string; permisos: [Permiso, string][] }[] = [
  { titulo: "Atención", permisos: [["responder", "Responder clientes"], ["asignar", "Asignar chats"], ["etiquetas", "Etiquetas"], ["eliminarContactos", "Eliminar contactos"]] },
  { titulo: "Envíos", permisos: [["plantillas", "Crear plantillas"], ["difusiones", "Enviar difusiones"]] },
  { titulo: "Equipo", permisos: [["verAsesores", "Ver asesores"], ["invitar", "Invitar personas"]] },
  { titulo: "Negocio", permisos: [["bot", "Modificar el bot"], ["auditoria", "Ver auditoría"]] },
];

export const ALCANCES: [Alcance, string][] = [
  ["todos", "Todos"],
  ["equipos", "Los de sus equipos"],
  ["suyos", "Solo los suyos"],
];

/** Con lo que empieza alguien al pasar a Personalizado: lo mismo que un asesor. */
export const COMO_UN_ASESOR: PermisosPropios = { acciones: ["responder", "etiquetas", "plantillas", "difusiones"], ve: "suyos" };

type Quien = { role?: AccountRole; permisos?: PermisosPropios | null } | null | undefined;

/** Quien tiene permisos propios puede lo que tenga encendido; los demás, lo que diga su rol. */
export function puede(quien: Quien, permiso: Permiso, segunRol: boolean): boolean {
  return quien?.permisos ? quien.permisos.acciones.includes(permiso) : segunRol;
}

export function nombreDeRol(quien: { role: AccountRole; permisos?: PermisosPropios | null }): string {
  return quien.permisos ? "Personalizado" : ROLE_LABEL[quien.role];
}
