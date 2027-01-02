"use client";

import { useState } from "react";
import { Check, Eye, LayoutGrid, MessageCircle, Minus, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, Card } from "@/components/ui/primitives";
import { COMO_UN_ASESOR, nombreDeRol, type PermisosPropios } from "@/features/auth/permisos";
import { ROLE_LABEL, type AccountRole } from "@/features/auth/types";
import { useTeamMutations, type Member } from "@/features/team";
import { cn } from "@/lib/utils";
import { COMPARACION, ROLES_PARA_INVITAR } from "../../lib/roles";
import { EditorDePermisos } from "./editor-permisos";

const ICONO: Partial<Record<AccountRole, typeof Eye>> = { ADMIN: ShieldCheck, MANAGER: LayoutGrid, ADVISOR: MessageCircle, VIEWER: Eye };

const igual = (a: PermisosPropios, b: PermisosPropios) => a.ve === b.ve && a.acciones.length === b.acciones.length && a.acciones.every((p) => b.acciones.includes(p));

/** Permisos de un usuario: se elige quién, se ajusta y se guarda. Pasa a Personalizado si tenía un rol fijo. */
function Personalizar({ usuarios }: { usuarios: Member[] }) {
  const { update } = useTeamMutations();
  const [id, setId] = useState<string | null>(null);
  const [cambios, setCambios] = useState<PermisosPropios | null>(null);
  const posibles = usuarios.filter((m) => m.role !== "OWNER");
  const m = posibles.find((x) => x.id === id) ?? posibles.find((x) => x.permisos) ?? posibles[0];
  if (!m) return <p className="text-sm text-muted">Todavía no hay a quién personalizar: invita a alguien primero.</p>;
  const guardados = m.permisos ?? COMO_UN_ASESOR;
  const valor = cambios ?? guardados;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <Card className="p-5">
        <h3 className="mb-2 text-sm font-bold">¿A quién?</h3>
        <div role="group" aria-label="A quién personalizar" className="max-h-96 space-y-2 overflow-y-auto p-0.5">
          {posibles.map((x) => (
            <button key={x.id} type="button" aria-pressed={x.id === m.id} onClick={() => (setId(x.id), setCambios(null))} className={cn("flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2 text-left", x.id === m.id ? "border-brand bg-brand/5" : "border-border")}>
              <Avatar name={x.name} src={x.avatarUrl} size={32} />
              <span className="min-w-0">
                <b className="block text-[13px] break-words">{x.name}</b>
                <small className="block text-[12px] text-muted">{nombreDeRol(x)}</small>
              </span>
            </button>
          ))}
        </div>
      </Card>
      <Card className="space-y-4 p-5">
        <div>
          <h2 className="text-base font-bold break-words">{m.name}</h2>
          <p className="text-[13px] text-muted">{m.permisos ? "Tiene sus propios interruptores." : `Hoy es ${ROLE_LABEL[m.role]}. Al guardar pasa a Personalizado.`}</p>
        </div>
        <EditorDePermisos value={valor} onChange={setCambios} />
        <Button variant="primary" className="min-h-11" loading={update.isPending} disabled={!!m.permisos && igual(valor, guardados)} onClick={() => update.mutate({ id: m.id, permisos: valor }, { onSuccess: () => (setId(m.id), setCambios(null)) })}>
          Guardar permisos
        </Button>
      </Card>
    </div>
  );
}

/** Cómo se agrupan las filas de la comparación. */
const GRUPOS = [
  ["Chats y clientes", ["Ver chats y contactos", "Responder clientes", "Crear etiquetas"]],
  ["Mensajes", ["Plantillas y difusiones"]],
  ["Administración", ["Invitar y cambiar roles", "Conectar canales y pagar el plan", "Ver la auditoría"]],
] as const;

const filasDe = (nombres: readonly string[]) => COMPARACION.filter((c) => nombres.includes(c.que));

function Marca({ si }: { si: boolean }) {
  return (
    <span aria-hidden className={cn("inline-grid size-7 shrink-0 place-items-center rounded-full", si ? "bg-success/10 text-success" : "bg-surface-2 text-muted")}>
      {si ? <Check className="size-4" /> : <Minus className="size-4" />}
    </span>
  );
}

