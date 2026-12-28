import { cn } from "@/lib/utils";

/** El globo de «Trabajando…» del hilo. No se anuncia solo: quien lo monta anuncia el estado en una región viva que ya esté en pantalla. */
export function TrabajandoRedzy({ className }: { className?: string }) {
  return (
    <div data-testid="redzy-trabajando" className={cn("inline-flex items-center gap-2 self-start rounded-[18px_18px_18px_4px] border border-border bg-surface px-3.5 py-2.5 text-[15px] text-foreground", className)}>
      Trabajando…
      <span aria-hidden className="inline-flex gap-1">
        {[0, 1, 2].map((i) => (
          <span key={i} className="redzy-punto size-[5px] rounded-full bg-muted" />
        ))}
      </span>
    </div>
  );
}
