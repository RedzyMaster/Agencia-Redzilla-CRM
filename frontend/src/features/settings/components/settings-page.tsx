"use client";

import { ajustesDePersonalizado } from "@/features/shell/navigation";
import { useState } from "react";
import { Building2, Code2, FileText, Filter, MessageCircle, ShieldCheck, Tags, Users } from "lucide-react";
import { PageContainer } from "@/components/layout/page-header";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { AuditoriaTab } from "@/features/audit/components/auditoria-tab";
import { Encabezado } from "@/features/shell/components/encabezado";
import { cn } from "@/lib/utils";
import { ApiWebhooksTab } from "./api-webhooks-tab";
import { ChannelsTab } from "./tabs/canales-tab";
import { AccountTab } from "./tabs/cuenta-tab";
import { PipelineTab } from "./tabs/embudo-tab";
import { TeamTab } from "./tabs/equipo-tab";
import { TagsTab } from "./tabs/etiquetas-tab";
import { PlantillasCard } from "./plantillas-card";

const TABS = ["cuenta", "equipo", "canales", "plantillas", "etiquetas", "embudo", "api", "auditoria"] as const;
type Tab = (typeof TABS)[number];

/** Cada sección: su pestaña y la frase de arriba (con la última parte en rojo). */
const SECCIONES: Record<Tab, { nombre: string; icono: typeof Users; titulo: string; resalte: string; redzy: string }> = {
  cuenta: { nombre: "Cuenta y marca", icono: Building2, titulo: "Tu", resalte: "cuenta", redzy: "trabaja" },
  equipo: { nombre: "Equipo", icono: Users, titulo: "Tu", resalte: "equipo", redzy: "saluda" },
  canales: { nombre: "Canales", icono: MessageCircle, titulo: "Tus", resalte: "canales", redzy: "informes/llamada" },
  plantillas: { nombre: "Plantillas", icono: FileText, titulo: "Tus", resalte: "plantillas", redzy: "informes/cartero" },
  etiquetas: { nombre: "Etiquetas", icono: Tags, titulo: "Tus", resalte: "etiquetas", redzy: "informes/carpeta" },
  embudo: { nombre: "Embudo", icono: Filter, titulo: "Tu", resalte: "embudo", redzy: "informes/mapa" },
  api: { nombre: "API y webhooks", icono: Code2, titulo: "Tus", resalte: "conexiones", redzy: "informes/meta" },
  auditoria: { nombre: "Auditoría", icono: ShieldCheck, titulo: "Quién hizo", resalte: "qué", redzy: "informes/inventor" },
};

export function SettingsPage({ tabInicial }: { tabInicial?: string }) {
  const account = useActiveAccount();
  // Llaves, webhooks y la auditoría muestran datos de toda la cuenta: solo propietario y administrador.
  const veApi = account?.role === "OWNER" || account?.role === "ADMIN";
  // R1 · En el Básico no están «Cuenta y marca», «Embudo» ni «API y webhooks»; se abre en «Equipo».
  const basico = Boolean(account?.basico);
  const propias: Tab[] | null = account?.permisos ? ajustesDePersonalizado(account.permisos) : null;
  const inicial: Tab = propias ? (propias[0] ?? "equipo") : basico ? "equipo" : "cuenta";
  const [elegida, setTab] = useState<Tab | null>(() => TABS.find((t) => t === tabInicial) ?? null);
  const tab = elegida ?? inicial;
  const permitida = (t: Tab) => (propias ? propias.includes(t) : !(basico && (t === "cuenta" || t === "embudo" || t === "api")) && !((t === "api" || t === "auditoria") && !veApi));
  const tabVisible: Tab = permitida(tab) ? tab : inicial;
  const visibles = TABS.filter(permitida);
  return (
    <PageContainer className="space-y-5">
      <Encabezado seccion="Ajustes" titulo={SECCIONES[tabVisible].titulo} resalte={SECCIONES[tabVisible].resalte} miga={SECCIONES[tabVisible].nombre} imagen={`/redzy/${SECCIONES[tabVisible].redzy}.webp`} />
      <div role="group" aria-label="Secciones de Ajustes" className="flex max-w-full gap-1 overflow-x-auto border-b border-border">
        {visibles.map((t) => {
          const Icono = SECCIONES[t].icono;
          return (
            <button
              key={t}
              type="button"
              aria-pressed={tabVisible === t}
              onClick={() => {
                setTab(t);
                // La pestaña queda en la dirección: recargar o compartir el enlace vuelve aquí. No pide nada al servidor.
                window.history.replaceState(null, "", `/ajustes?tab=${t}`);
              }}
              className={cn(
                "flex min-h-11 shrink-0 cursor-pointer items-center gap-2 border-b-4 px-3 text-sm font-bold whitespace-nowrap",
                tabVisible === t ? "border-brand text-foreground" : "border-transparent text-muted hover:text-foreground",
              )}
            >
              <Icono aria-hidden className={cn("size-4", tabVisible === t && "text-brand")} />
              {SECCIONES[t].nombre}
            </button>
          );
        })}
      </div>
      {tabVisible === "cuenta" ? <AccountTab /> : tabVisible === "equipo" ? <TeamTab /> : tabVisible === "canales" ? <ChannelsTab /> : tabVisible === "plantillas" ? <PlantillasCard /> : tabVisible === "etiquetas" ? <TagsTab /> : tabVisible === "api" ? <ApiWebhooksTab /> : tabVisible === "auditoria" ? <AuditoriaTab /> : <PipelineTab />}
    </PageContainer>
  );
}
