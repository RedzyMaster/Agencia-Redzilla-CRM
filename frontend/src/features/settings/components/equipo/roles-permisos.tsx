"use client";

import { useState } from "react";
import { Check, Eye, LayoutGrid, MessageCircle, Minus, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Field, Select } from "@/components/ui/primitives";
import { COMO_UN_ASESOR, nombreDeRol, type PermisosPropios } from "@/features/auth/permisos";
import { ROLE_LABEL, type AccountRole } from "@/features/auth/types";
import { useTeamMutations, type Member } from "@/features/team";
import { cn } from "@/lib/utils";
import { COMPARACION, ROLES_PARA_INVITAR } from "../../lib/roles";
import { EditorDePermisos } from "./editor-permisos";

const ICONO: Partial<Record<AccountRole, typeof Eye>> = { ADMIN: ShieldCheck, MANAGER: LayoutGrid, ADVISOR: MessageCircle, VIEWER: Eye };

const igual = (a: PermisosPropios, b: PermisosPropios) => a.ve === b.ve && a.acciones.length === b.acciones.length && a.acciones.every((p) => b.acciones.includes(p));

/** Permisos de una persona: se elige quién, se ajusta y se guarda. Pasa a Personalizado si tenía un rol fijo. */
function Personalizar({ personas }: { personas: Member[] }) {
  const { update } = useTeamMutations();
  const [id, setId] = useState<string | null>(null);
  const [cambios, setCambios] = useState<PermisosPropios | null>(null);
  const posibles = personas.filter((m) => m.role !== "OWNER");
  const m = posibles.find((x) => x.id === id) ?? posibles.find((x) => x.permisos) ?? posibles[0];
  if (!m) return <p className="text-sm text-muted">Todavía no hay a quién personalizar: invita a alguien primero.</p>;
  const guardados = m.permisos ?? COMO_UN_ASESOR;
  const valor = cambios ?? guardados;
  return (
    <Card className="space-y-4 p-5">
      <Field label="Persona">
        <Select aria-label="Persona" value={m.id} onChange={(e) => (setId(e.target.value), setCambios(null))} className="w-full max-md:min-h-11 sm:w-80">
          {posibles.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} · {nombreDeRol(x)}
            </option>
          ))}
        </Select>
      </Field>
      {m.permisos ? null : <p className="text-[13px] text-muted">Hoy es {ROLE_LABEL[m.role]}. Al guardar pasa a Personalizado.</p>}
      <EditorDePermisos value={valor} onChange={setCambios} />
      <Button variant="primary" className="min-h-11" loading={update.isPending} disabled={!!m.permisos && igual(valor, guardados)} onClick={() => update.mutate({ id: m.id, permisos: valor }, { onSuccess: () => (setId(m.id), setCambios(null)) })}>
        Guardar permisos
      </Button>
    </Card>
  );
}

/** Qué puede hacer cada rol: se elige la tarjeta y se ve su lista. `personas` solo llega a quien puede cambiar permisos. */
export function RolesPermisos({ cuantos, personas }: { cuantos: (rol: AccountRole | "CUSTOM") => number; personas?: Member[] }) {
  const [elegido, setElegido] = useState<AccountRole | "CUSTOM">("ADVISOR");
  const n = ROLES_PARA_INVITAR.findIndex((r) => r.rol === elegido);
  const [ve, ...acciones] = COMPARACION;
  const puede = acciones.filter((a) => a.roles[n] !== false).length;
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Roles" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[...ROLES_PARA_INVITAR.map((r) => r.rol), "CUSTOM" as const].map((rol) => {
          const Icono = rol === "CUSTOM" ? SlidersHorizontal : ICONO[rol]!;
          return (
            <button key={rol} type="button" aria-pressed={elegido === rol} onClick={() => setElegido(rol)} className={cn("cursor-pointer rounded-3xl border-2 bg-surface p-4 text-left", elegido === rol ? "border-brand bg-brand/5" : "border-border")}>
              <span aria-hidden className="grid size-11 place-items-center rounded-2xl bg-brand/10 text-brand">
                <Icono className="size-5" />
              </span>
              <span className="mt-2 block text-sm font-bold">{rol === "CUSTOM" ? "Personalizado" : ROLE_LABEL[rol]}</span>
              <span className="block text-[13px] text-muted">
                {cuantos(rol)} {cuantos(rol) === 1 ? "persona" : "personas"}
              </span>
            </button>
          );
        })}
      </div>
      {elegido === "CUSTOM" ? (
        personas ? (
          <Personalizar personas={personas} />
        ) : (
          <p className="text-sm text-muted">Cada persona con este rol tiene sus propios interruptores. Los cambia el propietario o un administrador.</p>
        )
      ) : (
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
      )}
      <p className="text-[12px] text-muted">El propietario es uno solo y puede todo.</p>
    </div>
  );
}
