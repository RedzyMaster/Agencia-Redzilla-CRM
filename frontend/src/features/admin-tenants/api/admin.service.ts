import { api } from "@/lib/api/client";
import type { Branding } from "@/features/auth/types";
import type { UsageReport } from "@/features/ai-agent/api/ai-agent.service";

export interface AdminAgency {
  id: string;
  name: string;
  slug: string;
  status: "ACTIVE" | "SUSPENDED";
  branding: Branding | null;
  accountCount: number;
  createdAt: string;
}

/** A6 · Estado de una cuenta, calculado en el servidor: «vencida» es la bloqueada por falta de pago (puede entrar a pagar); «suspendida» la cortó el equipo a mano. */
export type EstadoDeCuenta = "EN_PRUEBA" | "ACTIVA" | "VENCIDA" | "SUSPENDIDA";

export interface AdminPayment {
  id: string;
  /** PENDING | APPROVED | REJECTED | MISMATCH (Bold avisó otro valor: no se activó nada). */
  status: string;
  amountCop: number;
  months: number;
  reference: string;
  boldPaymentId: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  paidAt: string | null;
  failureReason: string | null;
  createdAt: string;
}

/** A6 · Un plan del catálogo: precio mensual (null = por definir) y los tres topes. El tope diario de IA no va aquí (está en «IA de la plataforma»). */
export interface PlanDelCatalogo {
  plan: string;
  maxChannels: number;
  maxUsers: number;
  maxActiveContacts: number;
  monthlyPriceCop: number | null;
}

export interface AdminAccount {
  id: string;
  name: string;
  slug: string;
  status: "ACTIVE" | "SUSPENDED";
  niche: string | null;
  plan: string;
  planVenceEl: string | null;
  planPeriodo: string;
  estado: EstadoDeCuenta;
  /** Días que le quedan (un día a medias cuenta como uno); 0 si venció; null si no tiene fecha de renovación. */
  diasRestantes: number | null;
  agency: { id: string; name: string };
  counts: { memberships: number; persons: number; conversations: number; channels: number };
  aiSpendMonthUsd: number;
  /** Cómo conecta WhatsApp la cuenta: API oficial y/o coexistencia (vacío si no tiene WhatsApp). */
  whatsappModes: ("API" | "COEXISTENCE")[];
  createdAt: string;
}

export interface ModelPrice {
  id: string;
  provider: string;
  model: string;
  inputPerMTok: string;
  outputPerMTok: string;
  cachedPerMTok: string;
  effectiveFrom: string;
}

export type KeySlot = "PRIMARY" | "BACKUP";

export interface PlatformKeySlot {
  slot: KeySlot;
  set: boolean;
  /** Solo el final de la llave (••••1234): la llave completa nunca sale del servidor. */
  masked: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
  lastTestOk: boolean | null;
  lastTestAt: string | null;
}

export interface PlatformKeyProvider {
  provider: string;
  label: string;
  free: boolean;
  slots: PlatformKeySlot[];
  serverHasKey: boolean;
  source: "panel" | "servidor" | "ninguna";
  /** Modelo de la IA de arranque; `null` si ese proveedor no forma parte de ella. */
  model: string | null;
  models: string[];
}

export interface PlatformKeysOverview {
  providers: PlatformKeyProvider[];
  changes: { id: string; provider: string; slot: string; action: "SET" | "REMOVE" | "TEST" | "MODEL"; ok: boolean | null; by: string | null; at: string }[];
}

export interface PlanCaps {
  defaultCap: number;
  plans: { plan: string; dailyCap: number | null; accounts: number }[];
}

export interface PlatformAiAccount {
  id: string;
  name: string;
  plan: string;
  status: "ACTIVE" | "SUSPENDED";
  internal: boolean;
  via: "ARRANQUE" | "PROPIA";
  callsToday: number;
  dailyCap: number;
}

const PLATAFORMA = "/admin/ai/platform";

/** P4 · Un aviso de WhatsApp anotado como «sin número». */
export interface AvisoSinNumero {
  accountId: string;
  accountName: string;
  tipo: string;
  periodo: string;
  createdAt: string;
}

/** X5 · Sesión de soporte del operador en una cuenta ajena, tal como la decide el servidor. */
export interface EstadoDeSoporte {
  cuenta: { id: string; name: string };
  vigente: boolean;
  /** Cuándo caduca la entrada (ISO). */
  venceEl: string | null;
  /** Hasta cuándo puede escribir (ISO); `null` = solo lectura. */
  escribeHasta: string | null;
}

