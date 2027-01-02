"use client";

import { useState } from "react";
import { ArrowRight, Hand, History, Play, Repeat, Scale, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Aviso, Avatar, Badge, Card, Input, Skeleton, Switch } from "@/components/ui/primitives";
import { resumenDeTiempos, TiemposDeRespuesta } from "@/features/inbox/components/tiempos-de-respuesta";
import { PRESENCE_COLOR, PRESENCE_LABEL, useCarga, useEquipos, useGuardarReglas, useHistorialDeReparto, useMutacionesDeEquipos, useReglas, type Asignacion, type Equipo, type Member, type ModoDeReparto, type ReglasDeReparto } from "@/features/team";
import { cn } from "@/lib/utils";
import { useAccountSettings } from "../../hooks/use-settings";

const MODOS: { valor: ModoDeReparto; titulo: string; texto: string; icono: typeof Repeat }[] = [
  { valor: "turnos", titulo: "Por turnos", texto: "Uno para cada quien, en orden", icono: Repeat },
  { valor: "menos", titulo: "Al que menos tiene", texto: "Empareja la carga del equipo", icono: Scale },
  { valor: "primero", titulo: "El primero que responde", texto: "Todos lo ven y lo toma quien conteste", icono: Zap },
  { valor: "mano", titulo: "A mano", texto: "Espera en la fila hasta que alguien lo asigne", icono: Hand },
];
const MOTIVO: Record<Asignacion["reason"], string> = { ROUND_ROBIN: "Reparto", MANUAL: "A mano", SLA_BREACH: "Por demora", HANDOFF: "Lo pasó Redzy", COVERAGE: "Cobertura" };
const FRASES: Record<ModoDeReparto, string> = {
  turnos: "Cada chat nuevo se entrega por turnos, uno para cada usuario",
  menos: "Cada chat nuevo le cae al usuario que menos chats tiene",
  primero: "Todos los disponibles ven el chat y lo toma quien conteste primero",
  mano: "El chat espera en la fila hasta que alguien lo asigne",
};
const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const OFICINA = { dias: [1, 2, 3, 4, 5], desde: "08:00", hasta: "18:00" };
const SELECT = "min-h-11 rounded-xl border border-border bg-surface px-3 text-sm font-semibold max-md:text-base sm:min-h-10";

function Fila({ titulo, texto, children }: { titulo: string; texto?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3">
      <span className="min-w-0 flex-1 basis-40">
        <b className="block text-sm">{titulo}</b>
        {texto ? <small className="block text-[12px] text-muted">{texto}</small> : null}
      </span>
      {children}
    </div>
  );
}

function Encabezado({ paso, titulo, texto }: { paso: number; titulo: string; texto: string }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-sm font-extrabold text-white">
        {paso}
      </span>
      <span>
        <h2 className="text-base font-bold">{titulo}</h2>
        <p className="text-[13px] text-muted">{texto}</p>
      </span>
    </div>
  );
}

const TITULILLO = "mt-4 mb-1 text-xs font-bold tracking-wide text-muted uppercase";

