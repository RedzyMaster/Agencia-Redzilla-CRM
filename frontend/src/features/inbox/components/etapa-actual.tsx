"use client";

import { useState } from "react";
import { Check, ChevronDown, XCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { DropdownContent, DropdownItem, DropdownLabel, DropdownMenu, DropdownTrigger } from "@/components/ui/overlays";
import { useSession } from "@/features/auth/store/session.store";
import { CloseDealDialog } from "@/features/pipeline/components/close-deal-dialog";
import { useMoveOpportunity, usePipelines } from "@/features/pipeline/hooks/use-pipeline";
import type { Opportunity } from "@/features/pipeline/types";
import { cn } from "@/lib/utils";
import { embudosDeLaPersona } from "../lib/etapas-por-embudo";
import { Confeti } from "./ficha-extras";

/**
 * Una tarjeta pequeña arriba de la ficha con la etapa en la que está ahora (la del primer embudo abierto), una barra de avance y un
 * menú «Actualizar» con todas las etapas del embudo, también Ganado y Perdido (esas piden sus datos, igual que en el embudo). Es la misma
 * oportunidad que se ve en el tablero del embudo, así que lo que se cambie aquí se ve allá.
 */
export function EtapaActual({ opportunities, readOnly }: { opportunities: Opportunity[]; readOnly: boolean }) {
  const acc = useSession((s) => s.activeAccountId);
  const qc = useQueryClient();
  const { data: pipelines } = usePipelines();
  const move = useMoveOpportunity({});
  const [cerrando, setCerrando] = useState<"WON" | "LOST" | null>(null);
  const [confeti, setConfeti] = useState(0);
  const embudos = embudosDeLaPersona(opportunities, pipelines ?? []);
  const e = embudos.find((x) => (x.opportunity.stage?.kind ?? "OPEN") === "OPEN") ?? embudos[0];
  if (!e) return null;
  const actual = e.etapas.find((x) => x.estado === "actual");
  const posicion = e.etapas.findIndex((x) => x.estado === "actual") + 1;
  const tipoActual = actual?.stage.kind ?? "OPEN";
  // Ganado y Perdido solo existen como opción en los embudos de ventas (los libres no las tienen).
  const destinos = e.etapas.filter((x) => x.estado !== "actual");

  function mover(stageId: string, extra?: { value?: number; lostReason?: string; lostNote?: string }) {
    move.mutate(
      { id: e!.opportunity.id, stageId, ...extra },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: ["contacts", acc] });
          setCerrando(null);
          if (extra?.value) {
            setConfeti((n) => n + 1);
            toast.success("Venta registrada 🎉", { description: "Se reportará a los anuncios cuando el pago quede confirmado." });
          }
        },
      },
    );
  }

  return (
    <div data-testid="etapa-actual" className="relative mt-4 rounded-xl border border-border px-3 py-2.5">
      <Confeti disparo={confeti} />
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-[11px] font-semibold tracking-wide text-muted uppercase">Etapa actual · {e.pipeline.name}</p>
        <span className="shrink-0 text-[11px] font-medium text-muted tabular">
          {posicion} de {e.etapas.length}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <p className={cn("min-w-0 truncate text-[14px] font-semibold", tipoActual === "WON" ? "text-success" : tipoActual === "LOST" ? "text-danger" : "text-foreground")}>{actual?.stage.name ?? "—"}</p>
        {readOnly || destinos.length === 0 ? null : (
          <DropdownMenu>
            <DropdownTrigger asChild>
              <button type="button" disabled={move.isPending} aria-label="Actualizar etapa" className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-brand transition hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50">
                Actualizar <ChevronDown className="size-3.5" />
              </button>
            </DropdownTrigger>
            <DropdownContent align="end">
              <DropdownLabel>Pasar a…</DropdownLabel>
              {destinos.map(({ stage }) => (
                <DropdownItem
                  key={stage.id}
                  onClick={() => {
                    if (stage.kind === "WON" || stage.kind === "LOST") setCerrando(stage.kind);
                    else mover(stage.id);
                  }}
                >
                  {stage.kind === "WON" ? <Check className="text-success" /> : stage.kind === "LOST" ? <XCircle className="text-danger" /> : null}
                  {stage.name}
                </DropdownItem>
              ))}
            </DropdownContent>
          </DropdownMenu>
        )}
      </div>
      <div className="mt-2 flex gap-1" role="img" aria-label={`Etapa ${posicion} de ${e.etapas.length}`}>
        {e.etapas.map(({ stage, estado }) => (
          <span key={stage.id} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-500", estado === "pendiente" ? "bg-border" : stage.kind === "LOST" ? "bg-danger" : "bg-brand")} />
        ))}
      </div>
      {cerrando ? (
        <CloseDealDialog
          open
          onOpenChange={(v) => !v && setCerrando(null)}
          kind={cerrando}
          initialValue={e.opportunity.value}
          loading={move.isPending}
          onConfirm={(v) => {
            const destino = e.pipeline.stages.find((s) => s.kind === cerrando);
            if (destino) mover(destino.id, v);
          }}
        />
      ) : null}
    </div>
  );
}