export const adminService = {
  platformKeys: () => api.get<PlatformKeysOverview>(`${PLATAFORMA}/keys`, { noAccount: true }),
  setPlatformKey: (provider: string, slot: KeySlot, key: string) => api.put<{ masked: string }>(`${PLATAFORMA}/keys/${provider}/${slot}`, { key }, { noAccount: true }),
  removePlatformKey: (provider: string, slot: KeySlot) => api.delete(`${PLATAFORMA}/keys/${provider}/${slot}`, { noAccount: true }),
  testPlatformKey: (provider: string, slot: KeySlot) => api.post<{ ok: boolean; ms: number; error?: string }>(`${PLATAFORMA}/keys/${provider}/${slot}/test`, {}, { noAccount: true }),
  setPlatformModel: (provider: string, model: string) => api.put<{ model: string }>(`${PLATAFORMA}/models/${provider}`, { model }, { noAccount: true }),
  planCaps: () => api.get<PlanCaps>(`${PLATAFORMA}/plan-caps`, { noAccount: true }),
  setPlanCap: (plan: string, dailyCap: number) => api.put(`${PLATAFORMA}/plan-caps/${encodeURIComponent(plan)}`, { dailyCap }, { noAccount: true }),
  platformAccounts: () => api.get<PlatformAiAccount[]>(`${PLATAFORMA}/accounts`, { noAccount: true }),
  agencies: () => api.get<AdminAgency[]>("/admin/agencies", { noAccount: true }),
  createAgency: (data: { name: string; slug: string; branding?: Branding }) => api.post<AdminAgency>("/admin/agencies", data, { noAccount: true }),
  accounts: (agencyId?: string) => api.get<AdminAccount[]>("/admin/accounts", { query: { agencyId }, noAccount: true }),
  createAccount: (data: { agencyId: string; name: string; slug: string; niche?: string; ownerEmail: string; ownerName: string; ownerPassword?: string }) =>
    api.post<{ account: AdminAccount; invitationToken?: string }>("/admin/accounts", data, { noAccount: true }),
  /** A6 · Las tres acciones del equipo: cada una pide su motivo y queda con autor en la auditoría. */
  suspendAccount: (id: string, motivo: string) => api.post(`/admin/accounts/${id}/suspender`, { motivo }, { noAccount: true }),
  extendTrial: (id: string, dias: number, motivo: string) => api.post(`/admin/accounts/${id}/extender-prueba`, { dias, motivo }, { noAccount: true }),
  activateAccount: (id: string, hasta: string, motivo: string) => api.post(`/admin/accounts/${id}/activar`, { hasta, motivo }, { noAccount: true }),
  /** G3 · Entrar a ver una empresa: pide el motivo y lo anota; el servidor no deja pasar sin esto al operador que no es miembro. */
  enterAccount: (id: string, motivo: string) => api.post<{ ok: boolean }>(`/admin/accounts/${id}/entrar`, { motivo }, { noAccount: true }),
  /** X5 · Cómo está la sesión de soporte del operador en esa empresa. */
  soporte: (id: string) => api.get<EstadoDeSoporte>(`/admin/accounts/${id}/soporte`, { noAccount: true }),
  /** X5 · Permiso de escritura de la sesión de soporte: pide su motivo, dura 30 minutos y queda anotado. */
  pedirPermisoDeEscritura: (id: string, motivo: string) => api.post<EstadoDeSoporte>(`/admin/accounts/${id}/permiso-escritura`, { motivo }, { noAccount: true }),
  /** X5 · Salir de la empresa: la entrada deja de valer en ese momento. */
  salirDeCuenta: (id: string) => api.post<{ ok: boolean }>(`/admin/accounts/${id}/salir`, {}, { noAccount: true }),
  auditoria: (q: ConsultaAuditoria) => api.get<PaginaAuditoria>("/admin/auditoria", { query: q, noAccount: true }),
  filtrosDeAuditoria: () => api.get<FiltrosAuditoria>("/admin/auditoria/filtros", { noAccount: true }),
  plans: () => api.get<{ items: PlanDelCatalogo[] }>("/admin/plans", { noAccount: true }),
  savePlan: (plan: string, data: Omit<PlanDelCatalogo, "plan">) => api.put<PlanDelCatalogo>(`/admin/plans/${encodeURIComponent(plan)}`, data, { noAccount: true }),
  /** P4 · Avisos de WhatsApp que no salieron porque el dueño de la empresa no dejó su número. */
  avisosSinNumero: () => api.get<{ items: AvisoSinNumero[] }>("/admin/avisos-soporte/sin-numero", { noAccount: true }),
  accountPayments: (id: string) => api.get<{ items: AdminPayment[] }>(`/admin/accounts/${id}/pagos`, { noAccount: true }),
  setAccountPlan: (id: string, plan: string) => api.patch(`/admin/accounts/${id}/plan`, { plan }, { noAccount: true }),
  setAccountPlanPeriod: (id: string, periodo: string) => api.patch(`/admin/accounts/${id}/plan-periodo`, { periodo }, { noAccount: true }),
  setAccountPlanDue: (id: string, vence: string | null) => api.patch(`/admin/accounts/${id}/plan-vence`, { vence }, { noAccount: true }),
  usage: (q: { from?: string; accountId?: string }) => api.get<UsageReport>("/admin/ai/usage", { query: q, noAccount: true }),
  prices: () => api.get<ModelPrice[]>("/admin/ai/prices", { noAccount: true }),
  setPrice: (data: { provider: string; model: string; inputPerMTok: number; outputPerMTok: number; cachedPerMTok?: number }) => api.post<ModelPrice>("/admin/ai/prices", data, { noAccount: true }),
};

/** G3 · Una anotación de lo que hizo el equipo de Redzy. */
export interface AnotacionDelEquipo {
  id: string;
  at: string;
  accion: string;
  etiqueta: string;
  persona: { id: string; name: string; email: string } | null;
  cuenta: { id: string; name: string } | null;
  motivo: string | null;
  detalle: string | null;
}

export interface PaginaAuditoria {
  items: AnotacionDelEquipo[];
  siguiente: string | null;
}

export type ConsultaAuditoria = {
  cuentaId?: string;
  personaId?: string;
  accion?: string;
  desde?: string;
  hasta?: string;
  cursor?: string;
  limite?: number;
};

export interface FiltrosAuditoria {
  equipo: { id: string; name: string; email: string }[];
  acciones: { codigo: string; etiqueta: string }[];
}
