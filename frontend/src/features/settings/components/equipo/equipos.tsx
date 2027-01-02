"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, MessageCircle, Pencil, Plus, Repeat, Trash2, Upload, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reducir } from "@/components/ui/elegir-foto";
import { Dialog } from "@/components/ui/overlays";
import { Aviso, Avatar, Badge, Card, Field, Input, Skeleton } from "@/components/ui/primitives";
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

const PASOS = ["1 · Identidad", "2 · Usuarios", "3 · Canales"];

/** La imagen del equipo o, si no tiene, su color. */
function Foto({ color, imagen, grande }: { color: string; imagen: string | null; grande?: boolean }) {
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center bg-cover bg-center text-white", grande ? "size-[5.5rem] rounded-3xl border-[5px] border-surface shadow-card" : "size-11 rounded-2xl")} style={{ backgroundColor: color, backgroundImage: imagen ? `url(${imagen})` : undefined }}>
      {imagen ? null : <UsersRound className={grande ? "size-9" : "size-5"} />}
    </span>
  );
}

const opcion = (activa: boolean) => cn("flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2 text-left text-[13px] font-bold", activa ? "border-brand bg-brand/5" : "border-border");

function Formulario({ equipo, usuarios, onClose, onGuardado }: { equipo: Equipo | null; usuarios: Member[]; onClose: () => void; onGuardado: (id: string | null) => void }) {
  const { data: canales } = useChannels();
  const { guardar, borrar } = useMutacionesDeEquipos();
  const [paso, setPaso] = useState(0);
  const [nombre, setNombre] = useState(equipo?.name ?? "");
  const [descripcion, setDescripcion] = useState(equipo?.description ?? "");
  const [color, setColor] = useState(equipo?.color ?? COLORES[0][0]);
  const [imagen, setImagen] = useState(equipo?.image ?? null);
  const [errorDeImagen, setErrorDeImagen] = useState(false);
  const [gente, setGente] = useState(equipo?.userIds ?? []);
  const [lineas, setLineas] = useState(equipo?.channelIds ?? []);
  const [buscado, setBuscado] = useState("");
  const [borrando, setBorrando] = useState(false);
  const alternar = (lista: string[], id: string) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]);
  const posibles = usuarios.filter((m) => m.role !== "VIEWER");
  const vistos = posibles.filter((m) => m.name.toLowerCase().includes(buscado.trim().toLowerCase()));

  const enviar = () =>
    guardar.mutate(
      {
        id: equipo?.id ?? null,
        // Quien ya no está activo no se muestra ni se reenvía: sale del equipo al guardar.
        datos: { name: nombre.trim(), description: descripcion.trim() || null, color, image: imagen, userIds: gente.filter((id) => posibles.some((m) => m.userId === id)), channelIds: lineas },
      },
      { onSuccess: (r) => (onGuardado(r.id), onClose()) },
    );

  if (borrando && equipo) {
    return (
      <Dialog
        open
        onOpenChange={(v) => (v ? undefined : onClose())}
        title={`Borrar el equipo ${equipo.name}`}
        description="Sus chats, clientes y usuarios siguen ahí: solo dejan de estar agrupados."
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
            <Button variant="ghost" className="mr-auto min-h-11 text-danger" onClick={() => setBorrando(true)}>
              Borrar
            </Button>
          ) : null}
          <Button variant="ghost" className="min-h-11" onClick={paso ? () => setPaso(paso - 1) : onClose}>
            {paso ? "Atrás" : "Cancelar"}
          </Button>
          {/* Al editar se guarda desde cualquier paso. */}
          {paso < 2 ? (
            <Button variant={equipo ? "secondary" : "primary"} className="min-h-11" disabled={!nombre.trim()} onClick={() => setPaso(paso + 1)}>
              Siguiente
            </Button>
          ) : null}
          {equipo || paso === 2 ? (
            <Button variant="primary" className="min-h-11" loading={guardar.isPending} disabled={!nombre.trim()} onClick={enviar}>
              Guardar
            </Button>
          ) : null}
        </>
      }
    >
      <ol className="grid grid-cols-3 gap-1.5">
        {PASOS.map((t, i) => (
          <li key={t} aria-current={i === paso ? "step" : undefined} className={cn("border-t-4 pt-1.5 text-xs font-extrabold", i <= paso ? "border-brand text-foreground" : "border-border text-muted")}>
            {t}
          </li>
        ))}
      </ol>
      <div className="mt-4 max-h-[52vh] min-h-72 space-y-4 overflow-y-auto p-0.5">
        {paso === 0 ? (
          <>
            <div className="flex flex-wrap items-center gap-4">
              <Foto color={color} imagen={imagen} grande />
              <div className="min-w-0 flex-1 basis-48">
                <span className="flex flex-wrap items-center gap-2">
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-4 text-[13px] font-bold has-focus-visible:ring-2 has-focus-visible:ring-brand">
                    <Upload aria-hidden className="size-4" />
                    {imagen ? "Cambiar imagen" : "Subir imagen"}
                    <input
                      type="file"
                      accept="image/*"
                      aria-label="Imagen del equipo"
                      className="sr-only"
                      onChange={async (e) => {
                        const archivo = e.target.files?.[0];
                        e.target.value = "";
                        if (!archivo) return;
                        try {
                          setImagen(await reducir(archivo));
                          setErrorDeImagen(false);
                        } catch {
                          setErrorDeImagen(true);
                        }
                      }}
                    />
                  </label>
                  {imagen ? (
                    <Button variant="ghost" className="min-h-11" onClick={() => setImagen(null)}>
                      <Trash2 /> Quitar
                    </Button>
                  ) : null}
                </span>
                <small className="mt-1 block text-xs text-muted">Foto o logo. Si no subes, se usa el color.</small>
                {errorDeImagen ? (
                  <p role="alert" className="text-[13px] text-danger">
                    No se pudo leer esa imagen. Prueba con otra.
                  </p>
                ) : null}
                <div role="group" aria-label="Color del equipo" className="mt-1 flex gap-1">
                  {COLORES.map(([valor, nombreDelColor]) => (
                    <button key={valor} type="button" aria-label={nombreDelColor} aria-pressed={color === valor} onClick={() => setColor(valor)} className="grid size-11 cursor-pointer place-items-center rounded-full">
                      <span className={cn("size-6 rounded-full", color === valor && "ring-2 ring-foreground ring-offset-2 ring-offset-surface")} style={{ background: valor }} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <Field label="Nombre">
              <Input aria-label="Nombre del equipo" maxLength={40} placeholder="Por ejemplo: Cobros" value={nombre} onChange={(e) => setNombre(e.target.value)} className="max-md:min-h-11 max-md:text-base" />
            </Field>
            <Field label="Para qué es (opcional)">
              <Input aria-label="Para qué es el equipo" maxLength={120} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} className="max-md:min-h-11 max-md:text-base" />
            </Field>
          </>
        ) : paso === 1 ? (
          <>
            <Input aria-label="Buscar usuario" placeholder="Buscar usuario" value={buscado} onChange={(e) => setBuscado(e.target.value)} className="max-md:min-h-11 max-md:text-base" />
            <div role="group" aria-label="Usuarios del equipo" className="space-y-2">
              {vistos.map((m) => {
                const si = gente.includes(m.userId);
                return (
                  <button key={m.id} type="button" aria-pressed={si} onClick={() => setGente((g) => alternar(g, m.userId))} className={opcion(si)}>
                    <Avatar name={m.name} src={m.avatarUrl} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words">{m.name}</span>
                      <small className="block text-xs font-medium text-muted">{ROLE_LABEL[m.role]}</small>
                    </span>
                    {si ? <Check aria-hidden className="size-4 text-brand" /> : null}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <p className="text-xs text-muted">Los chats nuevos de ese canal son de este equipo. Es opcional.</p>
            {canales?.length ? (
              <div role="group" aria-label="Canales que atiende" className="space-y-2">
                {canales.map((c) => {
                  const si = lineas.includes(c.id);
                  return (
                    <button key={c.id} type="button" aria-pressed={si} onClick={() => setLineas((l) => alternar(l, c.id))} className={opcion(si)}>
                      <MessageCircle aria-hidden className="size-4" />
                      <span className="min-w-0 flex-1 break-words">{c.name}</span>
                      {si ? <Check aria-hidden className="size-4 text-brand" /> : null}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[13px] text-muted">Todavía no hay canales conectados.</p>
            )}
          </>
        )}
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
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">Agrupa a tus usuarios (Ventas, Soporte) para ver sus chats y clientes y repartir distinto en cada uno.</p>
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
                  <button type="button" aria-pressed={e.id === equipo.id} onClick={() => onElegir(e.id)} className={cn("flex w-full cursor-pointer items-center gap-3 rounded-2xl border-2 bg-surface p-3 text-left", e.id === equipo.id ? "border-brand" : "border-border")}>
                    <Foto color={e.color} imagen={e.image} />
                    <span className="min-w-0 flex-1">
                      <b className="block text-sm break-words">{e.name}</b>
                      <small className="block text-[12px] text-muted">
                        {e.userIds.length} {e.userIds.length === 1 ? "miembro" : "miembros"}
                        {deEste(e.id) ? ` · ${deEste(e.id)!.abiertos} ${deEste(e.id)!.abiertos === 1 ? "chat" : "chats"}` : ""}
                      </small>
                    </span>
                    {deEste(e.id)?.sinResponder ? <Badge tone="danger">{deEste(e.id)!.sinResponder}</Badge> : null}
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

          <div className="min-w-0 space-y-3">
            <Card className="overflow-hidden">
              <div aria-hidden className="h-24" style={{ background: `linear-gradient(115deg, #1c1c20, ${equipo.color})` }} />
              <div className="-mt-9 flex flex-wrap items-end gap-3.5 px-5">
                <Foto color={equipo.color} imagen={equipo.image} grande />
                <span className="min-w-0 flex-1 basis-40 pt-10">
                  <h2 className="text-xl font-bold break-words">{equipo.name}</h2>
                  {equipo.description ? <p className="text-[13px] text-muted">{equipo.description}</p> : null}
                </span>
                {gestiona ? (
                  <Button variant="secondary" className="min-h-11" onClick={() => setEditando(equipo)}>
                    <Pencil /> Editar
                  </Button>
                ) : null}
              </div>
              <div className="p-5">
                <dl className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ["clientes", deEste(equipo.id)?.clientes],
                      ["chats abiertos", deEste(equipo.id)?.abiertos],
                      ["sin responder", deEste(equipo.id)?.sinResponder],
                    ] as const
                  ).map(([nombre, valor]) => (
                    <div key={nombre} className="flex flex-col rounded-2xl bg-surface-2 p-3 text-center">
                      <dt className="text-[11.5px] text-muted">{nombre}</dt>
                      <dd className={cn("text-2xl font-bold", nombre === "sin responder" && !!valor && "text-brand")}>{valor ?? "…"}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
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
              </div>
            </Card>

            <div className="grid items-start gap-3 xl:grid-cols-2">
              <Card className="min-w-0 p-5">
                <h3 className="mb-2 text-sm font-bold">Usuarios</h3>
                {suGente.length ? (
                  <ul aria-label={`Usuarios de ${equipo.name}`}>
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
                  <p className="border-t border-border py-3 text-[13px] text-muted">Sin usuarios: sus chats quedan sin asignar.</p>
                )}
              </Card>

              <Card className="min-w-0 p-5">
                <h3 className="mb-2 text-sm font-bold">Cómo trabaja</h3>
                <div className="flex items-center gap-3 border-t border-border py-3">
                  <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand">
                    <MessageCircle className="size-5" />
                  </span>
                  <span className="min-w-0">
                    <b className="block text-sm">Atiende</b>
                    <small className="block text-[12px] text-muted">{susCanales.length ? susCanales.map((c) => c.name).join(", ") : "Ningún canal propio"}</small>
                  </span>
                </div>
                {gestiona && modo ? (
                  <div className="flex flex-wrap items-center gap-3 border-t border-border py-3">
                    <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand">
                      <Repeat className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1 basis-32">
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
              </Card>
            </div>
          </div>
        </div>
      )}
      {editando ? <Formulario equipo={editando === "nuevo" ? null : editando} usuarios={personas} onClose={() => setEditando(null)} onGuardado={onElegir} /> : null}
    </>
  );
}
