"use client";

import { useActiveAccount } from "@/features/auth/store/session.store";
import { Brain, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { Badge, Card, CardHeader, Field, Input } from "@/components/ui/primitives";
import { formatNumber, formatUsd } from "@/lib/format";
import type { AgentConfig, AgentConfigUpdate, UsageReport } from "../api/ai-agent.service";
import { EntrenamientoCard } from "./entrenamiento-card";
import { LeccionesCard } from "./lecciones-card";
import { PreguntasCard } from "./preguntas-card";
import { Avanzado } from "./avanzado";
import { ConsumoIa } from "./consumo-ia";
import { ROLES } from "./proveedores-card";

const TASK_LABEL: Record<string, string> = { REPLY: "Responder", SUGGEST: "Sugerir", SUMMARIZE: "Resumir", TAG: "Etiquetar", QUALIFY: "Calificar", LAB: "Laboratorio", READ: "Leer archivos" };

/** Lo que cada panel necesita: la configuración (con lo editado sin guardar), cómo cambiarla y si puede hacerlo. */
export interface ContextoAgente {
  cfg: AgentConfig;
  v: AgentConfig;
  set: <K extends keyof AgentConfigUpdate>(k: K, val: AgentConfigUpdate[K]) => void;
  canEdit: boolean;
}

/** La barra en dólares del tope mensual: solo en «Avanzado», para las cuentas que ya fijaron un tope. */
function BarraDolares({ cfg, v }: { cfg: AgentConfig; v: AgentConfig }) {
  const pct = v.monthlyBudgetUsd ? Math.min(100, (cfg.monthSpendUsd / v.monthlyBudgetUsd) * 100) : 0;
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-[13px]">
        <span className="flex items-center gap-1.5">
          <Wallet className="size-4 text-muted" /> Gasto del mes
        </span>
        <span className="font-semibold tabular">
          {formatUsd(cfg.monthSpendUsd, 2)} {v.monthlyBudgetUsd ? `de ${formatUsd(v.monthlyBudgetUsd, 0)}` : ""}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Trabajo interno y aprendizaje: qué hace la IA interna y el entrenamiento que mide qué tan bien responde la de atención. */
export function PanelAprendizaje() {
  return (
    <div className="space-y-6">
      <Card data-testid="aprendizaje-interno" className="space-y-2 p-5">
        <div className="flex items-center gap-2">
          <Brain className="size-5 text-brand" />
          <h3 className="text-[15px] font-semibold">{ROLES.INTERNO.titulo}</h3>
        </div>
        <p className="text-sm text-muted">
          En el trabajo interno, Redzy lee todas las conversaciones para resumirlas, etiquetarlas y calificarlas, y de ahí aprende cómo atiende tu equipo. Ahí nunca le escribe a un cliente. Lo que aprende lo usa al atender solo cuando tú lo
          apruebas.
        </p>
        <p className="flex items-start gap-2 text-sm text-muted">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-brand" />
          Con lo que lee propone lecciones: tú las apruebas con un clic y Redzy las usa con tus clientes desde ese momento.
        </p>
      </Card>
      <PreguntasCard />
      <LeccionesCard />
      <EntrenamientoCard />
    </div>
  );
}

/** Consumo: el porcentaje de la IA de hoy, en simple; el tope en dólares, los modelos y los tokens quedan en «Avanzado». */
export function PanelConsumo({ ctx, usage }: { ctx: ContextoAgente; usage?: UsageReport }) {
  const basico = useActiveAccount()?.basico;
  const { cfg, v, set, canEdit } = ctx;
  return (
    <div className="space-y-6">
      <ConsumoIa />
      {basico ? null : <Avanzado testId="avanzado-consumo" ayuda="Tope en dólares y detalle por modelo">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="h-fit">
            <CardHeader title="Tope mensual en dólares" description="Para quien ya fijó un tope de gasto. Al llegar, las conversaciones pasan a un asesor." />
            <div className="space-y-4 p-5">
              <BarraDolares cfg={cfg} v={v} />
              <Field label="Tope mensual (USD)" hint="Vacío: sin tope.">
                <Input type="number" inputMode="decimal" min={0} value={v.monthlyBudgetUsd ?? ""} onChange={(e) => set("monthlyBudgetUsd", e.target.value === "" ? null : Number(e.target.value))} disabled={!canEdit} placeholder="Sin tope" />
              </Field>
            </div>
          </Card>
          {usage ? (
            <Card>
              <CardHeader title="Consumo del mes" description="Por modelo y por tarea" />
              <div className="space-y-4 p-5 text-[13px]">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-surface-2 p-2">
                    <p className="text-[11px] text-muted">Llamadas</p>
                    <p className="font-bold tabular">{formatNumber(usage.totals.calls)}</p>
                  </div>
                  <div className="rounded-xl bg-surface-2 p-2">
                    <p className="text-[11px] text-muted">Tokens</p>
                    <p className="font-bold tabular">{formatNumber(usage.totals.inputTokens + usage.totals.outputTokens)}</p>
                  </div>
                  <div className="rounded-xl bg-surface-2 p-2">
                    <p className="text-[11px] text-muted">Respaldo</p>
                    <p className="font-bold tabular">{usage.totals.fallbackCalls}</p>
                  </div>
                </div>
                {usage.byModel.map((m) => (
                  <div key={m.model} className="flex justify-between gap-3">
                    <span className="min-w-0 break-all font-mono text-[12px]">{m.model}</span>
                    <span className="shrink-0 tabular">
                      {formatUsd(m.costUsd)} · {m.calls}
                    </span>
                  </div>
                ))}
                <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
                  {usage.byTask.map((t) => (
                    <Badge key={t.task}>
                      {TASK_LABEL[t.task] ?? t.task}: {formatUsd(t.costUsd, 3)}
                    </Badge>
                  ))}
                </div>
              </div>
            </Card>
          ) : null}
        </div>
      </Avanzado>}

      <Card className="flex items-start gap-3 p-4 text-[13px] text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
        <p>Tus llaves se guardan cifradas y nunca se muestran completas. Redzy se limita al negocio de la cuenta, como exige la política de Meta.</p>
      </Card>
    </div>
  );
}
