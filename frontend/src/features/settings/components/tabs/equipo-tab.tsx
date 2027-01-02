"use client";

import { useState } from "react";
import { Mail, Plus, Repeat, Search, ShieldCheck, Users, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Aviso, Avatar, Badge, Input, Skeleton } from "@/components/ui/primitives";
import { nombreDeRol, puede } from "@/features/auth/permisos";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import { BOTON_DEL_HEROE, EnEncabezado } from "@/features/shell/components/encabezado";
import { useUsoDelPlan } from "@/features/shell/hooks/use-cobro";
import { PRESENCE_COLOR, PRESENCE_LABEL, useCarga, useMembers, useTeamMutations, type Carga, type Invitacion, type Member } from "@/features/team";
import { cn } from "@/lib/utils";
import { Equipos } from "../equipo/equipos";
import { FichaAsesor } from "../equipo/ficha-asesor";
import { Reparto } from "../equipo/reparto";
import { RolesPermisos } from "../equipo/roles-permisos";
import { EnlacesDeInvitacion, InvitarPersonas } from "../invitar-personas";

type Vista = "activas" | "invitadas" | "desactivadas";
type Seccion = "personas" | "equipos" | "reparto" | "permisos";

const sinTildes = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const diasPara = (fecha: string) => Math.max(0, Math.ceil((new Date(fecha).getTime() - Date.now()) / 86_400_000));

function TarjetaPersona({ m, soyYo, carga, abrir }: { m: Member; soyYo: boolean; carga: Carga | null; abrir: (() => void) | null }) {
  const clase = cn("flex w-full flex-wrap items-center gap-3 rounded-3xl border border-border bg-surface p-4 text-left shadow-card", abrir && "cursor-pointer hover:border-brand/40", !m.isActive && "opacity-70");
  const dentro = (
    <>
      <span className="relative shrink-0">
        <Avatar name={m.name} src={m.avatarUrl} size={44} />
        <span aria-hidden className="absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-2 border-surface" style={{ background: PRESENCE_COLOR[m.presence] }} />
      </span>
      <span className="min-w-0 flex-1 basis-40">
        <span className="flex flex-wrap items-center gap-1.5 text-[15px] font-bold break-words">
          {m.name}
          {soyYo ? <Badge tone="neutral">Tú</Badge> : null}
        </span>
        <span className="block text-[13px] text-muted">
          {nombreDeRol(m)} · {PRESENCE_LABEL[m.presence]}
        </span>
      </span>
      {carga ? (
        <>
          <span className="text-center">
            <b className="block text-xl">{carga.open}</b>
            <small className="text-[11px] text-muted">chats</small>
          </span>
          <span className="text-center">
            <b className={cn("block text-xl", carga.waiting > 0 && "text-brand")}>{carga.waiting}</b>
            <small className="text-[11px] text-muted">sin responder</small>
          </span>
        </>
      ) : null}
    </>
  );
  return (
    <li>
      {abrir ? (
        <button type="button" className={clase} onClick={abrir} aria-label={`Ver la ficha de ${m.name}`}>
          {dentro}
        </button>
      ) : (
        <div className={clase}>{dentro}</div>
      )}
    </li>
  );
}

function FilaInvitacion({ i, gestiona, onReenviar, onCancelar, reenviando, ocupado }: { i: Invitacion; gestiona: boolean; onReenviar: () => void; onCancelar: () => void; reenviando: boolean; ocupado: boolean }) {
  const extras = [i.canManageTemplates ? "Plantillas" : null, i.canSendBroadcasts ? "Difusiones" : null].filter(Boolean).join(" y ");
  const dias = diasPara(i.expiresAt);
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-3xl border border-border bg-surface p-4 shadow-card">
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-muted">
        <Mail className="size-5" />
      </span>
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm font-bold break-all">{i.email}</p>
        <p className="text-[13px] text-muted">
          {nombreDeRol(i)} · {dias <= 1 ? "vence hoy o mañana" : `vence en ${dias} días`}
          {extras ? ` · ${extras}` : ""}
        </p>
      </div>
      {gestiona && i.role !== "OWNER" ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" className="min-h-11 sm:min-h-0" loading={reenviando} disabled={ocupado} aria-label={`Reenviar la invitación a ${i.email}`} onClick={onReenviar}>
            Reenviar
          </Button>
          <Button size="sm" variant="ghost" className="min-h-11 sm:min-h-0" aria-label={`Cancelar la invitación a ${i.email}`} onClick={onCancelar}>
            Cancelar
          </Button>
        </div>
      ) : null}
    </li>
  );
}

