import { ChevronRight, Tag } from "lucide-react";
import type { AccountRole } from "@/features/auth/types";
import type { ConsultaResuelta } from "../api/redzy.service";
import { EJEMPLO_DE_TAREA, sugeridasDe } from "./sugeridas";

/** Debajo del escenario, con el chat vacío: las preguntas de su rol y una tarea de ejemplo. */
export function BienvenidaRedzy({
  saludo,
  rol,
  basico,
  sinDictado,
  alPreguntar,
  alElegirEjemplo,
}: {
  /** Solo cuando no cabe el escenario, que es quien saluda. */
  saludo?: string;
  rol: AccountRole;
  /** R1 · La cuenta ve la versión recortada. */
  basico?: boolean;
  /** El navegador no sabe dictar: se dice cómo hacerlo con el teclado. */
  sinDictado: boolean;
  alPreguntar: (titulo: string, query: ConsultaResuelta) => void;
  alElegirEjemplo: (ejemplo: string) => void;
}) {
  const ejemplo = EJEMPLO_DE_TAREA[rol];
  return (
    <div className="flex flex-col gap-3 px-3.5 py-4 bajo:gap-2 bajo:py-2.5">
      {saludo ? (
        <div>
          <p className="text-[15px] font-bold">{saludo}</p>
          <p className="text-sm text-muted">Pregúntame por tu cuenta o pídeme una tarea.</p>
        </div>
      ) : null}
      <p className="text-[13px] font-semibold">Puedes preguntarme</p>
      <div className="grid grid-cols-2 gap-2">
        {sugeridasDe(rol, basico).map(({ titulo, detalle, icono: Icono, query }) => (
          <button
            key={titulo}
            type="button"
            data-testid="redzy-sugerida"
            onClick={() => alPreguntar(titulo, query)}
            className="flex min-h-[86px] min-w-0 flex-col items-start rounded-[14px] border border-border bg-background px-3.5 py-3 text-left hover:bg-surface-2 bajo:min-h-[72px] bajo:py-2"
          >
            <Icono aria-hidden className="mb-[7px] size-[22px] text-brand bajo:mb-1 bajo:size-5" />
            <strong className="text-[15px] leading-tight font-semibold break-words">{titulo}</strong>
            <span className="text-[13px] text-muted">{detalle}</span>
          </button>
        ))}
      </div>
      <p className="text-[13px] font-semibold">O pedirme una tarea</p>
      <button type="button" onClick={() => alElegirEjemplo(ejemplo)} className="flex min-h-[58px] items-center gap-3 rounded-[14px] border border-border bg-background px-3.5 py-2.5 text-left text-sm hover:bg-surface-2">
        <Tag aria-hidden className="size-5 shrink-0 text-brand" />
        <span className="min-w-0 flex-1 break-words">{ejemplo}</span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
      </button>
      {sinDictado ? <p className="text-xs text-muted">Para dictar, usa el micrófono de tu teclado.</p> : null}
    </div>
  );
}
