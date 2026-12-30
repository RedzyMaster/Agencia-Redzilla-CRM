/**
 * Costo ESTIMADO de una difusión: Meta cobra por mensaje según la categoría de la plantilla y el país de quien recibe.
 * Solo está la tarifa de Colombia (US$, tarifa de Meta de 2026-10 y la de utilidad que rige desde 2027-01-01); los demás
 * números se cuentan aparte, «sin estimado». No es la factura de Meta.
 */
const COLOMBIA: Record<string, { from: string; usd: number }[]> = {
  MARKETING: [{ from: '2026-10-01', usd: 0.0125 }],
  UTILITY: [
    { from: '2026-10-01', usd: 0.0008 },
    { from: '2027-01-01', usd: 0.002 },
  ],
};

export interface CostEstimate {
  /** Total en dólares de los números con tarifa. */
  usd: number;
  /** Lo que cuesta cada uno; `null` si la categoría no tiene tarifa. */
  unit: number | null;
  priced: number;
  unpriced: number;
}

export function unitPrice(category: string | null | undefined, at: Date): number | null {
  const day = at.toISOString().slice(0, 10);
  const rates = (category && COLOMBIA[category]) || [];
  // Antes de la primera fecha vale la primera: la tabla no guarda historia más vieja.
  return rates.filter((r) => r.from <= day).at(-1)?.usd ?? rates[0]?.usd ?? null;
}

/** `phones`: E.164 sin «+», uno por persona; `null` si no tiene teléfono (solo usuario de WhatsApp). */
export function estimateCost(category: string | null | undefined, phones: (string | null)[], at = new Date()): CostEstimate {
  const unit = unitPrice(category, at);
  const priced = unit === null ? 0 : phones.filter((p) => !!p && p.length === 12 && p.startsWith('57')).length;
  return { usd: Math.round(priced * (unit ?? 0) * 10_000) / 10_000, unit, priced, unpriced: phones.length - priced };
}
