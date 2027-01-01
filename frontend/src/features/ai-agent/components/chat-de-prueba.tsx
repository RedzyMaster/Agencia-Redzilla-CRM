"use client";

import { useEffect, useRef, useState } from "react";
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
type Turno = TurnoDePrueba & { id: number; ver?: string; entendio?: string; aviso?: string; enviaria?: Pick<ArchivoDelAgente, "name" | "kind">[]; haria?: string[]; /** Del cliente y sin contestar. */ pendiente?: boolean; leyendo?: boolean; location?: { lat: number; lng: number } };

/** El mismo tope que en un chat real. */
const MAX_ARCHIVO = 14 * 1024 * 1024;

/**
 * Conversación de prueba con un agente: nada sale a un cliente ni se guarda. Como en WhatsApp: lo escrito aparece al
 * instante y el agente espera su tiempo desde el último mensaje, así contesta varios seguidos de una vez.
 */
export function ChatDePrueba({ agenteId, sinGuardar, espera }: { agenteId: string; sinGuardar: boolean; espera: number }) {
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [texto, setTexto] = useState("");
  const [punto, setPunto] = useState<string | null>(null);
  /** El último mensaje del lote que falló: ese no se reintenta solo, lo que llegue después sí. */
  const [falloEn, setFalloEn] = useState<number | null>(null);
  const lista = useRef<HTMLDivElement>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const siguiente = useRef(0);

  const agregar = (turno: Omit<Turno, "id">) => {
    const id = ++siguiente.current;
    setTurnos((t) => [...t, { ...turno, id }]);
    return id;
  };
  const cambiar = (id: number, cambios: Partial<Turno>) => setTurnos((t) => t.map((x) => (x.id === id ? { ...x, ...cambios } : x)));

  const pendientes = turnos.filter((t) => t.pendiente);
  const leyendo = turnos.some((t) => t.leyendo);

  const probar = useMutation({
    mutationFn: async (lote: Turno[]) => {
      // Lo que no se pudo leer no llegó a la IA: no hace parte de su memoria. Los seguidos cuentan como uno.
      const historia: TurnoDePrueba[] = [];
      for (const { role, content, pendiente } of turnos) {
        if (!content || pendiente) continue;
        const ultimo = historia.at(-1);
        if (ultimo?.role === role) ultimo.content = `${ultimo.content}\n${content}`.slice(-8000);
        else historia.push({ role, content: content.slice(0, 8000) });
      }
      const [primero] = lote;
      const entrada: EntradaDePrueba = lote.length === 1 && primero.location ? { location: primero.location } : { message: lote.map((t) => t.content).join("\n").slice(-8000) };
      return agentesService.preview(agenteId, entrada, historia.slice(-20));
    },
    onSuccess: (r, lote) => {
      const ids = new Set(lote.map((t) => t.id));
      const id = ++siguiente.current;
      setTurnos((t) => {
        // Una sola ubicación vuelve escrita como la lee la IA.
        const puestos = t.map((x) => (ids.has(x.id) ? { ...x, pendiente: false, content: lote.length === 1 ? r.sent : x.content } : x));
        const detras = puestos.findLastIndex((x) => ids.has(x.id)) + 1;
        const aviso = r.handoff ? `Pasaría a una persona${r.handoffReason ? `: ${r.handoffReason}` : ""}` : undefined;
        const respuesta: Turno = { id, role: "assistant", content: r.reply || (r.files?.length ? "Te lo envío." : "(sin texto)"), aviso, enviaria: r.files, haria: r.actions };
        return [...puestos.slice(0, detras), respuesta, ...puestos.slice(detras)];
      });
    },
    onError: (e, lote) => {
      setFalloEn(lote.at(-1)!.id);
      toast.error(e.message);
    },
  });

  // La cuenta vuelve a empezar con cada mensaje nuevo, como en un chat real.
  const ultimoPendiente = pendientes.at(-1)?.id;
  const listo = !!ultimoPendiente && !leyendo && !probar.isPending && ultimoPendiente !== falloEn;
  const responder = useRef(() => {});
  useEffect(() => {
    responder.current = () => probar.mutate(pendientes);
  });
  useEffect(() => {
    if (!listo) return;
    const reloj = setTimeout(() => responder.current(), espera * 1000);
    return () => clearTimeout(reloj);
  }, [listo, ultimoPendiente, espera]);

  // Lo último siempre a la vista, como en un chat.
  useEffect(() => {
    lista.current?.scrollTo({ top: lista.current.scrollHeight });
  }, [turnos.length]);

  const enviarTexto = () => {
    const escrito = texto.trim();
    if (!escrito) return;
    setTexto("");
    agregar({ role: "user", content: escrito, pendiente: true });
  };

  const enviarArchivo = async (file: File) => {
    const id = agregar({ role: "user", content: "", ver: file.name, leyendo: true });
    try {
      // Como en un chat real: no se sube; pasa a una persona con el mismo motivo.
      const leido = file.size > MAX_ARCHIVO ? { ok: false as const, reason: "El archivo pesa demasiado para leerlo" } : await agentesService.previewFile(agenteId, file);
      cambiar(id, leido.ok ? { content: leido.content, entendio: leido.content, pendiente: true, leyendo: false } : { aviso: `Pasaría a una persona: ${leido.reason}`, leyendo: false });
    } catch (e) {
      cambiar(id, { aviso: "No se pudo leer", leyendo: false });
      toast.error((e as Error).message);
    }
  };

  const lugar = coordenadas(punto ?? "");
  const enviarLugar = () => {
    if (!lugar) return;
    agregar({ role: "user", content: `[El cliente envió una ubicación: ${lugar.lat}, ${lugar.lng}]`, ver: `Ubicación ${lugar.lat}, ${lugar.lng}`, location: lugar, pendiente: true });
    setPunto(null);
  };

  return (
    <Card id="chat-de-prueba" data-testid="chat-de-prueba" className="h-fit">
      <CardHeader title="Chat de prueba" description={sinGuardar ? "Guarda para probar tus cambios" : "No le llega a ningún cliente"} />
      <div className="space-y-3 p-5">
        {turnos.length ? (
          <div ref={lista} className="scroll-thin max-h-80 space-y-2 overflow-y-auto" aria-live="polite">
            {turnos.map((t) => (
              <div key={t.id} className={cn("flex flex-col", t.role === "user" ? "items-end" : "items-start")}>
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
        {probar.isPending || leyendo || (listo && espera > 0) ? (
          <p role="status" className="text-xs text-muted">
            {probar.isPending ? "Redzy está respondiendo…" : leyendo ? "Redzy está leyendo el archivo…" : `Redzy espera ${espera} s por si escribes algo más…`}
          </p>
        ) : null}
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            enviarTexto();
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
              if (file) void enviarArchivo(file);
            }}
          />
          <Button type="button" variant="ghost" size="icon" aria-label="Adjuntar un archivo" onClick={() => archivo.current?.click()}>
            <Paperclip />
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label="Enviar una ubicación" onClick={() => setPunto("")}>
            <MapPin />
          </Button>
          <Input aria-label="Mensaje de prueba" value={texto} maxLength={2000} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe como un cliente…" className="min-w-0" />
          <Button type="submit" size="icon" aria-label="Enviar" disabled={!texto.trim()}>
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
