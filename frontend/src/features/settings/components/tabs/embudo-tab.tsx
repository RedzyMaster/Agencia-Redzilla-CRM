"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Input } from "@/components/ui/primitives";
import { usePipelineMutations, usePipelines } from "@/features/pipeline/hooks/use-pipeline";
import type { Pipeline } from "@/features/pipeline/types";

export function PipelineTab() {
  const { data } = usePipelines();
  const pipeline = data?.[0];
  if (!pipeline) return null;
  return <StagesEditor key={pipeline.stages.map((s) => s.id).join()} pipeline={pipeline} />;
}

function StagesEditor({ pipeline }: { pipeline: Pipeline }) {
  const { saveStages } = usePipelineMutations();
  const [stages, setStages] = useState(pipeline.stages);
  const open = stages.filter((s) => s.kind === "OPEN");
  return (
    <Card>
      <CardHeader title={`Etapas de «${pipeline.name}»`} description="Probabilidad de cierre y días máximos antes de marcar estancada. Ganado y perdido se renombran pero no se borran." />
      <div className="space-y-2 p-5">
        {open.map((s, i) => (
          <div key={s.id ?? i} className="flex flex-wrap items-center gap-2">
            <span className="w-6 text-center text-[12px] text-muted">{i + 1}</span>
            <Input value={s.name} onChange={(e) => setStages(stages.map((x) => (x === s ? { ...x, name: e.target.value } : x)))} className="max-w-56" />
            <Input type="number" min={0} max={100} value={s.probability} onChange={(e) => setStages(stages.map((x) => (x === s ? { ...x, probability: Number(e.target.value) } : x)))} className="w-24" aria-label="Probabilidad" />
            <span className="text-[12px] text-muted">%</span>
            <Input type="number" min={1} value={s.staleDays} onChange={(e) => setStages(stages.map((x) => (x === s ? { ...x, staleDays: Number(e.target.value) } : x)))} className="w-24" aria-label="Días a estancada" />
            <span className="text-[12px] text-muted">días</span>
            <label className="flex items-center gap-1.5 text-[12px]">
              <input type="radio" name="qualified" checked={s.isQualified} onChange={() => setStages(stages.map((x) => ({ ...x, isQualified: x === s })))} className="accent-[var(--brand)]" /> Lead calificado
            </label>
          </div>
        ))}
        <div className="flex gap-2 pt-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setStages([...open, { id: "", pipelineId: pipeline.id, name: "Nueva etapa", position: open.length, probability: 50, staleDays: 7, kind: "OPEN", isQualified: false, color: null }, ...stages.filter((s) => s.kind !== "OPEN")])}
          >
            <Plus /> Agregar etapa
          </Button>
          <Button
            size="sm"
            variant="primary"
            loading={saveStages.isPending}
            onClick={() =>
              saveStages.mutate({
                pipelineId: pipeline.id,
                stages: open.map((s) => ({ id: s.id || undefined, name: s.name, probability: s.probability, staleDays: s.staleDays, isQualified: s.isQualified, color: s.color ?? undefined })),
              })
            }
          >
            Guardar etapas
          </Button>
        </div>
      </div>
    </Card>
  );
}
