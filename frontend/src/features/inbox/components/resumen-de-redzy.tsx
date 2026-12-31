import { ArrowRight, RefreshCw, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { esSiguientePaso, puntosDelResumen } from "../lib/resumen-de-redzy";

/** Lo que Redzy entendió del chat, por puntos y a la izquierda; el siguiente paso va resaltado porque es lo que hay que hacer. */
export function ResumenDeRedzy({ resumen, generando, onRegenerar }: { resumen: string | null; generando: boolean; onRegenerar: () => void }) {
  const puntos = resumen ? puntosDelResumen(resumen) : [];
  return (
    <section aria-labelledby="titulo-resumen" className="px-5 pt-4 pb-6">
      <h2 id="titulo-resumen" className="sr-only">
        Redzy y resumen
      </h2>
      <div className="rounded-2xl border border-border bg-surface-2/50 p-4">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles aria-hidden className="size-[18px] shrink-0 text-brand" />
          <h3 className="flex-1 text-[14px] font-semibold text-foreground">Resumen de Redzy</h3>
          <button
            type="button"
            onClick={onRegenerar}
            disabled={generando}
            title="Actualizar el resumen"
            aria-label="Regenerar resumen"
            className="-my-1 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-muted transition hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-2 focus-visible:outline-brand"
          >
            <RefreshCw className={cn("size-4", generando && "animate-spin")} />
          </button>
        </div>
        {puntos.length ? (
          <div data-testid="puntos-del-resumen" className="space-y-3">
            {puntos.map((p, i) =>
              esSiguientePaso(p) ? (
                <div key={i} className="flex gap-2 rounded-xl bg-brand-soft px-3 py-2.5">
                  <ArrowRight aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
                  <div className="min-w-0">
                    <h4 className="text-[12px] font-semibold text-brand">{p.titulo}</h4>
                    <p className="text-[13px] leading-snug break-words text-foreground">{p.texto}</p>
                  </div>
                </div>
              ) : (
                <div key={i}>
                  {p.titulo ? <h4 className="text-[12px] font-semibold text-muted">{p.titulo}</h4> : null}
                  <p className="text-[13px] leading-snug break-words text-foreground">{p.texto}</p>
                </div>
              ),
            )}
          </div>
        ) : (
          <p className="text-[13px] text-muted">Redzy escribirá el resumen con los próximos mensajes.</p>
        )}
      </div>
    </section>
  );
}
