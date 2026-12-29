import { Mic, Send, Square } from "lucide-react";
import { cn } from "@/lib/utils";

/** Donde se le escribe o se le dicta a Redzy. */
export function CajaRedzy({
  texto,
  alCambiar,
  alEnviar,
  ocupado,
  placeholder,
  dictado,
}: {
  texto: string;
  alCambiar: (texto: string) => void;
  alEnviar: () => void;
  /** Redzy está respondiendo o haciendo algo: se puede ir escribiendo, pero no enviar. */
  ocupado: boolean;
  placeholder: string;
  dictado: { disponible: boolean; escuchando: boolean; empezar: () => void; parar: () => void };
}) {
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        alEnviar();
      }}
    >
      <textarea
        value={texto}
        onChange={(e) => alCambiar(e.target.value)}
        rows={1}
        maxLength={600}
        inputMode="text"
        enterKeyHint="send"
        placeholder={dictado.escuchando ? "Te escucho…" : placeholder}
        aria-label="Tarea para Redzy"
        className="field-sizing-content max-h-28 min-h-[46px] min-w-0 flex-1 resize-none rounded-[23px] border border-border-input bg-background px-4 py-[10px] text-base leading-6 outline-none focus:border-brand"
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            alEnviar();
          }
        }}
      />
      {dictado.disponible ? (
        <button
          type="button"
          onClick={dictado.escuchando ? dictado.parar : dictado.empezar}
          aria-label={dictado.escuchando ? "Dejar de dictar" : "Dictar por voz"}
          aria-pressed={dictado.escuchando}
          className={cn("grid size-[46px] shrink-0 place-items-center rounded-full border border-border", dictado.escuchando ? "animate-pulse border-brand redzy-sobre-marca bg-brand text-brand-foreground" : "bg-surface text-foreground hover:bg-surface-2")}
        >
          {dictado.escuchando ? <Square className="size-4" /> : <Mic className="size-5" />}
        </button>
      ) : null}
      <button type="submit" aria-label="Enviar a Redzy" disabled={ocupado || texto.trim().length < 2} className="grid size-[46px] shrink-0 place-items-center rounded-full redzy-sobre-marca bg-brand text-brand-foreground disabled:opacity-50">
        <Send className="size-5" />
      </button>
    </form>
  );
}
