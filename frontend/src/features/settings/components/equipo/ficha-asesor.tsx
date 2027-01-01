"use client";

import { SelectorDeCanales } from "./selector-de-canales";
import { useState } from "react";
import { ArrowLeft, Bell, History, LogIn, Mail, Pencil, Power, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Aviso, Avatar, Badge, Card, Field, Input, Select, Skeleton, Switch } from "@/components/ui/primitives";
import type { AccionAuditada } from "@/features/audit/api/audit.service";
import { usePaginaDeAuditoria } from "@/features/audit/hooks/use-audit";
import { useSession } from "@/features/auth/store/session.store";
import { COMO_UN_ASESOR, nombreDeRol, puede } from "@/features/auth/permisos";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { ROLE_LABEL, type AccountRole } from "@/features/auth/types";
import { PRESENCE_COLOR, PRESENCE_LABEL, useEquipos, useFicha, useTeamMutations, type FichaDeMiembro } from "@/features/team";
import { cn } from "@/lib/utils";
import { conPermisosExtra, ROLES_PARA_INVITAR } from "../../lib/roles";
import { ATAJOS, diasConectados, rangoDe, type Atajo, type Rango } from "./periodo";

const CANAL: Record<string, string> = { WHATSAPP: "WhatsApp", INSTAGRAM: "Instagram", MESSENGER: "Messenger", TELEGRAM: "Telegram", WEBCHAT: "Chat web", TIKTOK: "TikTok" };
const hora = (d: Date) => d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
const nombreDelDia = (d: Date) => (d.toDateString() === new Date().toDateString() ? "Hoy" : d.toLocaleDateString("es-CO", { weekday: "short", day: "numeric" }).replace(".", ""));
const cuando = (iso: string) => new Date(iso).toLocaleString("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** En qué equipos está; se cambia en la pestaña «Equipos». */
function SusEquipos({ userId }: { userId: string }) {
  const { data = [] } = useEquipos();
  const suyos = data.filter((e) => e.userIds.includes(userId));
  if (!data.length) return null;
  return (
    <Card className="p-5">
      <h3 className="mb-2 text-sm font-bold">Equipos</h3>
      {suyos.length ? (
        <ul aria-label="Sus equipos" className="flex flex-wrap gap-2">
          {suyos.map((e) => (
            <li key={e.id} className="flex items-center gap-2 rounded-full border border-border px-3 py-1 text-[13px] font-bold">
              <span aria-hidden className="size-2.5 rounded-full" style={{ background: e.color }} />
              {e.name}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-muted">No está en ningún equipo.</p>
      )}
    </Card>
  );
}

/** Acota las cifras a todo un tipo de canal o a un canal (número) concreto. */
function FiltroCanal({ canales, valor, onCambio }: { canales: FichaDeMiembro["canales"]; valor: string; onCambio: (v: string) => void }) {
  if (!canales.length) return null;
  const tipos = [...new Set(canales.map((c) => c.type))];
  return (
    <Select aria-label="Canal" value={valor} onChange={(e) => onCambio(e.target.value)} className="w-full max-md:min-h-11 sm:w-64">
      <option value="">Todos los canales</option>
      {tipos.map((t) => (
        <optgroup key={t} label={CANAL[t] ?? "Otro"}>
          <option value={`t:${t}`}>Todo {CANAL[t] ?? "Otro"}</option>
          {canales
            .filter((c) => c.type === t)
            .map((c) => (
              <option key={c.id} value={`c:${c.id}`}>
                {c.number ? `${c.name} · ${c.number}` : c.name}
              </option>
            ))}
        </optgroup>
      ))}
    </Select>
  );
}

function Dato({ icono, titulo, valor, children }: { icono: React.ReactNode; titulo: string; valor: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-border py-3 [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-muted">
      {icono}
      <div className="min-w-0 flex-1">
        <p className="text-[11.5px] text-muted">{titulo}</p>
        <p className="text-[13.5px] font-bold break-words">{valor}</p>
      </div>
      {children}
    </div>
  );
}

const conQueEntra = ({ password, google, facebook }: FichaDeMiembro["access"]) =>
  [password ? "Correo" : null, google ? `Google (${google})` : null, facebook ? `Facebook (${facebook})` : null].filter(Boolean).join(" · ") || "Todavía no ha entrado";

const POR_PAGINA = 20;

/** Lo que la frase no dice ya. */
function Detalle({ accion }: { accion: AccionAuditada }) {
  const texto = accion.text.toLowerCase();
  const nuevos = accion.detail.filter((d) => !texto.includes(d.valor.toLowerCase()));
  if (!nuevos.length) return null;
  return <p className="text-[12px] text-muted">{nuevos.map((d) => `${d.etiqueta}: ${d.valor}`).join(" · ")}</p>;
}

function Actividad({ userId, rango }: { userId: string; rango: Rango }) {
  const [pagina, setPagina] = useState(1);
  const { data, isPending, isError, isPlaceholderData, refetch } = usePaginaDeAuditoria({ actorId: userId, from: rango.from, to: rango.to }, pagina, POR_PAGINA);
  const total = data?.total ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  return (
    <Card className="p-5">
      <h3 className="mb-2 text-sm font-bold">Lo que ha hecho</h3>
      {isPending ? (
        <Skeleton className="h-16 w-full rounded-xl" />
      ) : isError ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[13px] text-muted">No se pudo cargar el historial.</p>
          <Button size="sm" variant="secondary" className="min-h-11" onClick={() => refetch()}>
            Reintentar
          </Button>
          {pagina > 1 ? (
            <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setPagina(1)}>
              Volver a la primera página
            </Button>
          ) : null}
        </div>
      ) : !total ? (
        <p className="text-[13px] text-muted">Nada en estas fechas.</p>
      ) : (
        <ul aria-busy={isPlaceholderData} aria-label="Historial" tabIndex={0} className="max-h-96 overflow-y-auto overscroll-contain pr-1">
          {data.items.map((i) => (
            <li key={i.id} className="flex items-center gap-3 border-t border-border py-3">
              <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                <History className="size-4" />
              </span>
              <div className="min-w-0 flex-1 break-words">
                <p className="text-sm font-semibold first-letter:uppercase">{i.text}</p>
                <Detalle accion={i} />
              </div>
              <span className="shrink-0 text-[12px] text-muted">{cuando(i.at)}</span>
            </li>
          ))}
        </ul>
      )}
      {paginas > 1 ? (
        <nav aria-label="Páginas del historial" className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <Button size="sm" variant="secondary" className="min-h-11" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>
            Anterior
          </Button>
          <p className="text-[13px] text-muted">
            Página {pagina} de {paginas} · {total} acciones
          </p>
          <Button size="sm" variant="secondary" className="min-h-11" disabled={pagina >= paginas || isPlaceholderData} onClick={() => setPagina((p) => p + 1)}>
            Siguiente
          </Button>
        </nav>
      ) : null}
    </Card>
  );
}

function Cifras({ f, rango }: { f: FichaDeMiembro; rango: Rango }) {
  const dias = diasConectados(f.connections, rango);
  const mayor = Math.max(1, ...f.channels.map((c) => c.count));
  const kpis: [React.ReactNode, string, string, boolean?][] = [
    [f.figures.open, "chats sin cerrar", "A su cargo ahora y sin marcar como resueltos"],
    [f.figures.waiting, "esperan respuesta", "Ahora: el cliente escribió y nadie le ha contestado", f.figures.waiting > 0],
    [f.figures.answered, "chats respondidos", "En los que escribió en las fechas elegidas"],
    [f.figures.responseMinutes === null ? "—" : `${f.figures.responseMinutes} min`, "primera respuesta", "Cuánto tarda, en promedio, el primer mensaje de vuelta"],
  ];
  return (
    <>
      <Card className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
        {kpis.map(([valor, nombre, ayuda, alerta]) => (
          <div key={nombre} data-testid={`cifra-${nombre}`} className="min-w-0 sm:border-l sm:border-border sm:pl-4 sm:first:border-0 sm:first:pl-0">
            <p className={cn("text-3xl font-extrabold", alerta && "text-brand")}>{valor}</p>
            <p className="text-[13px] font-bold">{nombre}</p>
            <p className="text-[11.5px] leading-snug text-muted">{ayuda}</p>
          </div>
        ))}
      </Card>
      <Card className="p-5">
        <h3 className="text-sm font-bold">Chats sin cerrar por canal</h3>
        {f.channels.length ? (
          f.channels.map((c) => (
            <div key={c.type} className="mt-3 grid grid-cols-[6.5rem_1fr_2rem] items-center gap-3 text-sm">
              <span>{CANAL[c.type] ?? "Otro"}</span>
              <span aria-hidden className="h-2.5 overflow-hidden rounded-full bg-surface-2">
                <span className="block h-full rounded-full bg-brand" style={{ width: `${(c.count / mayor) * 100}%` }} />
              </span>
              <b className="text-right">{c.count}</b>
            </div>
          ))
        ) : (
          <p className="mt-2 text-[13px] text-muted">No tiene chats sin cerrar.</p>
        )}
      </Card>
      <Card className="p-5">
        <h3 className="text-sm font-bold">Conexiones</h3>
        {dias.length ? (
          dias.map((d) => (
            <div key={d.clave} className="mt-3 grid grid-cols-[3.5rem_1fr] items-center gap-3 text-[13px] sm:grid-cols-[3.5rem_1fr_11rem]">
              <b className="first-letter:uppercase">{nombreDelDia(d.fecha)}</b>
              <span aria-hidden className="relative h-2.5 rounded-full bg-surface-2">
                {d.tramos.map((t, n) => (
                  <span key={n} className="absolute inset-y-0 rounded-full bg-success" style={{ left: `${t.desde}%`, width: `${t.ancho}%` }} />
                ))}
              </span>
              <span className="max-sm:col-start-2 max-sm:text-muted">
                {hora(d.primera)} – {d.sigue ? "conectado" : hora(d.ultima)}
              </span>
            </div>
          ))
        ) : (
          <p className="mt-2 text-[13px] text-muted">Sin conexiones en estas fechas.</p>
        )}
      </Card>
    </>
  );
}

export function FichaAsesor({ id, onVolver }: { id: string; onVolver: () => void }) {
  // Quien solo puede «ver asesores» mira la ficha sin tocar nada.
  const rol = useActiveAccount()?.role;
  const gestiona = rol === "OWNER" || rol === "ADMIN";
  const veAuditoria = puede(useActiveAccount(), "auditoria", gestiona);
  const yo = useSession((s) => s.user?.id);
  const setNombreDeSesion = useSession((s) => s.setNombre);
  const { update, renombrar, eliminar } = useTeamMutations();
  const [atajo, setAtajo] = useState<Atajo | null>("7 días");
  const [rango, setRango] = useState<Rango>(() => rangoDe("7 días"));
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [nombre, setNombre] = useState<string | null>(null);
  const [desactivando, setDesactivando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [canal, setCanal] = useState("");
  const filtro = canal.startsWith("t:") ? { channelType: canal.slice(2) } : canal ? { channelId: canal.slice(2) } : {};
  const { data: f, isError, refetch } = useFicha(id, rango.from, rango.to, filtro);

  const volver = (
    <button type="button" onClick={onVolver} className="flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-bold text-muted hover:text-foreground">
      <ArrowLeft className="size-4" /> Todos los miembros
    </button>
  );
  if (!f)
    return (
      <div className="space-y-4">
        {volver}
        {isError ? (
          <Aviso action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Reintentar</Button>}>No se pudo cargar la ficha.</Aviso>
        ) : (
          <Skeleton className="h-64 w-full rounded-3xl" />
        )}
      </div>
    );

  const m = f.member;
  const soyYo = m.userId === yo;
  const editable = gestiona && m.role !== "OWNER";
  const puedeRenombrar = soyYo || (editable && f.nameEditable);

  const elegir = (d: string, h: string) => {
    setDesde(d);
    setHasta(h);
    if (d && h && new Date(d) <= new Date(h)) setRango({ from: new Date(d).toISOString(), to: new Date(h).toISOString() });
  };
  const boton = (activo: boolean) => cn("min-h-11 shrink-0 cursor-pointer rounded-xl px-3.5 text-[13px] font-bold whitespace-nowrap sm:min-h-9", activo ? "bg-surface text-foreground shadow-card" : "text-muted");

  return (
    <div className="space-y-4">
      {volver}
      <Card className="overflow-hidden">
        <div aria-hidden className="h-20 bg-[linear-gradient(110deg,#261a1d,#8d1217)]" />
        <div className="-mt-10 flex flex-wrap items-end gap-4 px-5 pb-5">
          <span className="relative shrink-0">
            <Avatar name={m.name} src={m.avatarUrl} size={96} className="border-4 border-surface" />
            <span aria-hidden className="absolute right-1 bottom-1 size-5 rounded-full border-4 border-surface" style={{ background: PRESENCE_COLOR[m.presence] }} />
          </span>
          <div className="min-w-0 flex-1 basis-52 sm:pt-12">
            <h2 className="text-2xl font-bold break-words">{m.name}</h2>
            <p className="text-[13px] text-muted">
              {nombreDeRol(m)} · {m.isActive ? PRESENCE_LABEL[m.presence] : "Desactivada"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {puedeRenombrar ? (
              <Button variant="secondary" className="min-h-11" onClick={() => setNombre(m.name)}>
                <Pencil /> Editar nombre
              </Button>
            ) : null}
            {editable && !soyYo ? (
              m.isActive ? (
                <Button variant="secondary" className="min-h-11 text-danger" onClick={() => setDesactivando(true)}>
                  <Power /> Desactivar
                </Button>
              ) : (
                <Button variant="primary" className="min-h-11" loading={update.isPending} onClick={() => update.mutate({ id: m.id, isActive: true })}>
                  <Power /> Activar
                </Button>
              )
            ) : null}
            {editable && !soyYo ? (
              <Button variant="secondary" className="min-h-11 text-danger" onClick={() => setEliminando(true)}>
                <Trash2 /> Eliminar del equipo
              </Button>
            ) : null}
          </div>
        </div>
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Card className="p-5">
            <h3 className="mb-2 text-sm font-bold">Cuenta</h3>
            <Dato icono={<Mail />} titulo="Correo" valor={m.email} />
            <Dato icono={<LogIn />} titulo="Entra con" valor={conQueEntra(f.access)} />
            <Dato icono={<Bell />} titulo="Avisos en el celular" valor={f.devices ? `Activados en ${f.devices} ${f.devices === 1 ? "dispositivo" : "dispositivos"}` : "Apagados"}>
              {f.devices ? null : <Badge tone="warning">Revisar</Badge>}
            </Dato>
          </Card>
          <SusEquipos userId={m.userId} />
          <Card className="p-5">
            <h3 className="mb-2 text-sm font-bold">Acceso</h3>
            {editable ? (
              <Field label="Rol">
                <Select aria-label={`Rol de ${m.name}`} value={m.permisos ? "CUSTOM" : m.role} onChange={(e) => update.mutate(e.target.value === "CUSTOM" ? { id: m.id, permisos: COMO_UN_ASESOR } : { id: m.id, role: e.target.value as AccountRole })} className="w-full max-md:min-h-11">
                  {ROLES_PARA_INVITAR.map((r) => (
                    <option key={r.rol} value={r.rol}>
                      {ROLE_LABEL[r.rol]}
                    </option>
                  ))}
                  <option value="CUSTOM">Personalizado</option>
                </Select>
              </Field>
            ) : (
              <p className="text-[13px] text-muted">{m.role === "OWNER" ? "El propietario puede todo y su acceso no se cambia." : "El acceso lo cambia el propietario o un administrador."}</p>
            )}
            {editable && m.role !== "ADMIN" ? (
              <div className="mt-4">
                <SelectorDeCanales value={m.channelIds ?? []} disabled={update.isPending} onChange={(channelIds) => update.mutate({ id: m.id, channelIds })} />
              </div>
            ) : null}
            {m.permisos ? <p className="mt-3 text-[13px] text-muted">Sus interruptores se cambian en la pestaña Permisos.</p> : null}
            {editable && !m.permisos && conPermisosExtra(m.role) ? (
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between gap-3 text-sm">
                  Plantillas <Switch checked={m.canManageTemplates} onCheckedChange={(v) => update.mutate({ id: m.id, canManageTemplates: v })} label="Puede gestionar plantillas" />
                </div>
                <div className="flex items-center justify-between gap-3 text-sm">
                  Difusiones <Switch checked={m.canSendBroadcasts} onCheckedChange={(v) => update.mutate({ id: m.id, canSendBroadcasts: v })} label="Puede enviar difusiones" />
                </div>
              </div>
            ) : null}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Fechas" className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-2xl bg-surface-2 p-1">
            {ATAJOS.map((a) => (
              <button key={a} type="button" aria-pressed={atajo === a} className={boton(atajo === a)} onClick={() => (setAtajo(a), setRango(rangoDe(a)))}>
                {a}
              </button>
            ))}
            <button type="button" aria-pressed={atajo === null} className={boton(atajo === null)} onClick={() => setAtajo(null)}>
              Elegir…
            </button>
          </div>
          <FiltroCanal canales={f.canales} valor={canal} onCambio={setCanal} />
          </div>
          {atajo === null ? (
            <div className="flex flex-wrap gap-2">
              <Input type="datetime-local" aria-label="Desde" value={desde} onChange={(e) => elegir(e.target.value, hasta)} className="w-full max-md:min-h-11 sm:w-56" />
              <Input type="datetime-local" aria-label="Hasta" value={hasta} onChange={(e) => elegir(desde, e.target.value)} className="w-full max-md:min-h-11 sm:w-56" />
              {desde && hasta && new Date(desde) > new Date(hasta) ? (
                <p role="alert" className="w-full text-[13px] text-danger">
                  La fecha inicial debe ser anterior a la final.
                </p>
              ) : null}
            </div>
          ) : null}
          <Cifras f={f} rango={rango} />
          {veAuditoria ? <Actividad key={`${rango.from}|${rango.to}`} userId={m.userId} rango={rango} /> : null}
        </div>
      </div>

      <Dialog
        open={nombre !== null}
        onOpenChange={(v) => (v ? undefined : setNombre(null))}
        title="Editar nombre"
        footer={
          <>
            <Button variant="ghost" onClick={() => setNombre(null)}>
              Cancelar
            </Button>
            <Button variant="primary" loading={renombrar.isPending} disabled={(nombre ?? "").trim().length < 2} onClick={() => renombrar.mutate({ id: m.id, name: (nombre ?? "").trim() }, { onSuccess: (r) => (soyYo && setNombreDeSesion(r.name), setNombre(null)) })}>
              Guardar
            </Button>
          </>
        }
      >
        <Field label="Nombre">
          <Input aria-label="Nombre" maxLength={80} value={nombre ?? ""} onChange={(e) => setNombre(e.target.value)} className="max-md:min-h-11 max-md:text-base" />
        </Field>
      </Dialog>
      <Dialog
        open={desactivando}
        onOpenChange={setDesactivando}
        title={`Desactivar a ${m.name}`}
        description="No podrá entrar ni recibir chats. Puedes volver a activar su acceso."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDesactivando(false)}>
              Volver
            </Button>
            <Button variant="danger" loading={update.isPending} onClick={() => update.mutate({ id: m.id, isActive: false }, { onSuccess: () => setDesactivando(false) })}>
              Desactivar
            </Button>
          </>
        }
      >
        <p className="text-sm">Sus chats sin resolver pasan a quien esté conectado. Si no hay nadie, quedan «Sin asignar».</p>
      </Dialog>
      <Dialog
        open={eliminando}
        onOpenChange={setEliminando}
        title={`Eliminar a ${m.name} del equipo`}
        description="Deja de entrar a esta cuenta y libera un cupo. Para que vuelva habrá que invitarla de nuevo."
        footer={
          <>
            <Button variant="ghost" onClick={() => setEliminando(false)}>
              Volver
            </Button>
            <Button variant="danger" loading={eliminar.isPending} onClick={() => eliminar.mutate(m.id, { onSuccess: () => (setEliminando(false), onVolver()) })}>
              Eliminar
            </Button>
          </>
        }
      >
        <p className="text-sm">Sus chats sin resolver pasan a quien esté conectado. Lo que hizo queda en el historial.</p>
      </Dialog>
    </div>
  );
}
