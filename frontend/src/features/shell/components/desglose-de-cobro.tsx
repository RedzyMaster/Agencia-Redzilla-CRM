import { cn } from "@/lib/utils";
import type { CobroDeHoy } from "../api/billing.service";
import { pesos } from "../planes";

/**
 * P3 · Lo que la cuenta paga hoy, renglón por renglón, el total y hasta cuándo queda activa. Se ve antes de ir a Bold.
 * Todo viene calculado del servidor (`cobro` de «Suscripción»): aquí no se suma, no se cuentan días ni se arman fechas.
 * `compacto` (cuenta bloqueada) deja solo los renglones, el total y la fecha.
 */
export function DesgloseDeCobro({ cobro, titulo = "Lo que pagas hoy", compacto = false, className }: { cobro: CobroDeHoy; titulo?: string; compacto?: boolean; className?: string }) {
  return (
    <section data-testid="desglose-de-cobro" aria-label={titulo} className={cn("space-y-2 rounded-xl border border-border bg-foreground/[0.03] p-3 text-left text-sm", className)}>
      <h2 className="text-[13px] font-semibold">{titulo}</h2>
      <ul className="space-y-1">
        {cobro.desglose.map((renglon) => (
          <li key={renglon.concepto} data-testid="renglon-de-cobro" className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 [overflow-wrap:anywhere]">{renglon.concepto}</span>
            <span className="shrink-0 tabular-nums">{pesos(renglon.montoCop)}</span>
          </li>
        ))}
      </ul>
      <p className="flex items-baseline justify-between gap-3 border-t border-border pt-2 font-semibold">
        <span>Total</span>
        <span data-testid="total-a-pagar" className="shrink-0 tabular-nums">{pesos(cobro.montoCop)}</span>
      </p>
      {cobro.motivo && !compacto ? <p className="text-[13px] text-foreground/80">{cobro.motivo}</p> : null}
      <p className="text-[13px] text-foreground/80" data-testid="activo-hasta">Tu plan queda activo hasta el {cobro.activoHasta}.</p>
    </section>
  );
}