function Historial({ onClose }: { onClose: () => void }) {
  const { data, isPending, isError } = useHistorialDeReparto(true);
  return (
    <Dialog open onOpenChange={(v) => (v ? undefined : onClose())} title="Historial de asignaciones" description="Las últimas 200.">
      {isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : isError ? (
        <Aviso>No se pudo cargar el historial.</Aviso>
      ) : !data.length ? (
        <p className="text-sm text-muted">Todavía no hay asignaciones.</p>
      ) : (
        <ul className="max-h-[60vh] overflow-y-auto">
          {data.map((a) => (
            <li key={a.id} className="border-t border-border py-2.5 first:border-t-0">
              <span className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                {a.fromName ?? "Sin asignar"} <ArrowRight aria-label="pasó a" className="size-3.5 text-muted" /> {a.toName ?? "Sin asignar"}
              </span>
              <span className="block text-[12px] text-muted">
                {MOTIVO[a.reason]} · {new Date(a.createdAt).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

interface PropsDelFormulario {
  guardadas: ReglasDeReparto;
  /** Los usuarios entre las que se reparte: las del equipo elegido o todas las activas. */
  equipo: Member[];
  deEquipo: boolean;
  /** Los equipos a los que se puede pasar un chat cuando no hay nadie. */
  respaldos: Equipo[];
  /** Todavía no está guardado así (un equipo que estrena reglas propias). */
  sinGuardar?: boolean;
  onDescartar?: () => void;
  guardando: boolean;
  onGuardar: (r: ReglasDeReparto) => void;
}

function Formulario({ guardadas, equipo, deEquipo, respaldos, sinGuardar, onDescartar, guardando, onGuardar }: PropsDelFormulario) {
  const [r, setR] = useState(guardadas);
  const [turno, setTurno] = useState(0);
  const [historial, setHistorial] = useState(false);
  const [tiempos, setTiempos] = useState(false);
  const { data: carga } = useCarga(true);
  const { data: cuenta } = useAccountSettings();
  const cambiar = (c: Partial<ReglasDeReparto>) => (setR((v) => ({ ...v, ...c })), setTurno(0));
  const chats = (userId: string) => carga?.find((c) => c.userId === userId)?.open ?? 0;

  // Como en el servidor: en un equipo recibe toda su gente; en el negocio, asesores y gerentes (sin ninguno, propietario y administradores).
  const asesores = equipo.filter((m) => m.role === "ADVISOR" || m.role === "MANAGER");
  const posibles = deEquipo ? equipo.filter((m) => m.role !== "VIEWER") : asesores.length ? asesores : equipo.filter((m) => m.role === "OWNER" || m.role === "ADMIN");
  const libres = posibles.filter(
    (m) => !r.noReciben.includes(m.userId) && (r.soloConectados ? m.presence === "ONLINE" : m.presence !== "BUSY") && !(r.tope && chats(m.userId) >= r.tope),
  );
  const fila = r.modo === "menos" ? [...libres].sort((a, b) => chats(a.userId) - chats(b.userId)) : libres;
  const siguiente = r.modo === "turnos" && fila.length ? turno % fila.length : 0;
  const chatsDe = (n: number) => `${n} ${n === 1 ? "chat" : "chats"}`;
  /** Por qué alguien no entra ahora; vacío si entra. */
  const motivo = (m: Member) =>
    r.noReciben.includes(m.userId)
      ? "lo apagaste"
      : (r.soloConectados ? m.presence !== "ONLINE" : m.presence === "BUSY")
        ? PRESENCE_LABEL[m.presence].toLowerCase()
        : r.tope && chats(m.userId) >= r.tope
          ? "llegó al máximo"
          : "";
  const elSiguiente = fila[siguiente];
  const automatico = r.modo === "turnos" || r.modo === "menos";
  const horarioValido = !r.horario || (r.horario.dias.length > 0 && r.horario.desde < r.horario.hasta);
  const cambio = !!sinGuardar || JSON.stringify(r) !== JSON.stringify(guardadas);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button type="button" variant="ghost" className="min-h-11" onClick={() => setHistorial(true)}>
          <History /> Ver historial de asignaciones
        </Button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        {/* En celular sus dos piezas se separan: el resumen va arriba y el guardado queda fijo abajo. */}
        <aside className="contents lg:sticky lg:top-3 lg:col-start-2 lg:row-start-1 lg:block lg:space-y-3">
          <Card className="order-1 border-2 border-brand/30 p-5">
            <p className="text-xs font-bold tracking-wide text-muted uppercase">Así va a funcionar</p>
            <p className="mt-1.5 text-[15px] font-bold">
              {FRASES[r.modo]}
              {r.horario ? ", solo en el horario elegido" : ", a cualquier hora"}.
            </p>
            <div className="mt-3 rounded-2xl bg-surface-2 p-3">
              <small className="block text-[12px] text-muted">Si llega un chat ahora, le cae a</small>
              <div role="status" className="mt-2">
                {r.modo === "mano" ? (
                  <b className="text-sm">Sin asignar · alguien lo toma desde la Bandeja</b>
                ) : !fila.length ? (
                  <b className="text-sm">Nadie disponible: el chat espera</b>
                ) : r.modo === "primero" ? (
                  <span className="block">
                    <b className="block text-sm break-words">{fila.map((m) => m.name.split(" ")[0]).join(", ")}</b>
                    <small className="block text-[12px] text-muted">Lo toma quien conteste primero</small>
                  </span>
                ) : (
                  <span className="flex items-center gap-2.5">
                    <Avatar name={elSiguiente!.name} src={elSiguiente!.avatarUrl} size={36} />
                    <span className="min-w-0">
                      <b className="block text-sm break-words">{elSiguiente!.name}</b>
                      <small className="block text-[12px] text-muted">{chatsDe(chats(elSiguiente!.userId))}</small>
                    </span>
                  </span>
                )}
              </div>
            </div>
            {r.modo === "turnos" && fila.length > 1 ? (
              <Button type="button" variant="secondary" className="mt-2 min-h-11 w-full" onClick={() => setTurno((t) => t + 1)}>
                <Play /> Probar: llega un chat
              </Button>
            ) : null}
          </Card>
          <Card className={cn("order-3 p-4", cambio && "sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 shadow-pop md:bottom-3 lg:static lg:shadow-card")}>
            <p className="text-[13px] text-muted">{cambio ? "Hay cambios sin guardar" : "Todo guardado"}</p>
            <div className="mt-2 flex gap-2">
              <Button type="button" variant="secondary" className="min-h-11" disabled={!cambio} onClick={() => (setR(guardadas), setTurno(0), onDescartar?.())}>
                Descartar
              </Button>
              <Button type="button" variant="primary" className="min-h-11 flex-1" disabled={!cambio || !horarioValido} loading={guardando} onClick={() => onGuardar(r)}>
                Guardar reparto
              </Button>
            </div>
          </Card>
        </aside>

        <div className="order-2 min-w-0 space-y-4 lg:col-start-1 lg:row-start-1">
          <Card className="p-5">
            <Encabezado paso={1} titulo="¿Cómo se reparten los chats?" texto="Elige una forma" />
            <div role="group" aria-label="Formas de reparto" className="grid gap-2.5 sm:grid-cols-2">
              {MODOS.map((m) => (
                <button key={m.valor} type="button" aria-pressed={r.modo === m.valor} onClick={() => cambiar({ modo: m.valor })} className={cn("flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3 text-left", r.modo === m.valor ? "border-brand bg-brand/5" : "border-border")}>
                  <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand">
                    <m.icono className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{m.titulo}</span>
                    <span className="block text-[13px] text-muted">{m.texto}</span>
                  </span>
                  <span aria-hidden className={cn("size-5 shrink-0 rounded-full", r.modo === m.valor ? "border-[6px] border-brand" : "border-2 border-border-input")} />
                </button>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <Encabezado paso={2} titulo="¿Qué usuarios reciben?" texto={r.modo === "mano" ? "Quién puede atender los chats nuevos" : `${libres.length} de ${posibles.length} entran ahora`} />
            {posibles.map((m) => {
              const porQueNo = motivo(m);
              return (
                <div key={m.id} className="flex flex-wrap items-center gap-3 border-t border-border py-3">
                  <span className="relative shrink-0">
                    <Avatar name={m.name} src={m.avatarUrl} size={36} />
                    <span aria-hidden className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-surface" style={{ background: PRESENCE_COLOR[m.presence] }} />
                  </span>
                  <span className="min-w-0 flex-1 basis-32">
                    <b className="block text-sm break-words">{m.name}</b>
                    <small className="block text-[12px] text-muted">
                      {PRESENCE_LABEL[m.presence]} · {chatsDe(chats(m.userId))}
                    </small>
                  </span>
                  {r.modo === "mano" ? null : <Badge tone={porQueNo ? "warning" : "success"}>{porQueNo ? `No entra: ${porQueNo}` : "Entra"}</Badge>}
                  <Switch label={`${m.name} recibe chats`} checked={!r.noReciben.includes(m.userId)} onCheckedChange={(v) => cambiar({ noReciben: v ? r.noReciben.filter((id) => id !== m.userId) : [...r.noReciben, m.userId] })} />
                </div>
              );
            })}
          </Card>

          <Card className="p-5">
            <Encabezado paso={3} titulo="Reglas" texto="Ya vienen puestas; cambia solo lo que necesites" />
            <h3 className={TITULILLO}>Cuándo se salta a un usuario</h3>
            <Fila titulo="Solo a quien esté conectado" texto="Quien está ocupado nunca recibe">
              <Switch label="Solo a quien esté conectado" checked={r.soloConectados} onCheckedChange={(v) => cambiar({ soloConectados: v })} />
            </Fila>
            <Fila titulo="Máximo de chats por usuario" texto="Si llega al tope, se salta">
              <select aria-label="Máximo de chats por usuario" className={SELECT} value={r.tope ?? ""} onChange={(e) => cambiar({ tope: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Sin tope</option>
                {[...new Set([5, 10, 20, 30, 50, ...(r.tope ? [r.tope] : [])])].sort((a, b) => a - b).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Fila>
            <Fila titulo="Horario del equipo" texto="Fuera de horario, el chat espera">
              <select aria-label="Horario del equipo" className={SELECT} value={r.horario ? "elegir" : "siempre"} onChange={(e) => cambiar({ horario: e.target.value === "siempre" ? null : (guardadas.horario ?? OFICINA) })}>
                <option value="siempre">Siempre</option>
                <option value="elegir">Con horario</option>
              </select>
            </Fila>
            {r.horario ? (
              <div className="space-y-2 pb-1">
                <div role="group" aria-label="Días que se reparte" className="flex flex-wrap gap-1.5">
                  {DIAS.map((d, i) => {
                    const dia = i + 1;
                    const si = r.horario!.dias.includes(dia);
                    return (
                      <button key={d} type="button" aria-pressed={si} onClick={() => cambiar({ horario: { ...r.horario!, dias: si ? r.horario!.dias.filter((x) => x !== dia) : [...r.horario!.dias, dia].sort() } })} className={cn("min-h-11 min-w-11 cursor-pointer rounded-xl border px-2 text-[13px] font-bold sm:min-h-9", si ? "border-brand bg-brand/10 text-foreground" : "border-border text-muted")}>
                        {d}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Input type="time" aria-label="Desde" value={r.horario.desde} onChange={(e) => cambiar({ horario: { ...r.horario!, desde: e.target.value } })} className="max-md:min-h-11 max-md:text-base" />
                  <span className="text-muted">a</span>
                  <Input type="time" aria-label="Hasta" value={r.horario.hasta} onChange={(e) => cambiar({ horario: { ...r.horario!, hasta: e.target.value } })} className="max-md:min-h-11 max-md:text-base" />
                </div>
                {horarioValido ? null : <p role="alert" className="text-[13px] text-danger">Elige al menos un día y una hora de inicio anterior a la de cierre.</p>}
              </div>
            ) : null}
            <h3 className={TITULILLO}>Casos especiales</h3>
            <Fila titulo="Llega un chat y Redzy no contesta" texto="Con Redzy activo, reparte cuando pasa el chat a un usuario">
              <Switch label="Repartir los chats nuevos que Redzy no contesta" checked={r.repartirNuevos} onCheckedChange={(v) => cambiar({ repartirNuevos: v })} />
            </Fila>
            <Fila titulo="No responden a tiempo" texto={resumenDeTiempos(cuenta)}>
              <Button type="button" variant="secondary" className="min-h-11" onClick={() => setTiempos(true)}>
                Cambiar tiempos
              </Button>
            </Fila>
            <Fila titulo="Se desconecta o está ocupado" texto="Pasados 5 minutos">
              <select aria-label="Se desconecta o está ocupado" className={SELECT} value={r.alDesconectarse} onChange={(e) => cambiar({ alDesconectarse: e.target.value as ReglasDeReparto["alDesconectarse"] })}>
                <option value="conserva">Conserva sus chats</option>
                <option value="pasa">Pasar los sin responder</option>
              </select>
            </Fila>
            <Fila titulo="El cliente vuelve a escribir">
              <select aria-label="El cliente vuelve a escribir" className={SELECT} value={r.alVolver} onChange={(e) => cambiar({ alVolver: e.target.value as ReglasDeReparto["alVolver"] })}>
                <option value="misma">Al mismo usuario</option>
                <option value="repartir">Repartir de nuevo</option>
              </select>
            </Fila>
            <Fila titulo="No hay nadie disponible" texto={automatico ? undefined : "Solo con reparto automático"}>
              {respaldos.length ? (
                <select aria-label="No hay nadie disponible" className={SELECT} disabled={!automatico} value={respaldos.some((e) => e.id === r.siNadie) ? r.siNadie! : ""} onChange={(e) => cambiar({ siNadie: e.target.value || null })}>
                  <option value="">Espera en «Sin asignar»</option>
                  {respaldos.map((e) => (
                    <option key={e.id} value={e.id}>
                      Pasar a {e.name}
                    </option>
                  ))}
                </select>
              ) : (
                <Badge tone="neutral">Espera en «Sin asignar»</Badge>
              )}
            </Fila>
            <Fila titulo="Desactivas a un usuario">
              <Badge tone="neutral">Sus chats se reparten</Badge>
            </Fila>
          </Card>
        </div>
      </div>

      {historial ? <Historial onClose={() => setHistorial(false)} /> : null}
      <Dialog open={tiempos} onOpenChange={setTiempos} title="Tiempos de respuesta">
        {tiempos ? <TiemposDeRespuesta /> : null}
      </Dialog>
    </div>
  );
}

/** Las reglas de un equipo: las del negocio hasta que se decidan unas propias. */
function DeUnEquipo({ elegido, negocio, personas, respaldos }: { elegido: Equipo; negocio: ReglasDeReparto; personas: Member[]; respaldos: Equipo[] }) {
  const { reglas } = useMutacionesDeEquipos();
  const [propias, setPropias] = useState(!!elegido.routingRules);
  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
        <span className="min-w-0 flex-1 basis-40">
          <b className="block text-sm">Reglas propias de {elegido.name}</b>
          <small className="block text-[12px] text-muted">{propias ? "Este equipo reparte a su manera." : "Reparte como todo el negocio."}</small>
        </span>
        <Switch label={`Reglas propias de ${elegido.name}`} checked={propias} onCheckedChange={setPropias} />
      </Card>
      {propias ? (
        <Formulario
          guardadas={elegido.routingRules ?? negocio}
          sinGuardar={!elegido.routingRules}
          onDescartar={elegido.routingRules ? undefined : () => setPropias(false)}
          equipo={personas.filter((m) => elegido.userIds.includes(m.userId))}
          deEquipo
          respaldos={respaldos}
          guardando={reglas.isPending}
          onGuardar={(r) => reglas.mutate({ id: elegido.id, reglas: r })}
        />
      ) : elegido.routingRules ? (
        <div className="flex justify-end">
          <Button variant="primary" className="min-h-11" loading={reglas.isPending} onClick={() => reglas.mutate({ id: elegido.id, reglas: null })}>
            Guardar reparto
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function Reparto({ equipo, ambito, onAmbito }: { equipo: Member[]; ambito: string | null; onAmbito: (id: string | null) => void }) {
  const { data, isPending, isError, refetch } = useReglas();
  const { data: equipos = [] } = useEquipos();
  const guardar = useGuardarReglas();
  if (isPending) return <Skeleton className="h-72 w-full rounded-3xl" />;
  if (isError) return <Aviso action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Reintentar</Button>}>No se pudo cargar el reparto.</Aviso>;
  const elegido = equipos.find((e) => e.id === ambito);
  return (
    <div className="space-y-4">
      {equipos.length ? (
        <div role="group" aria-label="De quién es el reparto" className="flex max-w-full gap-0.5 overflow-x-auto rounded-2xl bg-surface-2 p-1 sm:w-fit">
          {[{ id: null as string | null, name: "Todo el negocio" }, ...equipos].map((e) => (
            <button key={e.id ?? "negocio"} type="button" aria-pressed={(elegido?.id ?? null) === e.id} onClick={() => onAmbito(e.id)} className={cn("min-h-11 shrink-0 cursor-pointer rounded-xl px-3 text-[13px] font-bold sm:min-h-9", (elegido?.id ?? null) === e.id ? "bg-surface text-foreground shadow-card" : "text-muted")}>
              {e.name}
            </button>
          ))}
        </div>
      ) : null}
      {elegido ? (
        <DeUnEquipo key={elegido.id} elegido={elegido} negocio={data} personas={equipo} respaldos={equipos.filter((e) => e.id !== elegido.id)} />
      ) : (
        <Formulario guardadas={data} equipo={equipo} deEquipo={false} respaldos={equipos} guardando={guardar.isPending} onGuardar={(r) => guardar.mutate(r)} />
      )}
    </div>
  );
}
