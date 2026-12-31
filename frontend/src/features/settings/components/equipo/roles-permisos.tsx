"use client";

import { useState } from "react";
import { Check, Eye, LayoutGrid, MessageCircle, Minus, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { ROLE_LABEL, type AccountRole } from "@/features/auth/types";
import { cn } from "@/lib/utils";
import { COMPARACION, ROLES_PARA_INVITAR } from "../../lib/roles";

const ICONO: Partial<Record<AccountRole, typeof Eye>> = { ADMIN: ShieldCheck, MANAGER: LayoutGrid, ADVISOR: MessageCircle, VIEWER: Eye };

/** Qué puede hacer cada rol: se elige la tarjeta y se ve su lista. */
export function RolesPermisos({ cuantos }: { cuantos: (rol: AccountRole) => number }) {
  const [elegido, setElegido] = useState<AccountRole>("ADVISOR");
  const n = ROLES_PARA_INVITAR.findIndex((r) => r.rol === elegido);
  const [ve, ...acciones] = COMPARACION;
  const puede = acciones.filter((a) => a.roles[n] !== false).length;
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Roles" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {ROLES_PARA_INVITAR.map(({ rol }) => {
          const Icono = ICONO[rol]!;
          return (
            <button key={rol} type="button" aria-pressed={elegido === rol} onClick={() => setElegido(rol)} className={cn("cursor-pointer rounded-3xl border-2 bg-surface p-4 text-left", elegido === rol ? "border-brand bg-brand/5" : "border-border")}>
              <span aria-hidden className="grid size-11 place-items-center rounded-2xl bg-brand/10 text-brand">
                <Icono className="size-5" />
              </span>
              <span className="mt-2 block text-sm font-bold">{ROLE_LABEL[rol]}</span>
              <span className="block text-[13px] text-muted">
                {cuantos(rol)} {cuantos(rol) === 1 ? "persona" : "personas"}
              </span>
            </button>
          );
        })}
      </div>
      <Card className="p-5">
        <h2 className="text-base font-bold">{ROLE_LABEL[elegido]}</h2>
        <p className="text-[13px] text-muted">{ROLES_PARA_INVITAR[n]!.puede}</p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <b className="text-sm">
            Puede {puede} de {acciones.length} cosas
          </b>
          <span aria-hidden className="h-2 w-36 overflow-hidden rounded-full bg-surface-2">
            <span className="block h-full bg-brand" style={{ width: `${(puede / acciones.length) * 100}%` }} />
          </span>
        </div>
        <p className="mt-3 text-sm">
          <span className="text-muted">Chats y contactos que ve:</span> <b>{ve!.roles[n]}</b>
        </p>
        <ul className="mt-2 grid gap-x-6 md:grid-cols-2">
          {acciones.map((a) => {
            const v = a.roles[n]!;
            return (
              <li key={a.que} className="flex items-center gap-3 border-t border-border py-3">
                <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center rounded-full", v ? "bg-success/10 text-success" : "bg-surface-2 text-muted")}>
                  {v ? <Check className="size-4" /> : <Minus className="size-4" />}
                </span>
                <span className={cn("min-w-0 flex-1 text-sm font-semibold", !v && "text-muted")}>{a.que}</span>
                <span className={cn("text-[12px] text-muted", typeof v !== "string" && "sr-only")}>{v === true ? "Sí" : v === false ? "No" : v}</span>
              </li>
            );
          })}
        </ul>
      </Card>
      <p className="text-[12px] text-muted">El propietario es uno solo y puede todo.</p>
    </div>
  );
}
