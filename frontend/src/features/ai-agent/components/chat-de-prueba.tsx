"use client";

import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { MapPin, Paperclip, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Field, Input } from "@/components/ui/primitives";
import { Dialog } from "@/components/ui/overlays";
import { cn } from "@/lib/utils";
import { agentesService, type ArchivoDelAgente, type EntradaDePrueba, type TurnoDePrueba } from "../api/agentes.service";
import { ICONO } from "./archivos-del-agente";
import { coordenadas } from "./coordenadas";

/** `ver`: lo que se muestra en lugar del texto (un archivo o un mapa); `entendio`: lo que la IA leyó de él. */
type Turno = TurnoDePrueba & { ver?: string; entendio?: string; aviso?: string; enviaria?: Pick<ArchivoDelAgente, "name" | "kind">[]; haria?: string[] };
type Envio = { texto: string } | { file: File } | { location: { lat: number; lng: number } };

/** El mismo tope que en un chat real. */
const MAX_ARCHIVO = 14 * 1024 * 1024;

/** Conversación de prueba con un agente: nada sale a un cliente ni se guarda. */
export function ChatDePrueba({ agenteId, sinGuardar }: { agenteId: string; sinGuardar: boolean }) {
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [texto, setTexto] = useState("");
  const [punto, setPunto] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);

  const probar = useMutation({
    mutationFn: async (envio: Envio) => {
      // Lo que no se pudo leer no llegó a la IA: no hace parte de su memoria.
      const historia = turnos.filter((t) => t.content).slice(-20).map(({ role, content }) => ({ role, content: content.slice(0, 8000) }));
      let entrada: EntradaDePrueba;
      let mostrado: Pick<Turno, "ver" | "entendio"> = {};
      if ("file" in envio) {
        // Como en un chat real: no se sube; pasa a una persona con el mismo motivo.
        const leido = envio.file.size > MAX_ARCHIVO ? { ok: false as const, reason: "El archivo pesa demasiado para leerlo" } : await agentesService.previewFile(agenteId, envio.file);
        if (!leido.ok) return [{ role: "user", content: "", ver: envio.file.name, aviso: `Pasaría a una persona: ${leido.reason}` }] satisfies Turno[];
        entrada = { message: leido.content };
        mostrado = { ver: envio.file.name, entendio: leido.content };
      } else if ("location" in envio) {
        entrada = { location: envio.location };
        mostrado = { ver: `Ubicación ${envio.location.lat}, ${envio.location.lng}` };
      } else entrada = { message: envio.texto };
      const r = await agentesService.preview(agenteId, entrada, historia);
      const aviso = r.handoff ? `Pasaría a una persona${r.handoffReason ? `: ${r.handoffReason}` : ""}` : undefined;
      return [
        { role: "user", content: r.sent, ...mostrado },
        { role: "assistant", content: r.reply || (r.files?.length ? "Te lo envío." : "(sin texto)"), aviso, enviaria: r.files, haria: r.actions },
      ] satisfies Turno[];
    },
    onSuccess: (nuevos, envio) => {
      // Lo que se haya escrito mientras contestaba se conserva.
      if ("texto" in envio) setTexto((t) => (t.trim() === envio.texto ? "" : t));
      setTurnos((t) => [...t, ...nuevos]);
    },
    onError: (e) => toast.error(e.message),
  });

  const enviar = (envio: Envio) => {
    if (!probar.isPending) probar.mutate(envio);
  };
  const lugar = coordenadas(punto ?? "");
  const enviarLugar = () => {
    if (!lugar) return;
    enviar({ location: lugar });
    setPunto(null);
  };

  return (
    <Card id="chat-de-prueba" data-testid="chat-de-prueba" className="h-fit">
      <CardHeader title="Chat de prueba" description={sinGuardar ? "Guarda para probar tus cambios" : "No le llega a ningún cliente"} />
      <div className="space-y-3 p-5">
        {turnos.length ? (
          <div className="scroll-thin max-h-80 space-y-2 overflow-y-auto" aria-live="polite">
            {turnos.map((t, i) => (
              <div key={i} className={cn("flex flex-col", t.role === "user" ? "items-end" : "items-start")}>
                {/* Varios mensajes de Redzy se ven como burbujas aparte, igual que llegarían. */}
                {(t.role === "assistant" ? t.content.split("\n\n---\n\n") : [t.ver ?? t.content]).map((parte, k) => (
                  <p key={k} className={cn("max-w-[85%] rounded-xl px-3 py-2 text-[13px] break-words whitespace-pre-wrap", t.role === "user" ? "bg-bubble-out" : "bg-surface-2", k > 0 && "mt-1")}>
                    {parte}
                  </p>
                ))}
                {t.enviaria?.map((f, k) => {
                  const Icono = ICONO[f.kind];
                  return (
                    <p key={k} data-testid="enviaria" className="mt-1 flex max-w-[85%] items-center gap-2 rounded-xl border border-border px-3 py-2 text-[13px] break-words">
                      <Icono className="size-4 shrink-0 text-brand" aria-hidden />
                      <span className="min-w-0 break-words">Enviaría: {f.name}</span>
                    </p>
                  );
                })}
                {t.haria?.map((a) => (
                  <p key={a} data-testid="haria" className="mt-1 max-w-[85%] rounded-xl border border-dashed border-border px-3 py-2 text-[13px] break-words">
                    Haría: {a}
                  </p>
                ))}
                {t.entendio ? <p className="mt-1 max-w-[85%] text-xs break-words text-muted">Redzy entendió: {t.entendio}</p> : null}
                {t.aviso ? <p className="mt-1 text-xs text-muted">{t.aviso}</p> : null}
              </div>
            ))}
          </div>
        ) : null}
        {probar.isPending ? (
          <p role="status" className="text-xs text-muted">
            Redzy está respondiendo…
          </p>
        ) : null}
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (texto.trim()) enviar({ texto: texto.trim() });
          }}
        >
          <input
            ref={archivo}
            type="file"
            data-testid="archivo-de-prueba"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              // Se vacía para poder elegir el mismo archivo otra vez.
              e.target.value = "";
              if (file) enviar({ file });
            }}
          />
          <Button type="button" variant="ghost" size="icon" aria-label="Adjuntar un archivo" onClick={() => archivo.current?.click()} disabled={probar.isPending}>
            <Paperclip />
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label="Enviar una ubicación" onClick={() => setPunto("")} disabled={probar.isPending}>
            <MapPin />
          </Button>
          <Input aria-label="Mensaje de prueba" value={texto} maxLength={2000} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe como un cliente…" className="min-w-0" />
          <Button type="submit" size="icon" aria-label="Enviar" loading={probar.isPending} disabled={!texto.trim()}>
            <Send />
          </Button>
        </form>
      </div>

      <Dialog
        open={punto !== null}
        onOpenChange={(v) => !v && setPunto(null)}
        title="Enviar una ubicación"
        description="Como si el cliente compartiera un punto del mapa."
        footer={
          <Button variant="primary" onClick={enviarLugar} disabled={!lugar}>
            Enviar
          </Button>
        }
      >
        <Field label="Coordenadas" hint="En Google Maps, toca un punto y copia los dos números. Ejemplo: 1.2136, -77.2811">
          <Input aria-label="Coordenadas" value={punto ?? ""} onChange={(e) => setPunto(e.target.value)} onKeyDown={(e) => e.key === "Enter" && enviarLugar()} autoFocus />
        </Field>
      </Dialog>
    </Card>
  );
}
