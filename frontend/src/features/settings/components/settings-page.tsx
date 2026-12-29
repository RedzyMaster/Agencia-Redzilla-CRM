"use client";

import { useState } from "react";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Segmented } from "@/components/ui/primitives";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { AuditoriaTab } from "@/features/audit/components/auditoria-tab";
import { ApiWebhooksTab } from "./api-webhooks-tab";
import { ChannelsTab } from "./tabs/canales-tab";
import { AccountTab } from "./tabs/cuenta-tab";
import { PipelineTab } from "./tabs/embudo-tab";
import { TeamTab } from "./tabs/equipo-tab";
import { TagsTab } from "./tabs/etiquetas-tab";
import { PlantillasCard } from "./plantillas-card";

const TABS = ["cuenta", "equipo", "canales", "plantillas", "etiquetas", "embudo", "api", "auditoria"] as const;
type Tab = (typeof TABS)[number];

export function SettingsPage({ tabInicial }: { tabInicial?: string }) {
  const account = useActiveAccount();
  // Llaves, webhooks y la auditoría muestran datos de toda la cuenta: solo propietario y administrador.
  const veApi = account?.role === "OWNER" || account?.role === "ADMIN";
  // R1 · En el Básico no están «Cuenta y marca», «Embudo» ni «API y webhooks»; se abre en «Equipo».
  const basico = Boolean(account?.basico);
  const inicial: Tab = basico ? "equipo" : "cuenta";
  const [elegida, setTab] = useState<Tab | null>(() => TABS.find((t) => t === tabInicial) ?? null);
  const tab = elegida ?? inicial;
  const tabVisible: Tab = ((tab === "api" || tab === "auditoria") && !veApi) || (basico && (tab === "cuenta" || tab === "embudo" || tab === "api")) ? inicial : tab;
  return (
    <PageContainer className="space-y-6">
      <PageHeader title="Ajustes" description={account?.name} />
      <Segmented
        label="Secciones de Ajustes"
        deslizante
        className="max-w-full overflow-x-auto"
        value={tabVisible}
        onChange={(t) => {
          setTab(t);
          // La pestaña queda en la dirección: recargar o compartir el enlace vuelve aquí. No pide nada al servidor.
          window.history.replaceState(null, "", `/ajustes?tab=${t}`);
        }}
        options={[
          ...(basico ? [] : [{ value: "cuenta" as const, label: "Cuenta y marca" }]),
          { value: "equipo", label: "Equipo" },
          { value: "canales", label: "Canales" },
          { value: "plantillas", label: "Plantillas" },
          { value: "etiquetas", label: "Etiquetas" },
          ...(basico ? [] : [{ value: "embudo" as const, label: "Embudo" }]),
          ...(veApi && !basico ? [{ value: "api" as const, label: "API y webhooks" }] : []),
          ...(veApi ? [{ value: "auditoria" as const, label: "Auditoría" }] : []),
        ]}
      />
      {tabVisible === "cuenta" ? <AccountTab /> : tabVisible === "equipo" ? <TeamTab /> : tabVisible === "canales" ? <ChannelsTab /> : tabVisible === "plantillas" ? <PlantillasCard /> : tabVisible === "etiquetas" ? <TagsTab /> : tabVisible === "api" ? <ApiWebhooksTab /> : tabVisible === "auditoria" ? <AuditoriaTab /> : <PipelineTab />}
    </PageContainer>
  );
}
