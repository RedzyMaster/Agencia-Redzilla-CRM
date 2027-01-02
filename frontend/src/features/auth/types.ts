import type { PermisosPropios } from "./permisos";

export type AccountRole = "OWNER" | "ADMIN" | "MANAGER" | "ADVISOR" | "VIEWER";

export interface Branding {
  primaryColor?: string;
  logoUrl?: string;
  productName?: string;
}

export interface SessionAccount {
  id: string;
  name: string;
  slug: string;
  role: AccountRole;
  status: "ACTIVE" | "SUSPENDED";
  saleLabel: string;
  /** Plan de suscripción de la cuenta. */
  plan: string;
  /** Fecha de corte del plan (ISO); sin fecha, el plan está al día. */
  planVenceEl: string | null;
  /** Cada cuánto se renueva: MENSUAL, TRIMESTRAL, SEMESTRAL o ANUAL. */
  planPeriodo: string;
  /** R1 · La cuenta ve la versión recortada (Básico y prueba). La regla está en el servidor. */
  basico?: boolean;
  /** Enlace al grupo de WhatsApp de soporte de la cuenta. Todavía no lo envía el servidor: lo crea A7. */
  grupoSoporteUrl?: string | null;
  /** Primer número de WhatsApp conectado (para el selector de cuenta); `null` si no hay. */
  phone: string | null;
  currency: string;
  branding: Branding | null;
  agency: { id: string; name: string; branding: Branding | null };
  /** G3 · Entra por ser del equipo de la plataforma (no es miembro): para verla se indica el motivo, que queda anotado. */
  porOperador?: boolean;
  /** Rol «Personalizado»: sus interruptores. `null` o ausente = manda el rol. */
  permisos?: PermisosPropios | null;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  isPlatformAdmin: boolean;
  /** Ya vio la ventana de bienvenida (C1): sale una sola vez por persona. */
  bienvenidaVista: boolean;
  /** Ya terminó o saltó el tour de bienvenida (C4): «Repetir tour» en Ayuda no lo borra. */
  tourVisto?: boolean;
  /** P4 · Su WhatsApp con indicativo (+573001234567), para los avisos de cobro. Sin número = pendiente. */
  whatsapp?: string | null;
  /** Tiene contraseña. Quien entró solo con Google puede no tenerla todavía (A8). */
  tienePassword: boolean;
  /** La contraseña está en uso para esta persona (encendida en el servidor, o es del equipo de la plataforma). */
  usaClave?: boolean;
  /** Entra con su cuenta de Google. */
  conGoogle: boolean;
  accounts: SessionAccount[];
  agencies: { id: string; name: string; slug: string }[];
}

export interface AuthResponse {
  accessToken: string;
  expiresIn: number;
  user: SessionUser;
}

export const ROLE_LABEL: Record<AccountRole, string> = {
  OWNER: "Propietario",
  ADMIN: "Administrador",
  MANAGER: "Gerente",
  ADVISOR: "Asesor",
  VIEWER: "Observador",
};
