"use client";

import { Card, Switch } from "@/components/ui/primitives";

const TITULO = "Pausarse cuando responde una persona";

export function CuandoRespondeUnaPersona({ pausa, onChange, canEdit }: { pausa: boolean; onChange: (pausa: boolean) => void; canEdit: boolean }) {
  return (
    <Card data-testid="cuando-responde-una-persona" className="flex items-center justify-between gap-3 p-5">
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold">{TITULO}</h3>
        <p className="text-[13px] text-muted">
          {pausa ? "Si alguien de tu equipo escribe en un chat, Redzy deja de responder en ese chat." : "Aunque alguien de tu equipo escriba, Redzy sigue respondiendo al cliente. Los dos pueden escribirle."}
        </p>
      </div>
      <Switch label={TITULO} checked={pausa} onCheckedChange={onChange} disabled={!canEdit} />
    </Card>
  );
}
