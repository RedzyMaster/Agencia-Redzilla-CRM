import { cn } from "@/lib/utils";
import movimiento from "./movimiento-redzy.module.css";

/** El globo de «Trabajando…» del hilo. El texto no cambia, así que el lector de pantalla no lo repite al repintar. */
export function TrabajandoRedzy({ className }: { className?: string }) {
  return (
    <div role="status" data-testid="redzy-trabajando" className={cn("inline-flex items-center gap-2 self-start rounded-[18px_18px_18px_4px] border border-border bg-surface px-3.5 py-2.5 text-foreground", className)}>
      Trabajando…
      <span aria-hidden className="inline-flex gap-1">
        {[0, 1, 2].map((i) => (
          <span key={i} className={cn("size-[5px] rounded-full bg-muted", movimiento.punto)} />
        ))}
      </span>
    </div>
  );
}
