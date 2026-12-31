"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Globe } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { cn } from "@/lib/utils";
import { agentesService, type ArchivoDelAgente } from "../api/agentes.service";

const CAMPO = "w-full rounded-lg border border-border-input bg-transparent p-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-brand sm:text-sm";
const OPCIONES = [
  { todo: true, titulo: "Todo el sitio", ayuda: "Sigue los enlaces de la página, hasta 30." },
  { todo: false, titulo: "Solo estas páginas", ayuda: "Aprende las que escribas y ninguna más." },
];

export function AnadirSitio({ agenteId, onListo }: { agenteId: string; onListo: () => unknown }) {
  const [abierto, setAbierto] = useState(false);
  const [todo, setTodo] = useState(true);
  const [texto, setTexto] = useState("");
  const urls = texto.split("\n").map((u) => u.trim()).filter(Boolean);
  const anadir = useMutation({
    mutationFn: () => agentesService.addSite(agenteId, { urls: todo ? urls.slice(0, 1) : urls, todo }),
    onSuccess: () => {
      setAbierto(false);
      setTexto("");
    },
    onError: (e: Error) => toast.error(e.message),
    onSettled: onListo,
  });
  const de_mas = !todo && urls.length > 30;

  return (
    <>
      <Button variant="ghost" className="min-h-11" onClick={() => setAbierto(true)}>
        <Globe /> Añadir sitio web
      </Button>
      <Dialog
        open={abierto}
        onOpenChange={setAbierto}
        title="Añadir sitio web"
        description="El agente lee el texto de la página. No entra a lo que pide contraseña y no vuelve a leer solo."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAbierto(false)}>
              Cancelar
            </Button>
            <Button variant="primary" loading={anadir.isPending} disabled={!urls.length || de_mas} onClick={() => anadir.mutate()}>
              Leer
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div role="radiogroup" aria-label="Qué aprender" className="grid gap-2 sm:grid-cols-2">
            {OPCIONES.map((o) => (
              <label key={o.titulo} className={cn("flex cursor-pointer gap-2 rounded-xl border p-3", todo === o.todo ? "border-brand bg-surface-2" : "border-border")}>
                <input type="radio" name="que-aprender" className="mt-0.5 size-4 accent-brand" checked={todo === o.todo} onChange={() => setTodo(o.todo)} />
                <span>
                  <span className="block text-sm font-medium">{o.titulo}</span>
                  <span className="block text-xs text-muted">{o.ayuda}</span>
                </span>
              </label>
            ))}
          </div>
          {todo ? (
            <label className="block space-y-1">
              <span className="text-sm">Dirección del sitio</span>
              <input className={CAMPO} inputMode="url" placeholder="mitienda.com" value={texto} onChange={(e) => setTexto(e.target.value.replace(/\n/g, ""))} />
            </label>
          ) : (
            <label className="block space-y-1">
              <span className="text-sm">Direcciones, una por línea</span>
              <textarea className={CAMPO} rows={4} placeholder={"mitienda.com/precios\nmitienda.com/horarios"} value={texto} onChange={(e) => setTexto(e.target.value)} />
              {de_mas ? <span className="text-xs text-danger">Máximo 30 páginas.</span> : null}
            </label>
          )}
        </div>
      </Dialog>
    </>
  );
}

const ESTADO = { READY: "Leída", CUT: "Leída en parte", FAILED: "No se pudo" } as const;

/** Cuántas páginas se leyeron y cómo quedó cada una. */
export function PaginasDelSitio({ web }: { web: NonNullable<ArchivoDelAgente["web"]> }) {
  if (!web.paginas.length) return null;
  const leidas = web.paginas.filter((p) => p.estado !== "FAILED").length;
  return (
    <details className="text-xs text-muted">
      <summary className="cursor-pointer py-1 underline-offset-2 hover:underline">
        {leidas} de {web.paginas.length} {web.paginas.length === 1 ? "página" : "páginas"}
      </summary>
      <ul className="max-h-48 space-y-1 overflow-y-auto">
        {web.paginas.map((p) => (
          <li key={p.url} className="break-all">
            <span className={p.estado === "FAILED" ? "text-danger" : p.estado === "CUT" ? "text-warning" : "text-success"}>{ESTADO[p.estado]}</span> · {p.url}
            {p.motivo ? ` — ${p.motivo}` : ""}
          </li>
        ))}
      </ul>
    </details>
  );
}
