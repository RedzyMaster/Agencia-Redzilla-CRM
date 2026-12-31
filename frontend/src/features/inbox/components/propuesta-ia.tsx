"use client";

import { useState } from "react";
import { Copy, Paperclip, Pencil, RefreshCw, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/primitives";

/**
 * La respuesta que propone la IA (por el modo entrenamiento o por «Sugerir»), siempre a la vista: se lee entera aunque
 * el chat no tenga cuadro de texto (ventana de 24 h cerrada). Nunca se envía sola: la persona la usa, la corrige, pide
 * otra o la descarta.
 */
export function PropuestaIa({
  texto,
  archivos = [],
  acciones = [],
  conArchivos = false,
  onQuitarArchivo,
  puedeEscribir,
  motivoSinCaja,
  enLaCaja,
  pensando,
  onUsar,
  onCopiar,
  onOtra,
  onCorregir,
  corrigiendo,
  onDescartar,
}: {
  texto: string;
  /** Lo que sale detrás del texto si la persona envía la propuesta. */
  archivos?: { id: string; name: string }[];
  /** Lo que Redzy hará en el CRM si la persona envía la propuesta. */
  acciones?: string[];
  /** Lo que hay en el cuadro viene de esta propuesta. */
  conArchivos?: boolean;
  onQuitarArchivo?: (id: string) => void;
  puedeEscribir: boolean;
  /** Por qué no hay cuadro de texto (solo cuando `puedeEscribir` es falso). */
  motivoSinCaja: string;
  /** El cuadro ya tiene exactamente esta propuesta. */
  enLaCaja: boolean;
  pensando: boolean;
  onUsar: () => void;
  onCopiar: () => void;
  onOtra: () => void;
  /** «Corregir»: la persona dice qué estuvo mal y la IA rehace la propuesta. Resuelve cuando termina. */
  onCorregir: (frase: string, comoLeccion: boolean) => Promise<boolean>;
  corrigiendo: boolean;
  onDescartar: () => void;
}) {
  const [corrigiendoAbierto, setAbierto] = useState(false);
  const [frase, setFrase] = useState("");
  const [comoLeccion, setComoLeccion] = useState(false);
  const rehacer = async () => {
    if (!frase.trim()) return;
    if (await onCorregir(frase.trim(), comoLeccion)) {
      setAbierto(false);
      setFrase("");
      setComoLeccion(false);
    }
  };
  return (
    <div data-testid="propuesta-ia" className="space-y-2 border-b border-border bg-brand/5 px-3 py-2.5">
      <div className="flex items-center gap-2 text-[12px] font-medium text-brand">
        <Sparkles className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">Respuesta propuesta por Redzy</span>
        <button type="button" className="cursor-pointer rounded-md px-2 py-1 font-medium text-muted hover:bg-surface-2 hover:text-foreground" onClick={onDescartar}>
          Descartar
        </button>
      </div>
      <p data-testid="propuesta-ia-texto" className="max-h-28 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-surface px-3 py-2 text-[13px] leading-snug text-foreground">
        {texto}
      </p>
      {texto.includes("\n\n---\n\n") ? <p className="text-[12px] text-muted">Sale en varios mensajes: cada línea «---» separa uno.</p> : null}
      {archivos.length ? (
        <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
          <span className="text-muted">{conArchivos ? "Al enviarla también va:" : "Solo van si usas esta respuesta:"}</span>
          {archivos.map((a) => (
            <span key={a.id} data-testid="propuesta-ia-archivo" className="flex max-w-full items-center gap-1 rounded-full border border-border bg-surface pl-2.5">
              <Paperclip className="size-3 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{a.name}</span>
              <button type="button" aria-label={`No enviar ${a.name}`} className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted hover:text-foreground" onClick={() => onQuitarArchivo?.(a.id)}>
                <X className="size-3.5" />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      {acciones.length ? (
        <div data-testid="propuesta-ia-acciones" className="text-[12px]">
          <p className="text-muted">Si envías esta respuesta, Redzy también hará:</p>
          <ul className="list-disc pl-5">
            {acciones.map((a) => (
              <li key={a} className="break-words">
                {a}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {puedeEscribir ? (
          enLaCaja ? (
            <span className="text-[12px] text-muted">Ya está en tu mensaje: edítala y envíala cuando quieras.</span>
          ) : (
            <Button size="sm" variant="primary" onClick={onUsar}>
              Usar esta respuesta
            </Button>
          )
        ) : (
          <>
            <Button size="sm" variant="secondary" onClick={onCopiar}>
              <Copy /> Copiar
            </Button>
            <span className="min-w-0 flex-1 text-[12px] text-muted">{motivoSinCaja}</span>
          </>
        )}
        <Button size="sm" variant="ghost" onClick={() => setAbierto((a) => !a)} className="ml-auto">
          <Pencil /> Corregir
        </Button>
        <Button size="sm" variant="ghost" onClick={onOtra} loading={pensando}>
          {!pensando ? <RefreshCw /> : null} Pedir otra
        </Button>
      </div>
      {corrigiendoAbierto ? (
        <div className="space-y-2 rounded-lg border border-border bg-surface px-3 py-2">
          <Input value={frase} onChange={(e) => setFrase(e.target.value)} placeholder="¿Qué estuvo mal?" maxLength={300} aria-label="¿Qué estuvo mal?" />
          <label className="flex items-center gap-2 text-[12px] text-muted">
            <input type="checkbox" checked={comoLeccion} onChange={(e) => setComoLeccion(e.target.checked)} />
            Sugerir como lección
          </label>
          <div className="flex gap-2">
            <Button size="sm" variant="primary" onClick={rehacer} loading={corrigiendo} disabled={!frase.trim()}>
              Rehacer
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAbierto(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
