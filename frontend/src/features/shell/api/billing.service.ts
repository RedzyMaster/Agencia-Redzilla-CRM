import { api } from "@/lib/api/client";

export type EstadoDelPago = "PENDING" | "APPROVED" | "REJECTED" | "MISMATCH";

/** Un pago de la suscripción tal como lo entrega la API: es el comprobante que ve la persona. */
export interface PagoDeSuscripcion {
  id: string;
  status: EstadoDelPago;
  amountCop: number;
  months: number;
  periodStart: string | null;
  periodEnd: string | null;
  paidAt: string | null;
  createdAt: string;
  failureReason: string | null;
}

/** Un renglón de lo que se paga: «7 días de diciembre», «Enero completo». */
export interface RenglonDeCobro {
  concepto: string;
  montoCop: number;
}

/**
 * P3 · Lo que se cobraría si la cuenta paga hoy, tal como lo calcula el servidor (cobro por calendario). La pantalla solo lo muestra:
 * no suma, no cuenta días ni arma fechas.
 */
export interface CobroDeHoy {
  montoCop: number;
  meses: number;
  primerPago: boolean;
  planVenceEl: string;
  desglose: RenglonDeCobro[];
  /** Cuánto, por qué y hasta cuándo en una frase sencilla. */
  explicacion: string;
  /** Por qué el pago incluye el mes siguiente; null si no lo incluye. */
  motivo: string | null;
  /** «5 de febrero». */
  activoHasta: string;
  /** Del 1 al 5 con el mes sin pagar; null en cualquier otro caso. */
  gracia: { diasQueQuedan: number; texto: string; quedan: string } | null;
  /** Frase para quien no debe nada todavía (este pago adelanta el mes siguiente); null si sí debe. */
  alDia?: string | null;
}

export interface ResumenDeCobro {
  /** El precio de su plan; null si el plan todavía no tiene precio definido (A6). */
  precioMensualCop: number | null;
  meses: number;
  pagos: PagoDeSuscripcion[];
  /** null si el plan no tiene precio definido. */
  cobro?: CobroDeHoy | null;
}

export type ClaveDeLimite = "channels" | "users" | "contacts";
export type NivelDeUso = "ok" | "warning" | "full";

/** A5 · Uso de un límite del plan: cuánto se usa, el tope y en qué nivel está (verde, desde el 80 %, lleno). */
export interface UsoDeLimite {
  key: ClaveDeLimite;
  used: number;
  max: number;
  percent: number;
  level: NivelDeUso;
}
export interface UsoDelPlan {
  plan: string;
  limits: UsoDeLimite[];
}

export const billingService = {
  limites: () => api.get<UsoDelPlan>("/billing/limits"),
  resumen: () => api.get<ResumenDeCobro>("/billing/subscription"),
  pago: (id: string) => api.get<PagoDeSuscripcion>(`/billing/payments/${id}`),
  pagar: () => api.post<{ id: string; url: string }>("/billing/checkout"),
};