/** Los cuatro roles lado a lado. */
function Comparar() {
  return (
    <Card className="overflow-hidden">
      <div tabIndex={0} role="region" aria-label="Comparación de roles" className="overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted">
              <th scope="col" className="px-4 py-3">Puede…</th>
              {ROLES_PARA_INVITAR.map((r) => (
                <th key={r.rol} scope="col" className="px-2 py-3 text-center">
                  {ROLE_LABEL[r.rol]}
                </th>
              ))}
            </tr>
          </thead>
          {GRUPOS.map(([grupo, nombres]) => (
            <tbody key={grupo}>
              <tr>
                <th scope="colgroup" colSpan={5} className="bg-surface-2 px-4 py-1.5 text-left text-xs font-extrabold">
                  {grupo}
                </th>
              </tr>
              {filasDe(nombres).map((a) => (
                <tr key={a.que} className="border-b border-border">
                  <th scope="row" className="px-4 py-2.5 text-left font-semibold">
                    {a.que}
                  </th>
                  {a.roles.map((v, i) => (
                    <td key={ROLES_PARA_INVITAR[i]!.rol} className="px-2 py-2.5 text-center">
                      {typeof v === "string" ? (
                        <small className="text-muted">{v}</small>
                      ) : (
                        <>
                          <Marca si={v} />
                          <span className="sr-only">{v ? "Sí" : "No"}</span>
                        </>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </Card>
  );
}

/** Qué puede hacer cada rol: se elige la tarjeta y se ve su lista. `personas` solo llega a quien puede cambiar permisos. */
export function RolesPermisos({ cuantos, personas }: { cuantos: (rol: AccountRole | "CUSTOM") => number; personas?: Member[] }) {
  const [elegido, setElegido] = useState<AccountRole | "CUSTOM">("ADVISOR");
  const [comparar, setComparar] = useState(false);
  const n = ROLES_PARA_INVITAR.findIndex((r) => r.rol === elegido);
  // La primera fila es el alcance («qué ve»); las demás son cosas que se pueden o no.
  const acciones = COMPARACION.slice(1);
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
                {cuantos(rol)} {cuantos(rol) === 1 ? "miembro" : "miembros"}
              </span>
            </button>
          );
        })}
      </div>
      {elegido === "CUSTOM" ? (
        personas ? (
          <Personalizar usuarios={personas} />
        ) : (
          <p className="text-sm text-muted">Cada usuario con este rol tiene sus propios interruptores. Los cambia el propietario o un administrador.</p>
        )
      ) : (
        <>
          <div role="group" aria-label="Cómo verlos" className="flex w-fit gap-0.5 rounded-2xl bg-surface-2 p-1">
            {[false, true].map((todos) => (
              <button key={String(todos)} type="button" aria-pressed={comparar === todos} onClick={() => setComparar(todos)} className={cn("min-h-11 cursor-pointer rounded-xl px-3 text-[13px] font-bold sm:min-h-9", comparar === todos ? "bg-surface text-foreground shadow-card" : "text-muted")}>
                {todos ? "Comparar todos" : "Este rol"}
              </button>
            ))}
          </div>
          {comparar ? (
            <Comparar />
          ) : (
            <Card className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 flex-1 basis-40">
                  <h2 className="text-base font-bold">{ROLE_LABEL[elegido]}</h2>
                  <p className="text-[13px] text-muted">{ROLES_PARA_INVITAR[n]!.puede}</p>
                </span>
                <b className="text-sm">
                  Puede {puede} de {acciones.length} cosas
                </b>
                <span aria-hidden className="h-2 w-36 overflow-hidden rounded-full bg-surface-2">
                  <span className="block h-full bg-brand" style={{ width: `${(puede / acciones.length) * 100}%` }} />
                </span>
              </div>
              <div className="mt-4 grid gap-x-6 gap-y-4 md:grid-cols-3">
                {GRUPOS.map(([grupo, nombres]) => (
                  <div key={grupo}>
                    <h3 className="mb-2 text-sm font-bold">{grupo}</h3>
                    <ul>
                      {filasDe(nombres).map((a) => {
                        const v = a.roles[n]!;
                        return (
                          <li key={a.que} className="flex items-center gap-3 border-t border-border py-3">
                            <Marca si={v !== false} />
                            <span className="min-w-0">
                              <span className={cn("block text-sm font-semibold", v === false && "text-muted")}>{a.que}</span>
                              <span className={cn("block text-[12px] text-muted", typeof v !== "string" && "sr-only")}>{v === true ? "Sí" : v === false ? "No" : v}</span>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
      <p className="text-[12px] text-muted">El propietario es uno solo y puede todo.</p>
    </div>
  );
}
