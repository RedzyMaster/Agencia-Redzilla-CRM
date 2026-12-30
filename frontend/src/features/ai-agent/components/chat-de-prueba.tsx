"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Input } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { agentesService, type TurnoDePrueba } from "../api/agentes.service";

type Turno = TurnoDePrueba & { aviso?: string };

/** Conversación de prueba con un agente: nada sale a un cliente ni se guarda. */
export function ChatDePrueba({ agenteId, sinGuardar }: { agenteId: string; sinGuardar: boolean }) {
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [texto, setTexto] = useState("");
  const probar = useMutation({
    mutationFn: (message: string) => agentesService.preview(agenteId, message, turnos.slice(-20).map(({ role, content }) => ({ role, content: content.slice(0, 4000) }))),
    onSuccess: (r, message) => {
      setTexto("");
      const aviso = r.handoff ? `Pasaría a una persona${r.handoffReason ? `: ${r.handoffReason}` : ""}` : undefined;
      setTurnos((t) => [...t, { role: "user", content: message }, { role: "assistant", content: r.reply || "(sin texto)", aviso }]);
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Card id="chat-de-prueba" data-testid="chat-de-prueba" className="h-fit">
      <CardHeader title="Chat de prueba" description={sinGuardar ? "Guarda para probar tus cambios" : "No le llega a ningún cliente"} />
      <div className="space-y-3 p-5">
        {turnos.length ? (
          <div className="scroll-thin max-h-80 space-y-2 overflow-y-auto" aria-live="polite">
            {turnos.map((t, i) => (
              <div key={i} className={cn("flex flex-col", t.role === "user" ? "items-end" : "items-start")}>
                <p className={cn("max-w-[85%] rounded-xl px-3 py-2 text-[13px] break-words whitespace-pre-wrap", t.role === "user" ? "bg-bubble-out" : "bg-surface-2")}>{t.content}</p>
                {t.aviso ? <p className="mt-1 text-xs text-muted">{t.aviso}</p> : null}
              </div>
            ))}
          </div>
        ) : null}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (texto.trim() && !probar.isPending) probar.mutate(texto.trim());
          }}
        >
          <Input aria-label="Mensaje de prueba" value={texto} maxLength={2000} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe como un cliente…" />
          <Button type="submit" size="icon" aria-label="Enviar" loading={probar.isPending} disabled={!texto.trim()}>
            <Send />
          </Button>
        </form>
      </div>
    </Card>
  );
}
