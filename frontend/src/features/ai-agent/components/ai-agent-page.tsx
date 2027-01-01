"use client";

import { puede } from "@/features/auth/permisos";
import { Suspense, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/primitives";
import { PageContainer } from "@/components/layout/page-header";
import { Encabezado } from "@/features/shell/components/encabezado";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { useMarcarIaRevisada } from "@/features/ayuda/hooks/use-ayuda";
import { useAgentConfig, useAgentMutations, useAiUsage } from "../hooks/use-ai-agent";
import type { AgentConfig, AgentConfigUpdate } from "../api/ai-agent.service";
import { EntrenamientoCard } from "./entrenamiento-card";
import { PanelAprendizaje, PanelConsumo, type ContextoAgente } from "./paneles-agente";
import { AgentesLista } from "./agentes-lista";
import { AgenteEditor } from "./agente-editor";
import { PESTANAS, PestanasAgente, pestanaValida, type PestanaId } from "./pestanas-agente";
import { Avanzado } from "./avanzado";
import { ConectaTuIaCard } from "./conecta-tu-ia-card";
import { ProveedoresCard } from "./proveedores-card";

/** Quienes pueden ver la configuración completa del agente; el resto, por ahora, solo ve el entrenamiento. */
const VEN_CONFIGURACION = ["OWNER", "ADMIN", "MANAGER"];
/** Quienes pueden cambiarla, y con ella los proveedores y las llaves. */
const EDITAN = ["OWNER", "ADMIN"];

export function AiAgentPage() {
  const account = useActiveAccount();
  // C2 · Abrir esta pantalla cumple «revisar la IA» y «conocer a Redzy» en los primeros pasos.
  const { pendiente, marcar, enCurso } = useMarcarIaRevisada();
  useEffect(() => {
    if (pendiente && !enCurso) marcar();
  }, [pendiente, enCurso, marcar]);
  if (account && !puede(account, "bot", VEN_CONFIGURACION.includes(account.role))) {
    // Un asesor no ve instrucciones, llaves ni consumo: solo el entrenamiento, que es lo que se abrió a todos.
    return (
      <PageContainer className="space-y-6">
        <Encabezado seccion="Redzy" titulo="Redzy propone," resalte="tú decides" detalle="Entrénalo con tus respuestas: envías, corriges o descartas." />
        <EntrenamientoCard />
      </PageContainer>
    );
  }
  // useSearchParams (la pestaña vive en la dirección) pide un Suspense.
  return (
    <Suspense fallback={<PageContainer><Skeleton className="h-96 rounded-2xl" /></PageContainer>}>
      <AiAgentCompleta />
    </Suspense>
  );
}

function AiAgentCompleta() {
  const account = useActiveAccount();
  const basico = account?.basico;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { data: cfg, isPending } = useAgentConfig();
  const { data: usage } = useAiUsage();
  const { update } = useAgentMutations();
  const [draft, setDraft] = useState<AgentConfigUpdate>({});
  const canEdit = !!account && puede(account, "bot", EDITAN.includes(account.role));

  if (isPending || !cfg) {
    return (
      <PageContainer>
        <Skeleton className="h-96 rounded-2xl" />
      </PageContainer>
    );
  }

  // Los proveedores y sus llaves son solo de dueño y administrador: el gerente no ve esa pestaña.
  // Quien modifica el bot por permiso propio no ve llaves ni consumo.
  const propio = !!account?.permisos;
  const visibles = PESTANAS.map((p) => p.id).filter((id) => (id === "proveedores" ? canEdit && !propio : id === "consumo" ? !propio : true));
  const activa = pestanaValida(params.get("pestana"), visibles);
  const ir = (p: PestanaId) => router.replace(`${pathname}?pestana=${p}`, { scroll: false });
  // El agente abierto vive en la dirección, para poder volver y compartirla.
  const agenteAbierto = params.get("agente");
  const abrirAgente = (id: string) => router.push(`${pathname}?agente=${encodeURIComponent(id)}`, { scroll: false });
  const verAgentes = () => router.replace(pathname, { scroll: false });

  const v: AgentConfig = { ...cfg, ...draft };
  const set: ContextoAgente["set"] = (k, val) => setDraft((d) => ({ ...d, [k]: val }));
  const ctx: ContextoAgente = { cfg, v, set, canEdit };
  const dirty = Object.keys(draft).length > 0;

  return (
    <PageContainer className="space-y-6">
      <Encabezado 
        seccion="Redzy"
        titulo="Redzy trabaja,"
        resalte="tú decides"
        detalle="Atiende a tus clientes y trabaja por dentro: resume, etiqueta, califica y aprende."
        acciones={
          // Aquí solo se guarda el tope del consumo; cada agente se guarda desde su editor.
          canEdit && activa === "consumo" ? (
            <Button variant="primary" onClick={() => update.mutate(draft, { onSuccess: () => setDraft({}) })} disabled={!dirty} loading={update.isPending}>
              Guardar cambios
            </Button>
          ) : null
        }
      />

      {/* Con un agente abierto se sale por «← Agentes», que avisa si quedan cambios sin guardar. */}
      {activa === "agentes" && agenteAbierto ? null : <PestanasAgente visibles={visibles} activa={activa} onChange={ir} />}

      <div id="panel-agente" role="tabpanel" aria-labelledby={`pestana-${activa}`} className="space-y-6">
        {activa === "agentes" ? agenteAbierto ? <AgenteEditor id={agenteAbierto} canEdit={canEdit} volver={verAgentes} abrir={abrirAgente} /> : <AgentesLista canEdit={canEdit} abrir={abrirAgente} /> : null}
        {activa === "aprendizaje" ? <PanelAprendizaje /> : null}
        {activa === "proveedores" ? (
          <div className="space-y-6">
            <ConectaTuIaCard />
            {basico ? null : (
              <Avanzado testId="avanzado-proveedores" ayuda="Proveedores y modelos con los que Redzy atiende y trabaja por dentro">
                <ProveedoresCard role="ATENCION" />
                <ProveedoresCard role="INTERNO" />
              </Avanzado>
            )}
          </div>
        ) : null}
        {activa === "consumo" ? <PanelConsumo ctx={ctx} usage={usage} /> : null}
      </div>
    </PageContainer>
  );
}
