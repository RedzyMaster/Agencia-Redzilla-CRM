"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Field, Input, Select } from "@/components/ui/primitives";
import { useAccountSettings, useSettingsMutations } from "../../hooks/use-settings";
import type { AccountSettings } from "../../api/settings.service";

export function AccountTab() {
  const { data } = useAccountSettings();
  if (!data) return null;
  return <AccountForm key={data.id} data={data} />;
}

function AccountForm({ data }: { data: AccountSettings }) {
  const { updateAccount } = useSettingsMutations();
  const [form, setForm] = useState({
    name: data.name,
    color: data.branding?.primaryColor ?? "#e52228",
    logoUrl: data.branding?.logoUrl ?? "",
    saleLabel: data.saleLabel,
    goal: data.monthlySalesGoal ? String(Number(data.monthlySalesGoal)) : "",
    slaNew: data.slaNewLeadMinutes,
    slaOngoing: data.slaOngoingMinutes,
    slaResolution: data.slaResolutionHours ? String(data.slaResolutionHours) : "",
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Marca" description="Marca blanca: cambia el color y el logo, nunca la estructura." />
        <div className="space-y-4 p-5">
          <Field label="Nombre de la cuenta">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Color principal">
            <div className="flex gap-2">
              <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="h-10 max-md:h-11 w-14 cursor-pointer rounded-lg border border-border bg-surface" />
              <Input value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="font-mono" />
            </div>
          </Field>
          <Field label="URL del logo (opcional)">
            <Input value={form.logoUrl} onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} placeholder="https://…/logo.png" />
          </Field>
          <div className="rounded-xl border border-border p-4">
            <p className="mb-2 text-[12px] text-muted">Vista previa</p>
            <div className="flex items-center gap-3">
              <span className="rounded-lg px-3 py-1.5 text-sm font-medium text-white" style={{ background: form.color }}>
                Acción principal
              </span>
              <span className="text-sm font-semibold" style={{ color: form.color }}>
                Enlace destacado
              </span>
            </div>
          </div>
        </div>
      </Card>
      <Card>
        <CardHeader title="Operación" description="Cómo trabaja tu equipo" />
        <div className="space-y-4 p-5">
          <Field label="¿Cómo llaman a la venta?" hint="Se usa igual en todas las pantallas">
            <Select value={form.saleLabel} onChange={(e) => setForm({ ...form, saleLabel: e.target.value })}>
              {["Oportunidad", "Pedido", "Negocio", "Cotización"].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Select>
          </Field>
          <Field label="Meta de ventas del mes (COP)">
            <Input inputMode="numeric" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value.replace(/[^\d]/g, "") })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Respuesta a leads nuevos" hint="Minutos antes de reasignar">
              <Input type="number" min={1} value={form.slaNew} onChange={(e) => setForm({ ...form, slaNew: Number(e.target.value) })} />
            </Field>
            <Field label="Conversaciones en curso" hint="Minutos antes de reasignar">
              <Input type="number" min={1} value={form.slaOngoing} onChange={(e) => setForm({ ...form, slaOngoing: Number(e.target.value) })} />
            </Field>
          </div>
          <Field label="Plazo para resolver un chat" hint="Horas desde que se abre; vacío = sin plazo">
            <Input type="number" min={1} max={720} placeholder="Sin plazo" value={form.slaResolution} onChange={(e) => setForm({ ...form, slaResolution: e.target.value.replace(/[^\d]/g, "") })} />
          </Field>
          <p className="text-[12px] text-muted">Sugerido: 5 minutos para leads nuevos (contactar a los 5 minutos multiplica por 21 la probabilidad de calificar) y 15 para conversaciones en curso.</p>
          <Button
            variant="primary"
            loading={updateAccount.isPending}
            onClick={() =>
              updateAccount.mutate({
                name: form.name,
                branding: { primaryColor: form.color, logoUrl: form.logoUrl || undefined },
                saleLabel: form.saleLabel,
                monthlySalesGoal: form.goal ? Number(form.goal) : undefined,
                slaNewLeadMinutes: form.slaNew,
                slaOngoingMinutes: form.slaOngoing,
                slaResolutionHours: form.slaResolution ? Number(form.slaResolution) : null,
              })
            }
          >
            Guardar ajustes
          </Button>
        </div>
      </Card>
    </div>
  );
}
