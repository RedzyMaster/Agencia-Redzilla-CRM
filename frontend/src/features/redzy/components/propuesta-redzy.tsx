"use client";

import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { VistaPreviaItem } from "../api/redzy.service";
import { useRedzy } from "../store/redzy.store";
import { GloboRedzy } from "./globo-redzy";
import { quedaPendiente } from "./pendiente";

/** Una tarea propuesta. La que ya no está pendiente conserva lo que decía; se distingue por el borde y el título apagado. */
function Tarjeta({ item, viva }: { item: VistaPreviaItem; viva: boolean }) {
  const cerrar = useRedzy((s) => s.cerrar);
  return (
    <li className={cn("rounded-[14px] border border-border bg-surface p-3.5", !viva && "border-dashed")} data-testid={viva ? "redzy-item" : "redzy-item-cerrado"}>
      <p className={cn("text-[15px] font-semibold break-words", !viva && "text-muted")}>{item.title}</p>
      {item.count !== null ? (
        <p className="mt-0.5 text-sm text-muted">
          Afecta a <strong className="text-foreground tabular">{item.count}</strong> {item.count === 1 ? "contacto" : "contactos"}
        </p>
      ) : null}
      {item.examples.length ? (
        <ul className="mt-2 space-y-1 text-sm break-words text-muted">
          {item.examples.map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
      ) : null}
      {item.warnings.map((w) => (
        <p key={w} className="mt-2 rounded-lg bg-warning/15 px-2.5 py-1.5 text-[13px]">
          {w}
        </p>
      ))}
      {item.blocked ? <p className="mt-2 rounded-lg bg-danger/10 px-2.5 py-1.5 text-[13px] text-red-700 dark:text-red-300">{item.blocked}</p> : null}
      {item.href ? (
        <Button asChild variant="secondary" size="lg" className="mt-3 w-full">
          <Link href={item.href} onClick={cerrar}>
            Abrir y revisar <ArrowRight />
          </Link>
        </Button>
      ) : null}
    </li>
  );
}

/** Lo que Redzy propone hacer. Solo la propuesta viva se puede aprobar o cancelar; las otras quedan anotadas. */
export function PropuestaDeRedzy({
  mensaje,
  items,
  viva,
  ejecutando,
  ocupado,
  alAprobar,
  alCancelar,
}: {
  mensaje: string;
  items: VistaPreviaItem[];
  viva: boolean;
  /** Esta propuesta se está haciendo. */
  ejecutando: boolean;
  /** Redzy está con otra cosa: no se aprueba todavía. */
  ocupado: boolean;
  alAprobar: () => void;
  alCancelar: () => void;
}) {
  return (
    <>
      <GloboRedzy>{mensaje}</GloboRedzy>
      {items.length ? (
        <ul className="flex flex-col gap-2" aria-label={viva ? "Lo que Redzy hará" : "Lo que ya no está pendiente"}>
          {items.map((item, i) => (
            <Tarjeta key={`${item.type}-${i}`} item={item} viva={viva} />
          ))}
        </ul>
      ) : null}
      {viva && quedaPendiente(items) ? (
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="h-[46px] flex-1 rounded-xl" onClick={alCancelar} disabled={ejecutando}>
            Cancelar
          </Button>
          {items.some((i) => i.approved) ? (
            <Button variant="primary" size="lg" className="redzy-sobre-marca h-[46px] flex-[1.4] rounded-xl" onClick={alAprobar} loading={ejecutando} disabled={ocupado}>
              <Check /> Sí, hazlo
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