export function TeamTab() {
  const { data, isPending, isError, refetch } = useMembers();
  const { invite, cancelar } = useTeamMutations();
  const { data: uso } = useUsoDelPlan();
  const cuenta = useActiveAccount();
  const rol = cuenta?.role;
  const yo = useSession((s) => s.user?.id);
  const gestiona = rol === "OWNER" || rol === "ADMIN";
  // El gerente también invita, solo asesores.
  const invita = puede(cuenta, "invitar", gestiona || rol === "MANAGER");
  const veFichas = puede(cuenta, "verAsesores", gestiona);
  const [invitando, setInvitando] = useState(false);
  const [seccion, setSeccion] = useState<Seccion>("personas");
  const [vista, setVista] = useState<Vista>("activas");
  const [abierta, setAbierta] = useState<string | null>(null);
  // Qué equipo se mira en «Equipos» y en «Reparto» (`null` = todo el negocio).
  const [equipoDelReparto, setEquipoDelReparto] = useState<string | null>(null);
  const veEquipos = gestiona || rol === "MANAGER";
  const [texto, setTexto] = useState("");
  const [porCancelar, setPorCancelar] = useState<Invitacion | null>(null);
  const [enlaces, setEnlaces] = useState<{ correo: string; enlace: string }[]>([]);
  const { data: carga } = useCarga(veFichas);

  const miembros = data?.members ?? [];
  const invitaciones = data?.invitations ?? [];
  const activos = miembros.filter((m) => m.isActive);
  const desactivados = miembros.filter((m) => !m.isActive);
  const cargas = new Map((carga ?? []).map((c) => [c.userId, c]));
  const limite = uso?.limits.find((l) => l.key === "users");

  const buscado = sinTildes(texto.trim());
  const coincide = (nombre: string, correo: string) => !buscado || sinTildes(`${nombre} ${correo}`).includes(buscado);
  const verMiembros = (vista === "activas" ? activos : vista === "desactivadas" ? desactivados : []).filter((m) => coincide(m.name, m.email));
  const verInvitaciones = (vista === "invitadas" ? invitaciones : []).filter((i) => coincide("", i.email));

  const reenviar = (i: Invitacion) =>
    invite.mutate(
      { email: i.email, role: i.role, permisos: { ...(!gestiona ? {} : i.permisos ? { permisos: i.permisos } : { canManageTemplates: i.canManageTemplates, canSendBroadcasts: i.canSendBroadcasts }), ...(i.channelIds?.length ? { channelIds: i.channelIds } : {}) } },
      {
        onSuccess: (r) => {
          if (r.sentTo) toast.success(`Le enviamos la invitación a ${i.email}`);
          if (r.inviteUrl) setEnlaces([{ correo: i.email, enlace: r.inviteUrl }]);
        },
        onError: (e) => toast.error(e.message),
      },
    );

  return (
    <div className="space-y-4">
      {/* En el celular, la ficha abierta empieza en la persona: el recuadro se queda en la lista. */}
        <EnEncabezado
          className={cn(seccion === "personas" && abierta && veFichas && "max-sm:hidden")}
          imagen="/redzy/saluda.webp"
          accion={
            invita ? (
              <Button variant="primary" className={BOTON_DEL_HEROE} onClick={() => setInvitando(true)}>
                <Plus /> Invitar miembro
              </Button>
            ) : null
          }
        >
          <h2 className="text-xl font-bold">Invitar al equipo</h2>
          <p className="text-[13px] text-white/80">Cada usuario confirma su correo con un enlace y entra con el rol que elijas.</p>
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
        </EnEncabezado>

      {enlaces.length ? <EnlacesDeInvitacion enlaces={enlaces} /> : null}

      <div role="group" aria-label="Partes del equipo" className="flex w-full max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-surface p-1 sm:w-fit">
        {(
          [
            ["personas", "Miembros", Users],
            ["equipos", "Equipos", UsersRound],
            ["reparto", "Reparto", Repeat],
            ["permisos", "Permisos", ShieldCheck],
          ] as const
        ).filter(([valor]) => (valor === "reparto" ? gestiona : valor === "equipos" ? veEquipos : true)).map(([valor, nombre, Icono]) => (
          <button
            key={valor}
            type="button"
            aria-pressed={seccion === valor}
            onClick={() => (setSeccion(valor), setAbierta(null), setEquipoDelReparto(null))}
            className={cn("flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-2 text-[13px] font-bold sm:min-h-10 sm:flex-none sm:px-5", seccion === valor ? "bg-foreground text-background" : "text-muted hover:text-foreground")}
          >
            <Icono aria-hidden className="hidden size-4 sm:block" />
            {nombre}
          </button>
        ))}
      </div>

      {seccion === "equipos" && veEquipos ? (
        <Equipos
          personas={activos}
          gestiona={gestiona}
          elegido={equipoDelReparto}
          onElegir={setEquipoDelReparto}
          onReparto={(id) => (setEquipoDelReparto(id), setSeccion("reparto"))}
        />
      ) : seccion === "reparto" && gestiona ? (
        <Reparto equipo={activos} ambito={equipoDelReparto} onAmbito={setEquipoDelReparto} />
      ) : seccion === "permisos" ? (
        <RolesPermisos cuantos={(r) => activos.filter((m) => (r === "CUSTOM" ? !!m.permisos : m.role === r && !m.permisos)).length} personas={gestiona ? activos : undefined} />
      ) : abierta && veFichas ? (
        <FichaAsesor key={abierta} id={abierta} onVolver={() => setAbierta(null)} />
      ) : (
        <>
          <h2 className="sr-only">Miembros</h2>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Qué miembros ver" className="flex max-w-full gap-0.5 overflow-x-auto rounded-2xl bg-surface-2 p-1">
              {(
                [
                  ["activas", "Activos", activos.length],
                  ["invitadas", "Invitados", invitaciones.length],
                  ["desactivadas", "Desactivados", desactivados.length],
                ] as const
              ).map(([valor, nombre, cuantos]) => (
                <button
                  key={valor}
                  type="button"
                  aria-pressed={vista === valor}
                  onClick={() => setVista(valor)}
                  className={cn("min-h-11 shrink-0 cursor-pointer rounded-xl px-3 text-[13px] font-bold sm:min-h-9", vista === valor ? "bg-surface text-foreground shadow-card" : "text-muted")}
                >
                  {nombre} {cuantos}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <Input type="search" aria-label="Buscar miembros" placeholder="Buscar miembros" value={texto} onChange={(e) => setTexto(e.target.value)} className="pl-9 max-md:min-h-11 max-md:text-base" />
            </div>
          </div>
          {isPending ? (
            <div role="status" aria-label="Cargando el equipo" className="grid gap-3 lg:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-20 w-full rounded-3xl" />
              ))}
            </div>
          ) : isError ? (
            <Aviso action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Reintentar</Button>}>No se pudo cargar el equipo.</Aviso>
          ) : !verMiembros.length && !verInvitaciones.length ? (
            <p className="text-sm text-muted">{buscado ? "Nadie coincide con lo que buscas." : vista === "invitadas" ? "No hay invitaciones pendientes." : "Nadie aquí."}</p>
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {verMiembros.map((m) => (
                <TarjetaPersona
                  key={m.id}
                  m={m}
                  soyYo={m.userId === yo}
                  carga={veFichas && carga ? (cargas.get(m.userId) ?? { userId: m.userId, open: 0, waiting: 0 }) : null}
                  abrir={veFichas ? () => setAbierta(m.id) : null}
                />
              ))}
              {verInvitaciones.map((i) => (
                <FilaInvitacion key={i.id} i={i} gestiona={gestiona || (invita && !!i.propia)} ocupado={invite.isPending} reenviando={invite.isPending && invite.variables?.email === i.email} onReenviar={() => reenviar(i)} onCancelar={() => setPorCancelar(i)} />
              ))}
            </ul>
          )}
        </>
      )}

      {invitando ? <InvitarPersonas cupos={limite ? Math.max(0, limite.max - limite.used) : null} misCanales={miembros.find((m) => m.userId === yo)?.channelIds} onClose={() => setInvitando(false)} /> : null}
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
