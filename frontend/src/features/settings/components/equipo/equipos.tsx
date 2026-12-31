"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, MessageCircle, Pencil, Plus, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Aviso, Avatar, Card, Field, Input, Skeleton } from "@/components/ui/primitives";
import { ROLE_LABEL } from "@/features/auth/types";
import { useCifrasDeEquipos, useEquipos, useMutacionesDeEquipos, useReglas, type Equipo, type Member, type ModoDeReparto } from "@/features/team";
import { cn } from "@/lib/utils";
import { useChannels } from "../../hooks/use-settings";

const COLORES = [
  ["#e52228", "Rojo"],
  ["#2563eb", "Azul"],
  ["#159447", "Verde"],
  ["#d97706", "Naranja"],
  ["#7c3aed", "Morado"],
] as const;

const COMO_REPARTE: Record<ModoDeReparto, string> = { turnos: "Por turnos", menos: "Al que menos tiene", primero: "El primero que responde", mano: "A mano" };

const marcable = (activo: boolean) => cn("flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-[13px] font-bold", activo ? "border-brand bg-brand/10" : "border-border text-muted");

function Formulario({ equipo, personas, onClose, onGuardado }: { equipo: Equipo | null; personas: Member[]; onClose: () => void; onGuardado: (id: string | null) => void }) {
  const { data: canales } = useChannels();
  const { guardar, borrar } = useMutacionesDeEquipos();
  const [nombre, setNombre] = useState(equipo?.name ?? "");
  const [descripcion, setDescripcion] = useState(equipo?.description ?? "");
  const [color, setColor] = useState(equipo?.color ?? COLORES[0][0]);
  const [gente, setGente] = useState(equipo?.userIds ?? []);
  const [lineas, setLineas] = useState(equipo?.channelIds ?? []);
  const [borrando, setBorrando] = useState(false);
  const alternar = (lista: string[], id: string) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]);
  const posibles = personas.filter((m) => m.role !== "VIEWER");

  const enviar = () =>
    guardar.mutate(
      {
        id: equipo?.id ?? null,
        // Quien ya no está activo no se muestra ni se reenvía: sale del equipo al guardar.
        datos: { name: nombre.trim(), description: descripcion.trim() || null, color, userIds: gente.filter((id) => posibles.some((m) => m.userId === id)), channelIds: lineas },
      },
      { onSuccess: (r) => (onGuardado(r.id), onClose()) },
    );

  if (borrando && equipo) {
    return (
      <Dialog
        open
        onOpenChange={(v) => (v ? undefined : onClose())}
        title={`Borrar el equipo ${equipo.name}`}
        description="Sus chats, clientes y personas siguen ahí: solo dejan de estar agrupados."
        footer={
          <>
            <Button variant="ghost" onClick={() => setBorrando(false)}>
              Volver
            </Button>
            <Button variant="danger" loading={borrar.isPending} onClick={() => borrar.mutate(equipo.id, { onSuccess: () => (onGuardado(null), onClose()) })}>
              Borrar equipo
            </Button>
          </>
        }
      />
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(v) => (v ? undefined : onClose())}
      title={equipo ? "Editar equipo" : "Crear equipo"}
      footer={
        <>
          {equipo ? (
            <Button variant="ghost" className="mr-auto text-danger" onClick={() => setBorrando(true)}>
              Borrar
            </Button>
          ) : null}
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" loading={guardar.isPending} disabled={!nombre.trim()} onClick={enviar}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
        <Field label="Nombre">
          <Input aria-label="Nombre del equipo" maxLength={40} placeholder="Por ejemplo: Cobros" value={nombre} onChange={(e) => setNombre(e.target.value)} className="max-md:min-h-11 max-md:text-base" />
        </Field>
        <Field label="Para qué es (opcional)">
          <Input aria-label="Para qué es el equipo" maxLength={120} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} className="max-md:min-h-11 max-md:text-base" />
        </Field>
        <div>
          <p className="mb-1.5 text-xs font-bold text-muted">Personas</p>
          <div role="group" aria-label="Personas del equipo" className="flex flex-wrap gap-2">
            {posibles.map((m) => {
              const si = gente.includes(m.userId);
              return (
                <button key={m.id} type="button" aria-pressed={si} onClick={() => setGente((g) => alternar(g, m.userId))} className={marcable(si)}>
                  <Avatar name={m.name} src={m.avatarUrl} size={24} />
                  {m.name}
                  {si ? <Check aria-hidden className="size-3.5 text-brand" /> : null}
                </button>
              );
            })}
          </div>
        </div>
        {canales?.length ? (
          <div>
            <p className="text-xs font-bold text-muted">Canales que atiende (opcional)</p>
            <p className="mb-1.5 text-xs text-muted">Los chats nuevos de ese canal son de este equipo.</p>
            <div role="group" aria-label="Canales que atiende" className="flex flex-wrap gap-2">
              {canales.map((c) => {
                const si = lineas.includes(c.id);
                return (
                  <button key={c.id} type="button" aria-pressed={si} onClick={() => setLineas((l) => alternar(l, c.id))} className={marcable(si)}>
                    {c.name}
                    {si ? <Check aria-hidden className="size-3.5 text-brand" /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
        <div>
          <p className="mb-1.5 text-xs font-bold text-muted">Color</p>
          <div role="group" aria-label="Color del equipo" className="flex gap-1">
            {COLORES.map(([valor, nombreDelColor]) => (
              <button key={valor} type="button" aria-label={nombreDelColor} aria-pressed={color === valor} onClick={() => setColor(valor)} className="grid size-11 cursor-pointer place-items-center rounded-full">
                <span className={cn("size-6 rounded-full", color === valor && "ring-2 ring-foreground ring-offset-2 ring-offset-surface")} style={{ background: valor }} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </Dialog>
  );
}

export function Equipos({ personas, gestiona, elegido, onElegir, onReparto }: { personas: Member[]; gestiona: boolean; elegido: string | null; onElegir: (id: string | null) => void; onReparto: (id: string) => void }) {
  const { data: equipos, isPending, isError, refetch } = useEquipos();
  const { data: cifras } = useCifrasDeEquipos(true);
  const { data: reglas } = useReglas(gestiona);
  const { data: canales } = useChannels();
  const [editando, setEditando] = useState<Equipo | "nuevo" | null>(null);

  if (isPending) return <Skeleton className="h-72 w-full rounded-3xl" />;
  if (isError) return <Aviso action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Reintentar</Button>}>No se pudieron cargar los equipos.</Aviso>;

  const equipo = equipos.find((e) => e.id === elegido) ?? equipos[0];
  const deEste = (teamId: string) => cifras?.find((c) => c.teamId === teamId);
  const suGente = equipo ? personas.filter((m) => equipo.userIds.includes(m.userId)) : [];
  const susCanales = equipo ? (canales ?? []).filter((c) => equipo.channelIds.includes(c.id)) : [];
  const modo = equipo?.routingRules?.modo ?? reglas?.modo;

  return (
    <>
      {!equipo ? (
        <Card className="p-8 text-center">
          <UsersRound aria-hidden className="mx-auto size-10 text-brand" />
          <h2 className="mt-3 text-base font-bold">Todavía no hay equipos</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">Agrupa a tu gente (Ventas, Soporte) para ver sus chats y clientes y repartir distinto en cada uno.</p>
          {gestiona ? (
            <Button variant="primary" className="mt-4 min-h-11" onClick={() => setEditando("nuevo")}>
              <Plus /> Crear equipo
            </Button>
          ) : null}
        </Card>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <div className="min-w-0 space-y-2">
            <ul aria-label="Equipos" className="space-y-2">
              {equipos.map((e) => (
                <li key={e.id}>
                  <button type="button" aria-pressed={e.id === equipo.id} onClick={() => onElegir(e.id)} className={cn("flex w-full cursor-pointer items-center gap-3 rounded-2xl border-2 bg-surface p-4 text-left", e.id === equipo.id ? "border-brand" : "border-border")}>
                    <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: e.color }} />
                    <span className="min-w-0">
                      <b className="block text-sm break-words">{e.name}</b>
                      <small className="block text-[12px] text-muted">
                        {e.userIds.length} {e.userIds.length === 1 ? "persona" : "personas"}
                        {deEste(e.id) ? ` · ${deEste(e.id)!.abiertos} ${deEste(e.id)!.abiertos === 1 ? "chat" : "chats"}` : ""}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {gestiona ? (
              <Button variant="secondary" className="min-h-11 w-full border-dashed" onClick={() => setEditando("nuevo")}>
                <Plus /> Crear equipo
              </Button>
            ) : null}
          </div>

          <Card className="min-w-0 p-5">
            <div className="flex flex-wrap items-center gap-3">
              <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl text-white" style={{ background: equipo.color }}>
                <UsersRound className="size-6" />
              </span>
              <span className="min-w-0 flex-1 basis-40">
                <h2 className="text-lg font-bold break-words">{equipo.name}</h2>
                {equipo.description ? <p className="text-[13px] text-muted">{equipo.description}</p> : null}
              </span>
              {gestiona ? (
                <Button variant="secondary" className="min-h-11" onClick={() => setEditando(equipo)}>
                  <Pencil /> Editar
                </Button>
              ) : null}
            </div>

            <dl className="mt-4 grid grid-cols-3 gap-2">
              {(
                [
                  ["clientes", deEste(equipo.id)?.clientes],
                  ["chats abiertos", deEste(equipo.id)?.abiertos],
                  ["sin responder", deEste(equipo.id)?.sinResponder],
                ] as const
              ).map(([nombre, valor]) => (
                <div key={nombre} className="rounded-2xl bg-surface-2 p-3 text-center">
                  <dt className="order-2 text-[11.5px] text-muted">{nombre}</dt>
                  <dd className={cn("text-2xl font-bold", nombre === "sin responder" && !!valor && "text-brand")}>{valor ?? "…"}</dd>
                </div>
              ))}
            </dl>

            <h3 className="mt-5 mb-1 text-sm font-bold">Personas</h3>
            {suGente.length ? (
              <ul aria-label={`Personas de ${equipo.name}`}>
                {suGente.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 border-t border-border py-2.5">
                    <Avatar name={m.name} src={m.avatarUrl} size={36} />
                    <span className="min-w-0">
                      <b className="block text-sm break-words">{m.name}</b>
                      <small className="block text-[12px] text-muted">{ROLE_LABEL[m.role]}</small>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border-t border-border py-3 text-[13px] text-muted">Sin personas: sus chats quedan sin asignar.</p>
            )}

            {susCanales.length ? (
              <p className="border-t border-border py-3 text-[13px]">
                <b>Atiende:</b> {susCanales.map((c) => c.name).join(", ")}
              </p>
            ) : null}
            {gestiona && modo ? (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3">
                <span>
                  <b className="block text-sm">Cómo reparte</b>
                  <small className="block text-[12px] text-muted">
                    {COMO_REPARTE[modo]}
                    {equipo.routingRules ? "" : " · como todo el negocio"}
                  </small>
                </span>
                <Button variant="ghost" className="min-h-11 font-bold text-brand" onClick={() => onReparto(equipo.id)}>
                  Cambiar
                </Button>
              </div>
            ) : null}

            <div className="mt-2 flex flex-wrap gap-2 border-t border-border pt-4">
              <Button asChild variant="secondary" className="min-h-11">
                <Link href={`/bandeja?equipo=${equipo.id}`}>
                  <MessageCircle /> Ver sus chats
                </Link>
              </Button>
              <Button asChild variant="secondary" className="min-h-11">
                <Link href={`/contactos?equipo=${equipo.id}`}>
                  <UsersRound /> Ver sus clientes
                </Link>
              </Button>
            </div>
          </Card>
        </div>
      )}
      {editando ? <Formulario equipo={editando === "nuevo" ? null : editando} personas={personas} onClose={() => setEditando(null)} onGuardado={onElegir} /> : null}
    </>
  );
}
