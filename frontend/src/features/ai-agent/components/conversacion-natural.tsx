"use client";

import { Card, Switch } from "@/components/ui/primitives";

const TITULO = "Conversación natural";

export function ConversacionNatural({ activa, onChange, canEdit }: { activa: boolean; onChange: (activa: boolean) => void; canEdit: boolean }) {
  return (
    <Card data-testid="conversacion-natural" className="flex items-center justify-between gap-3 p-5">
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold">{TITULO}</h3>
        <p className="text-[13px] text-muted">
          {activa
            ? "En WhatsApp contesta como una persona: a veces en dos o tres mensajes, reacciona de vez en cuando y se ve «escribiendo…» (el mensaje del cliente queda como visto)."
            : "Contesta siempre en un solo mensaje, sin reacciones."}
        </p>
        {activa ? <p className="mt-1 text-[13px] text-warning">WhatsApp puede cobrar cada mensaje: tres cuestan más que uno.</p> : null}
      </div>
      <Switch label={TITULO} checked={activa} onCheckedChange={onChange} disabled={!canEdit} />
    </Card>
  );
}
