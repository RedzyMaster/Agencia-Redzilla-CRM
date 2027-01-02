"use client";

import Link from "next/link";
import { useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { toast } from "sonner";
import { Bot, ChevronRight, Cog, Download, Filter, Sparkles, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HojaInferior } from "@/components/ui/hoja-inferior";
import { Aviso, Badge, Card, CardHeader, Field, Input, Select, Skeleton } from "@/components/ui/primitives";
import { EmptyState } from "@/components/brand/brand";
import { descargarArchivo } from "@/features/contacts/descargar-archivo";
import { EnEncabezado } from "@/features/shell/components/encabezado";
import { useMembers } from "@/features/team";
import { aCsv } from "@/lib/csv";
import { fullDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { auditService, type AccionAuditada, type FiltrosAuditoria, type QuienActuo } from "../api/audit.service";
import { usePaginaDeAuditoria, useTiposAuditoria } from "../hooks/use-audit";

/** Todo control táctil mide al menos 44 px de alto en el celular, y los campos no hacen zoom (16 px). */
const CAMPO = "max-md:min-h-11 max-md:text-base";

const QUIEN: { value: QuienActuo; label: string }[] = [
  { value: "USER", label: "Usuarios" },
  { value: "AI", label: "La IA" },
  { value: "REDZY", label: "Redzy" },
  { value: "AUTOMATION", label: "Automático" },
];
const OBJETO: Record<string, string> = { contacto: "Contacto", venta: "Venta", etapa: "Etapa", embudo: "Embudo", difusión: "Difusión", canal: "Canal", plantilla: "Plantilla", flujo: "Flujo", secuencia: "Secuencia", redzy: "Redzy" };

const hayFiltros = (f: FiltrosAuditoria) => !!(f.actorId || f.kind || f.type || f.desde || f.hasta);
const cuantos = (f: FiltrosAuditoria) => [f.actorId, f.kind, f.type, f.desde, f.hasta].filter(Boolean).length;

/** Los campos del filtro: los mismos en la barra del escritorio y en la hoja del celular. */
function CamposFiltros({ valor, onChange }: { valor: FiltrosAuditoria; onChange: (f: FiltrosAuditoria) => void }) {
  const { data: equipo } = useMembers();
  const { data: tipos } = useTiposAuditoria();
  const set = (parte: Partial<FiltrosAuditoria>) => onChange({ ...valor, ...parte });
  return (
    <>
      <Field label="Usuario">
        <Select aria-label="Usuario" className={CAMPO} value={valor.actorId ?? ""} onChange={(e) => set({ actorId: e.target.value || undefined })}>
          <option value="">Todos los usuarios</option>
          {equipo?.members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Quién lo hizo">
        <Select aria-label="Quién lo hizo" className={CAMPO} value={valor.kind ?? ""} onChange={(e) => set({ kind: (e.target.value || undefined) as QuienActuo | undefined })}>
          <option value="">Todos</option>
          {QUIEN.map((q) => (
            <option key={q.value} value={q.value}>
              {q.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Tipo de acción">
        <Select aria-label="Tipo de acción" className={CAMPO} value={valor.type ?? ""} onChange={(e) => set({ type: e.target.value || undefined })}>
          <option value="">Todas</option>
          {tipos?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Desde">
        <Input type="date" aria-label="Desde" className={CAMPO} value={valor.desde ?? ""} max={valor.hasta || undefined} onChange={(e) => set({ desde: e.target.value || undefined })} />
      </Field>
      <Field label="Hasta">
        <Input type="date" aria-label="Hasta" className={CAMPO} value={valor.hasta ?? ""} min={valor.desde || undefined} onChange={(e) => set({ hasta: e.target.value || undefined })} />
      </Field>
    </>
  );
}

/** Quién lo hizo, dicho claro: una persona, la IA, Redzy (y quién lo aprobó) o un proceso automático (y su flujo). */
function Quien({ a }: { a: AccionAuditada }) {
  const { actor, source } = a;
  if (actor.kind === "USER")
    return (
      <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
        <User className="size-4 shrink-0 text-muted" aria-hidden />
        <span className="min-w-0 break-words">{actor.name}</span>
      </span>
    );
  const icono = actor.kind === "AI" ? <Bot className="size-3" aria-hidden /> : actor.kind === "REDZY" ? <Sparkles className="size-3" aria-hidden /> : <Cog className="size-3" aria-hidden />;
  const sub = actor.kind === "REDZY" ? (actor.approvedBy ? `Lo aprobó ${actor.approvedBy}` : null) : source ? `Flujo «${source.name}»` : null;
  return (
    <span className="flex min-w-0 flex-col items-start gap-0.5">
      <Badge tone={actor.kind === "AUTOMATION" ? "neutral" : "brand"}>
        {icono}
        {actor.name}
      </Badge>
      {sub ? <span className="text-[12px] text-muted break-words">{sub}</span> : null}
    </span>
  );
}

function Detalle({ a, onClose }: { a: AccionAuditada | null; onClose: () => void }) {
  return (
    <HojaInferior open={!!a} onOpenChange={(v) => !v && onClose()} title="Detalle de la acción">
      {a ? (
        <div className="space-y-4 text-sm">
          <p className="break-words text-base">
            <strong>{a.actor.kind === "USER" ? a.actor.name : a.actor.name}</strong> {a.text}
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dt className="text-muted">Cuándo</dt>
            <dd>{fullDate(a.at)}</dd>
            <dt className="text-muted">Quién</dt>
            <dd className="break-words">{a.actor.kind === "USER" ? a.actor.name : a.actor.kind === "REDZY" ? `Redzy${a.actor.approvedBy ? ` · lo aprobó ${a.actor.approvedBy}` : ""}` : a.actor.name}</dd>
            {a.source ? (
              <>
                <dt className="text-muted">Lo originó</dt>
                <dd className="break-words">Flujo «{a.source.name}»</dd>
              </>
            ) : null}
            <dt className="text-muted">Sobre qué</dt>
            <dd>{OBJETO[a.object.type] ?? "Cuenta"}</dd>
            {a.detail.map((d) => (
              <div key={d.etiqueta} className="contents">
                <dt className="text-muted">{d.etiqueta}</dt>
                <dd className="break-words">{d.valor}</dd>
              </div>
            ))}
          </dl>
          {a.object.type === "contacto" && a.object.id ? (
            <Link href={`/contactos/${a.object.id}`} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline">
              Abrir el contacto <ChevronRight className="size-4" aria-hidden />
            </Link>
          ) : null}
        </div>
      ) : null}
    </HojaInferior>
  );
}

const ATAJOS = [
  { dias: 1, nombre: "Hoy" },
  { dias: 7, nombre: "7 días" },
  { dias: 30, nombre: "30 días" },
];

/** AAAA-MM-DD en la hora local, contando hacia atrás desde hoy. */
function haceDias(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
}

const POR_PAGINA = 25;
const dia = (iso: string) => format(new Date(iso), "d 'de' MMM yyyy", { locale: es });
const hora = (iso: string) => format(new Date(iso), "HH:mm");

/** Tope de la descarga: diez páginas de cien. */
const PAGINAS_DE_DESCARGA = 10;

async function descargar(filtros: FiltrosAuditoria) {
  const filas: AccionAuditada[] = [];
  let cursor: string | undefined;
  for (let n = 0; n < PAGINAS_DE_DESCARGA; n++) {
    const pagina = await auditService.lista(filtros, cursor, 100);
    filas.push(...pagina.items);
    cursor = pagina.nextCursor ?? undefined;
    if (!cursor) break;
  }
  const csv = aCsv([
    ["Cuándo", "Quién", "Qué hizo", "Sobre qué", "Detalle"],
    ...filas.map((a) => [fullDate(a.at), a.actor.name, a.text, OBJETO[a.object.type] ?? "Cuenta", a.detail.map((d) => `${d.etiqueta}: ${d.valor}`).join(" | ")]),
  ]);
  descargarArchivo(new Blob([csv], { type: "text/csv;charset=utf-8" }), `auditoria-${haceDias(0)}.csv`);
  if (cursor) toast.warning(`El archivo trae las ${filas.length} acciones más recientes. Acota las fechas para bajar el resto.`);
}

/** G2 · «Auditoría» en Ajustes: quién hizo qué y cuándo. Tarjetas en el celular (filtros en una hoja inferior), tabla en el computador. */
export function AuditoriaTab() {
  const [filtros, ponerFiltros] = useState<FiltrosAuditoria>({});
  const [pagina, setPagina] = useState(1);
  // Cambiar los filtros vuelve a la primera página.
  const setFiltros = (f: FiltrosAuditoria) => (ponerFiltros(f), setPagina(1));
  const [borrador, setBorrador] = useState<FiltrosAuditoria>({});
  const [hoja, setHoja] = useState(false);
  const [abierta, setAbierta] = useState<AccionAuditada | null>(null);
  const { data, isPending, isError, isPlaceholderData, refetch } = usePaginaDeAuditoria(filtros, pagina, POR_PAGINA);
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const [bajando, setBajando] = useState(false);
  const bajar = () => {
    setBajando(true);
    descargar(filtros)
      .catch(() => toast.error("No se pudo descargar. Intenta de nuevo."))
      .finally(() => setBajando(false));
  };

  return (
    <div className="space-y-4">
      <EnEncabezado imagen="/redzy/informes/inventor.webp">
        <h2 className="text-xl font-bold">Todo queda anotado</h2>
        <p className="text-[13px] text-white/80">Quién invitó, cambió un rol o envió una difusión, y cuándo.</p>
      </EnEncabezado>
    <Card>
      <CardHeader title="Auditoría" description="Quién hizo qué y cuándo en tu cuenta: tu equipo, la IA, Redzy y lo automático. Solo se lee: no se edita ni se borra." />
      <div className="space-y-4 p-4 md:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Fechas rápidas" className="flex flex-wrap gap-1.5">
            {ATAJOS.map((a) => {
              const desde = haceDias(a.dias - 1);
              const puesto = filtros.desde === desde && filtros.hasta === haceDias(0);
              return (
                <button
                  key={a.dias}
                  type="button"
                  aria-pressed={puesto}
                  onClick={() => setFiltros({ ...filtros, desde: puesto ? undefined : desde, hasta: puesto ? undefined : haceDias(0) })}
                  className={cn("min-h-11 rounded-full border px-4 text-[13px] font-semibold sm:min-h-9", puesto ? "border-transparent bg-foreground text-background" : "border-border bg-surface")}
                >
                  {a.nombre}
                </button>
              );
            })}
          </div>
          <Button variant="secondary" className="ml-auto min-h-11 sm:min-h-9" loading={bajando} disabled={!items.length} onClick={bajar}>
            <Download className="size-4" aria-hidden /> Descargar
          </Button>
        </div>
        {/* Computador: los filtros a la vista. */}
        <div className="hidden items-end gap-3 md:grid md:grid-cols-3 xl:grid-cols-5" data-testid="filtros-escritorio">
          <CamposFiltros valor={filtros} onChange={setFiltros} />
        </div>
        {/* Celular: un botón y la hoja inferior. */}
        <div className="flex items-center gap-2 md:hidden">
          <Button
            variant="secondary"
            className="min-h-11 flex-1"
            onClick={() => {
              setBorrador(filtros);
              setHoja(true);
            }}
          >
            <Filter className="size-4" aria-hidden />
            Filtros{cuantos(filtros) ? ` (${cuantos(filtros)})` : ""}
          </Button>
          {hayFiltros(filtros) ? (
            <Button variant="ghost" className="min-h-11" onClick={() => setFiltros({})}>
              Quitar filtros
            </Button>
          ) : null}
        </div>
        {hayFiltros(filtros) ? (
          <div className="hidden md:block">
            <Button variant="ghost" size="sm" onClick={() => setFiltros({})}>
              Quitar filtros
            </Button>
          </div>
        ) : null}

        {isError && items.length === 0 ? (
          <Aviso action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Reintentar</Button>}>No se pudo cargar la auditoría.</Aviso>
        ) : isPending ? (
          <div role="status" aria-label="Cargando la auditoría" className="space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            compact
            title={hayFiltros(filtros) ? "Nada con esos filtros" : "Todavía no hay movimientos"}
            description={hayFiltros(filtros) ? "Prueba con otras fechas o quita algún filtro." : "Aquí aparecerá lo que haga tu equipo, la IA y Redzy."}
          />
        ) : (
          <div>
            <div key={pagina} tabIndex={0} role="region" aria-label="Movimientos" className={cn("md:max-h-[32rem] md:overflow-y-auto", isPlaceholderData && "opacity-60")}>
              <div className="sticky top-0 z-10 hidden grid-cols-[5rem_14rem_minmax(0,1fr)_7rem] gap-4 border-b border-border bg-surface px-3 py-2 text-[12px] font-bold text-muted md:grid" aria-hidden>
                <span>Hora</span>
                <span>Quién</span>
                <span>Qué hizo</span>
                <span>Sobre qué</span>
              </div>
              <ul className="space-y-2 md:space-y-0" data-testid="lista-auditoria">
                {items.map((a, i) => (
                  <li key={a.id}>
                    {!i || dia(items[i - 1]!.at) !== dia(a.at) ? <p className="rounded-lg bg-surface-2 px-3 py-1.5 text-xs font-extrabold max-md:mb-2 md:rounded-none">{dia(a.at)}</p> : null}
                    <button
                      type="button"
                      onClick={() => setAbierta(a)}
                      className={cn(
                        "grid w-full min-w-0 cursor-pointer gap-1.5 rounded-xl border border-border bg-surface p-3 text-left hover:bg-surface-2 max-md:min-h-11",
                        "md:grid-cols-[5rem_14rem_minmax(0,1fr)_7rem] md:items-center md:gap-4 md:rounded-none md:border-0 md:border-b md:bg-transparent md:px-3 md:py-2.5",
                      )}
                      aria-label={`${a.actor.name} ${a.text}, ${fullDate(a.at)}. Ver el detalle`}
                    >
                      <span className="text-[12px] text-muted md:text-[13px]">{hora(a.at)}</span>
                      <Quien a={a} />
                      <span className="min-w-0 text-sm break-words">{a.text}</span>
                      <span>
                        <Badge tone="neutral">{OBJETO[a.object.type] ?? "Cuenta"}</Badge>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <small className="text-muted" role="status">
                Página {pagina} de {paginas} · {total} {total === 1 ? "movimiento" : "movimientos"}
              </small>
              <span className="flex gap-2">
                <Button variant="secondary" className="min-h-11 sm:min-h-9" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>
                  Anterior
                </Button>
                <Button variant="secondary" className="min-h-11 sm:min-h-9" disabled={pagina >= paginas || isPlaceholderData} onClick={() => setPagina(pagina + 1)}>
                  Siguiente
                </Button>
              </span>
            </div>
          </div>
        )}
      </div>

      <HojaInferior
        open={hoja}
        onOpenChange={setHoja}
        title="Filtros"
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="min-h-11" onClick={() => setBorrador({})}>
              Limpiar
            </Button>
            <Button
              variant="primary"
              className="min-h-11 flex-1"
              onClick={() => {
                setFiltros(borrador);
                setHoja(false);
              }}
            >
              Ver resultados
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <CamposFiltros valor={borrador} onChange={setBorrador} />
        </div>
      </HojaInferior>
      <Detalle a={abierta} onClose={() => setAbierta(null)} />
    </Card>
    </div>
  );
}
