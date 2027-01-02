import type { PermisosPropios } from "@/features/auth/permisos";
import type { AccountRole } from "@/features/auth/types";

export type Presence = "ONLINE" | "BUSY" | "OFFLINE";


export interface Member {
  id: string;
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: AccountRole;
  presence: Presence;
  attentionScore: number;
  isActive: boolean;
  /** Puede crear, editar y borrar plantillas de WhatsApp (propietario y administrador siempre pueden). */
  canManageTemplates: boolean;
  /** Puede ver, crear y cancelar difusiones (propietario y administrador siempre pueden; el observador nunca). */
  canSendBroadcasts: boolean;
  /** Rol «Personalizado»: solo lo ven propietario, administrador y la propia persona. */
  permisos?: PermisosPropios | null;
  /** Canales que puede ver; vacío = todos. */
  channelIds?: string[];
  lastSeenAt: string | null;
}


/** Permisos extra que se conceden a gerentes y asesores. */
export interface Permisos {
  canManageTemplates: boolean;
  canSendBroadcasts: boolean;
}

export type PermisosDeInvitado = Partial<Permisos> & { permisos?: PermisosPropios; channelIds?: string[] };

export interface Invitacion extends Permisos {
  id: string;
  email: string;
  role: AccountRole;
  expiresAt: string;
  permisos?: PermisosPropios | null;
  channelIds?: string[];
  /** La envió quien está mirando. */
  propia?: boolean;
}

export interface Carga {
  userId: string;
  open: number;
  waiting: number;
}

export interface FichaDeMiembro {
  member: Pick<Member, "id" | "userId" | "name" | "email" | "avatarUrl" | "role" | "isActive" | "presence" | "lastSeenAt" | "canManageTemplates" | "canSendBroadcasts" | "permisos" | "channelIds">;
  /** Con qué entra. Nunca trae la contraseña. */
  access: { password: boolean; google: string | null; facebook: string | null };
  devices: number;
  nameEditable: boolean;
  figures: { open: number; waiting: number; answered: number; responseMinutes: number | null };
  channels: { type: string; count: number }[];
  /** Los canales de la cuenta, para filtrar las cifras. */
  canales: { id: string; type: string; name: string; number: string | null }[];
  connections: { before: Presence | null; changes: { presence: Presence; at: string }[] };
}

/** Filtro de las cifras de la ficha: un tipo de canal entero o un canal (número). */
export interface FiltroDeCanal {
  channelType?: string;
  channelId?: string;
}

export const PRESENCE_LABEL: Record<Presence, string> = { ONLINE: "Conectado", BUSY: "Ocupado", OFFLINE: "Desconectado" };

export const PRESENCE_COLOR: Record<Presence, string> = { ONLINE: "#16a34a", BUSY: "#d97706", OFFLINE: "#a1a1aa" };

export type ModoDeReparto = "menos" | "turnos" | "primero" | "mano";

export interface ReglasDeReparto {
  modo: ModoDeReparto;
  soloConectados: boolean;
  tope: number | null;
  horario: { dias: number[]; desde: string; hasta: string } | null;
  repartirNuevos: boolean;
  alDesconectarse: "conserva" | "pasa";
  alVolver: "misma" | "repartir";
  noReciben: string[];
  /** Sin nadie disponible: a qué equipo pasa el chat; `null` = espera. */
  siNadie: string | null;
}

export interface Asignacion {
  id: string;
  conversationId: string;
  fromName: string | null;
  toName: string | null;
  reason: "ROUND_ROBIN" | "MANUAL" | "SLA_BREACH" | "HANDOFF" | "COVERAGE";
  createdAt: string;
}

export interface Equipo {
  id: string;
  name: string;
  description: string | null;
  color: string;
  /** Imagen del equipo (JPEG dentro del dato); sin ella se ve el color. */
  image: string | null;
  /** Canales cuyos chats son de este equipo. */
  channelIds: string[];
  userIds: string[];
  /** Reglas de reparto propias; sin valor, las del negocio. */
  routingRules: ReglasDeReparto | null;
}

export type DatosDeEquipo = Pick<Equipo, "name" | "description" | "color" | "image" | "channelIds" | "userIds">;

export interface CifrasDeEquipo {
  teamId: string;
  clientes: number;
  abiertos: number;
  sinResponder: number;
}
