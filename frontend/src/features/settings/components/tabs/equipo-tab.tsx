"use client";

import { useState } from "react";
import { Check, Mail, Plus, Search, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Aviso, Avatar, Badge, Card, Input, Select, Skeleton, Switch } from "@/components/ui/primitives";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import { ROLE_LABEL, type AccountRole } from "@/features/auth/types";
import { usePushMembers } from "@/features/push";
import { BOTON_DEL_HEROE, Cabecera, Dato, Heroe } from "@/features/shell/components/piezas-cuenta";
import { useUsoDelPlan } from "@/features/shell/hooks/use-cobro";
import { PRESENCE_COLOR, PRESENCE_LABEL, useMembers, useTeamMutations, type Invitacion, type Member } from "@/features/team";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { COMPARACION, conPermisosExtra, ROLES_PARA_INVITAR } from "../../lib/roles";
import { EnlacesDeInvitacion, InvitarPersonas } from "../invitar-personas";

type Vista = "personas" | "invitaciones" | "sinAcceso";

/** Las columnas de la lista en el computador; en el celular cada persona es una tarjeta. */
const COLUMNAS = "xl:grid xl:grid-cols-[minmax(0,1.6fr)_11rem_9.5rem_minmax(0,1fr)_8.5rem] xl:items-center xl:gap-3";

const sinTildes = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const diasPara = (fecha: string) => Math.max(0, Math.ceil((new Date(fecha).getTime() - Date.now()) / 86_400_000));

/** Un interruptor con su nombre a la vista, para que se sepa cuál es cuál. */
function Permiso({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2 text-[13px] text-muted">
      {children}
      {titulo}
    </span>
  );
}

function FilaPersona({ m, gestiona, soyYo, dispositivos }: { m: Member; gestiona: boolean; soyYo: boolean; dispositivos: number | null }) {
  const { update } = useTeamMutations();
  const editable = gestiona && m.role !== "OWNER";
  return (
    <li className={cn("flex flex-col gap-3 border-t border-border px-5 py-3", COLUMNAS)}>
      <div className="flex min-w-0 items-center gap-3">
        <span className="relative shrink-0">
          <Avatar name={m.name} size={38} />
          <span aria-hidden className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-surface" style={{ background: PRESENCE_COLOR[m.presence] }} />
        </span>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold break-words">
            {m.name}
            {soyYo ? <Badge tone="neutral">Tú</Badge> : null}
          </p>
          <p className="text-[12.5px] break-all text-muted">{m.email}</p>
          <p className="text-[12px] text-muted">
            {PRESENCE_LABEL[m.presence]}
            {m.lastSeenAt ? ` · ${timeAgo(m.lastSeenAt)}` : ""}
          </p>
        </div>
      </div>
      <div>
        {editable ? (
          <Select aria-label={`Rol de ${m.name}`} value={m.role} onChange={(e) => update.mutate({ id: m.id, role: e.target.value as AccountRole })} className="h-9 w-full max-w-56 text-[13px] max-md:h-11">
            {ROLES_PARA_INVITAR.map((r) => (
              <option key={r.rol} value={r.rol}>
                {ROLE_LABEL[r.rol]}
              </option>
            ))}
          </Select>
        ) : (
          <Badge tone={m.role === "OWNER" ? "brand" : "neutral"}>{ROLE_LABEL[m.role]}</Badge>
        )}
      </div>
      <div className="space-y-2">
        {editable && conPermisosExtra(m.role) ? (
          <>
            <Permiso titulo="Plantillas">
              <Switch checked={m.canManageTemplates} onCheckedChange={(v) => update.mutate({ id: m.id, canManageTemplates: v })} label="Puede gestionar plantillas" />
            </Permiso>
            <Permiso titulo="Difusiones">
              <Switch checked={m.canSendBroadcasts} onCheckedChange={(v) => update.mutate({ id: m.id, canSendBroadcasts: v })} label="Puede enviar difusiones" />
            </Permiso>
          </>
        ) : (
          <p className="text-[12.5px] text-muted">{m.role === "OWNER" || m.role === "ADMIN" ? "Todo, por su rol" : "Sin permisos extra"}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge tone={m.attentionScore >= 60 ? "success" : "danger"}>Atención {m.attentionScore}</Badge>
        {dispositivos === null ? null : dispositivos > 0 ? (
          <Badge tone="success">
            Avisos activados · {dispositivos} {dispositivos === 1 ? "dispositivo" : "dispositivos"}
          </Badge>
        ) : (
          <Badge tone="neutral">Sin avisos</Badge>
        )}
      </div>
      <div>
        {editable ? (
          <Permiso titulo="Activo">
            <Switch checked={m.isActive} onCheckedChange={(v) => update.mutate({ id: m.id, isActive: v })} label="Activo" />
          </Permiso>
        ) : (
          <span className="text-muted max-xl:hidden">—</span>
        )}
      </div>
    </li>
  );
}

function FilaInvitacion({ i, gestiona, onReenviar, onCancelar, reenviando, ocupado }: { i: Invitacion; gestiona: boolean; onReenviar: () => void; onCancelar: () => void; reenviando: boolean; ocupado: boolean }) {
  const extras = [i.canManageTemplates ? "Plantillas" : null, i.canSendBroadcasts ? "Difusiones" : null].filter(Boolean).join(" y ");
  const dias = diasPara(i.expiresAt);
  return (
    <li className={cn("flex flex-col gap-3 border-t border-border px-5 py-3", COLUMNAS)}>
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden className="grid size-[38px] shrink-0 place-items-center rounded-full bg-surface-2 text-muted">
          <Mail className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold break-all">{i.email}</p>
          <p className="text-[12px] text-muted">{dias <= 1 ? "vence hoy o mañana" : `vence en ${dias} días`}</p>
        </div>
      </div>
      <p className="text-[13px]">{ROLE_LABEL[i.role]}</p>
      <p className="text-[12.5px] text-muted">{extras || "Sin permisos extra"}</p>
      <div>
        <Badge tone="warning">Invitación pendiente</Badge>
      </div>
      <div className="flex flex-wrap gap-2">
        {gestiona && i.role !== "OWNER" ? (
          <>
            <Button size="sm" variant="secondary" className="min-h-11 xl:min-h-0" loading={reenviando} disabled={ocupado} aria-label={`Reenviar la invitación a ${i.email}`} onClick={onReenviar}>
              Reenviar
            </Button>
            <Button size="sm" variant="ghost" className="min-h-11 xl:min-h-0" aria-label={`Cancelar la invitación a ${i.email}`} onClick={onCancelar}>
              Cancelar
            </Button>
          </>
        ) : null}
      </div>
    </li>
  );
}

export function TeamTab() {
  const { data, isPending, isError, refetch } = useMembers();
  const { invite, cancelar } = useTeamMutations();
  const { data: push } = usePushMembers();
  const { data: uso } = useUsoDelPlan();
  const rol = useActiveAccount()?.role;
  const yo = useSession((s) => s.user?.id);
  const gestiona = rol === "OWNER" || rol === "ADMIN";
  const [invitando, setInvitando] = useState(false);
  const [vista, setVista] = useState<Vista>("personas");
  const [texto, setTexto] = useState("");
  const [filtroRol, setFiltroRol] = useState<"" | AccountRole>("");
  const [porCancelar, setPorCancelar] = useState<Invitacion | null>(null);
  const [enlaces, setEnlaces] = useState<{ correo: string; enlace: string }[]>([]);

  const miembros = data?.members ?? [];
  const invitaciones = data?.invitations ?? [];
  const activos = miembros.filter((m) => m.isActive);
  const sinAcceso = miembros.filter((m) => !m.isActive);
  const conectados = activos.filter((m) => m.presence === "ONLINE").length;
  const dispositivos = new Map((push?.members ?? []).map((p) => [p.userId, p.devices]));
  const sinAvisos = activos.filter((m) => !dispositivos.get(m.userId)).length;
  const atencionBaja = activos.filter((m) => m.attentionScore < 60).length;
  const limite = uso?.limits.find((l) => l.key === "users");

  const buscado = sinTildes(texto.trim());
  const coincide = (nombre: string, correo: string, r: AccountRole) => (!filtroRol || r === filtroRol) && (!buscado || sinTildes(`${nombre} ${correo}`).includes(buscado));
  const verMiembros = (vista === "personas" ? activos : vista === "sinAcceso" ? sinAcceso : []).filter((m) => coincide(m.name, m.email, m.role));
  const verInvitaciones = (vista === "sinAcceso" ? [] : invitaciones).filter((i) => coincide("", i.email, i.role));

  const reenviar = (i: Invitacion) =>
    invite.mutate(
      { email: i.email, role: i.role, permisos: { canManageTemplates: i.canManageTemplates, canSendBroadcasts: i.canSendBroadcasts } },
      {
        onSuccess: (r) => (r.inviteUrl ? setEnlaces([{ correo: i.email, enlace: r.inviteUrl }]) : toast.success(`Le enviamos la invitación a ${i.email}`)),
        onError: (e) => toast.error(e.message),
      },
    );

  return (
    <div className="space-y-4">
      <Heroe
        imagen="/redzy/saluda.webp"
        accion={
          gestiona ? (
            <Button variant="primary" className={BOTON_DEL_HEROE} onClick={() => setInvitando(true)}>
              <Plus /> Invitar persona
            </Button>
          ) : null
        }
      >
        <h2 className="text-xl font-bold">Invitar al equipo</h2>
        <p className="text-[13px] text-white/80">Cada persona crea su contraseña con un enlace y entra con el rol que elijas.</p>
        {limite ? (
          <>
            <div aria-hidden className="mt-2 h-2 max-w-sm overflow-hidden rounded-full bg-white/20">
              <div className="h-full bg-white" style={{ width: `${limite.percent}%` }} />
            </div>
            <p className="mt-1 text-[13px] text-white/80">
              {limite.used} de {limite.max} cupos de tu plan usados
            </p>
          </>
        ) : null}
      </Heroe>

      {enlaces.length ? <EnlacesDeInvitacion enlaces={enlaces} /> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Dato destacado titulo="Personas activas" valor={activos.length} detalle={`${invitaciones.length} ${invitaciones.length === 1 ? "invitación" : "invitaciones"} por aceptar`} />
        <Dato titulo="Conectadas ahora" valor={conectados} detalle={`de ${activos.length}`} />
        {push?.enabled ? <Dato titulo="Sin avisos en el celular" valor={sinAvisos} detalle="no se enteran si llega un chat" /> : <Dato titulo="Sin acceso" valor={sinAcceso.length} detalle="personas desactivadas" />}
        <Dato titulo="Atención baja" valor={atencionBaja} detalle="menos de 60 puntos" />
      </div>

      <Card className="overflow-hidden">
        <h2 className="sr-only">Miembros</h2>
        <div className="flex flex-wrap items-center gap-2 p-5">
          <div role="group" aria-label="Qué personas ver" className="flex flex-wrap gap-1.5">
            {(
              [
                ["personas", "Personas", activos.length],
                ["invitaciones", "Invitaciones", invitaciones.length],
                ["sinAcceso", "Sin acceso", sinAcceso.length],
              ] as const
            ).map(([valor, nombre, cuantos]) => (
              <button
                key={valor}
                type="button"
                aria-pressed={vista === valor}
                onClick={() => setVista(valor)}
                className={cn("min-h-11 rounded-full border px-4 text-[13px] font-semibold sm:min-h-9", vista === valor ? "border-transparent bg-foreground text-background" : "border-border bg-surface")}
              >
                {nombre} {cuantos}
              </button>
            ))}
          </div>
          <div className="relative min-w-0 flex-1 basis-56">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <Input type="search" aria-label="Buscar persona" placeholder="Buscar por nombre o correo" value={texto} onChange={(e) => setTexto(e.target.value)} className="pl-9 max-md:min-h-11 max-md:text-base" />
          </div>
          <Select aria-label="Filtrar por rol" value={filtroRol} onChange={(e) => setFiltroRol(e.target.value as AccountRole | "")} className="w-full max-md:min-h-11 sm:w-48">
            <option value="">Todos los roles</option>
            {(["OWNER", "ADMIN", "MANAGER", "ADVISOR", "VIEWER"] as AccountRole[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </Select>
        </div>
        {isPending ? (
          <div role="status" aria-label="Cargando el equipo" className="space-y-2 p-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        ) : isError ? (
          <div className="p-5">
            <Aviso action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Reintentar</Button>}>No se pudo cargar el equipo.</Aviso>
          </div>
        ) : !verMiembros.length && !verInvitaciones.length ? (
          <p className="border-t border-border p-5 text-sm text-muted">{buscado || filtroRol ? "Nadie coincide con lo que buscas." : vista === "invitaciones" ? "No hay invitaciones pendientes." : "Nadie sin acceso."}</p>
        ) : (
          <>
            <div aria-hidden className={cn("hidden px-5 pb-2 text-[11px] font-bold tracking-wide text-muted uppercase", COLUMNAS)}>
              <span>Persona</span>
              <span>Rol</span>
              <span>Permisos extra</span>
              <span>Cómo va</span>
              <span>Acceso</span>
            </div>
            <ul>
              {verMiembros.map((m) => (
                <FilaPersona key={m.id} m={m} gestiona={gestiona} soyYo={m.userId === yo} dispositivos={push?.enabled ? (dispositivos.get(m.userId) ?? 0) : null} />
              ))}
              {verInvitaciones.map((i) => (
                <FilaInvitacion key={i.id} i={i} gestiona={gestiona} ocupado={invite.isPending} reenviando={invite.isPending && invite.variables?.email === i.email} onReenviar={() => reenviar(i)} onCancelar={() => setPorCancelar(i)} />
              ))}
            </ul>
          </>
        )}
      </Card>

      <Card className="overflow-hidden">
        <Cabecera icono={<ShieldCheck />} titulo="Qué puede hacer cada rol" detalle="Para elegir bien antes de invitar." />
        <div className="overflow-x-auto p-5">
          <table className="w-full min-w-[34rem] text-sm">
            <thead>
              <tr className="text-[11px] tracking-wide text-muted uppercase">
                <th scope="col" className="pb-2 text-left font-bold">
                  <span className="sr-only">Acción</span>
                </th>
                {ROLES_PARA_INVITAR.map((r) => (
                  <th key={r.rol} scope="col" className="px-2 pb-2 font-bold">
                    {ROLE_LABEL[r.rol]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARACION.map((f) => (
                <tr key={f.que} className="border-t border-border">
                  <th scope="row" className="py-2.5 pr-3 text-left font-medium">
                    {f.que}
                  </th>
                  {f.roles.map((v, n) => (
                    <td key={n} className="px-2 py-2.5 text-center">
                      {v === true ? (
                        <Check aria-label="Sí" className="mx-auto size-4 text-success" />
                      ) : v === false ? (
                        <span className="text-muted">
                          —<span className="sr-only">No</span>
                        </span>
                      ) : (
                        v
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="pt-3 text-[12px] text-muted">El propietario es uno solo y puede todo.</p>
        </div>
      </Card>

      {invitando ? <InvitarPersonas cupos={limite ? Math.max(0, limite.max - limite.used) : null} onClose={() => setInvitando(false)} /> : null}
      <Dialog
        open={!!porCancelar}
        onOpenChange={(v) => (v ? undefined : setPorCancelar(null))}
        title="Cancelar invitación"
        description={porCancelar ? <span className="break-all">{porCancelar.email}</span> : null}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPorCancelar(null)}>
              Volver
            </Button>
            <Button variant="danger" loading={cancelar.isPending} onClick={() => porCancelar && cancelar.mutate(porCancelar.id, { onSuccess: () => (setPorCancelar(null), setEnlaces([])) })}>
              Cancelar invitación
            </Button>
          </>
        }
      >
        <p className="text-sm">Su enlace dejará de servir. Puedes volver a invitar cuando quieras.</p>
      </Dialog>
    </div>
  );
}
