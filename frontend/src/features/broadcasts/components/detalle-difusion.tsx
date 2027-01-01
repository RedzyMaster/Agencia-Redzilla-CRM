"use client";

import { useActiveAccount } from "@/features/auth/store/session.store";
import { useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Download, Repeat } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Aviso, Card, Skeleton } from "@/components/ui/primitives";
import { PageContainer } from "@/components/layout/page-header";
import { Encabezado, partirNombre } from "@/features/shell/components/encabezado";
import { cn } from "@/lib/utils";
import { broadcastsService } from "../api/broadcasts.service";
import { useDestinatarios, useInforme } from "../hooks/use-broadcasts";
import { fechaColombia, porcentajeTexto } from "../lib/formato";
import type { EstadoDeDestinatario, FiltroDeDestinatarios, GrupoDeDifusion, InformeDeDifusion } from "../types";
import { AccesoDifusiones } from "./acceso-difusiones";
import { dolares, entero, linea, personas, RedzyDeDifusion, tarjeta } from "./piezas";

const ESTADO: Record<EstadoDeDestinatario, { texto: string; tono: string }> = {
  REPLIED: { texto: "Respondió", tono: "bg-green-100 text-green-900 dark:bg-green-500/15 dark:text-green-200" },
  READ: { texto: "Leyó", tono: "bg-blue-100 text-blue-900 dark:bg-blue-500/15 dark:text-blue-200" },
  DELIVERED: { texto: "Llegó", tono: "bg-surface-2 text-foreground" },
  SENT: { texto: "Enviado", tono: "bg-surface-2 text-foreground" },
  PENDING: { texto: "Por salir", tono: "bg-surface-2 text-muted" },
  CANCELED: { texto: "Cancelado", tono: "bg-surface-2 text-muted" },
  FAILED: { texto: "No llegó", tono: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200" },
};

const cuando = (iso: string) => new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export function DetalleDifusion() {
  const { id } = useParams<{ id: string }>();
  return (
    <PageContainer className="space-y-4">
      <AccesoDifusiones sinPermiso={<Encabezado seccion="Resultado" titulo="Difusión" resalte="no disponible" volver={{ href: "/difusiones", nombre: "Difusiones" }} />}>{() => <Informe id={id} />}</AccesoDifusiones>
    </PageContainer>
  );
}

async function descargar(id: string) {
  try {
    const { name, content } = await broadcastsService.export(id);
    const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "difusion"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "No pudimos preparar el archivo");
  }
}

function Cifras({ r }: { r: InformeDeDifusion }) {
  const c = r.counters;
  const p = r.percentages;
  const cifras = [
    { titulo: "Respondieron", valor: entero(c.replied), pie: porcentajeTexto(p.replied) },
    { titulo: "Leyeron", valor: entero(c.read), pie: porcentajeTexto(p.read) },
    { titulo: "Llegaron", valor: entero(c.delivered), pie: porcentajeTexto(p.delivered) },
    { titulo: "No llegaron", valor: entero(c.failed), pie: porcentajeTexto(p.failed) },
  ];
  return (
    <section aria-label="Cifras" data-testid="cifras" className="grid grid-cols-2 gap-2.5 md:gap-3.5 lg:grid-cols-4">
      {cifras.map((d, i) => (
        <Card key={d.titulo} className={cn(tarjeta, "min-w-0 p-3.5 md:p-4", i === 0 && "border-0 bg-linear-to-br from-[#ee3a3f] to-[#a50f14] text-white")}>
          <p className={cn("text-[13px]", i === 0 ? "text-[#ffd9da]" : "text-muted")}>{d.titulo}</p>
          <p className="font-display text-[26px] leading-snug font-extrabold tracking-tight tabular md:text-[28px]">{d.valor}</p>
          <p className={cn("text-[12px]", i === 0 ? "text-[#ffd9da]" : "text-muted")}>{d.pie}</p>
        </Card>
      ))}
    </section>
  );
}

function Informe({ id }: { id: string }) {
  const { data: r, isPending, error, refetch } = useInforme(id);
  const [filtro, setFiltro] = useState<FiltroDeDestinatarios>("ALL");
  const tabla = useRef<HTMLDivElement>(null);
  // El archivo lleva teléfonos: como en Contactos, solo quien gestiona el equipo.
  const puedeDescargar = ["OWNER", "ADMIN", "MANAGER"].includes(useActiveAccount()?.role ?? "");

  if (isPending) return <Skeleton className="h-64 rounded-2xl" />;
  if (error || !r) {
    return (
      <>
        <Encabezado seccion="Resultado" titulo="Difusión" resalte="no disponible" volver={{ href: "/difusiones", nombre: "Difusiones" }} />
        <Aviso action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Intentar de nuevo</Button>}>No pudimos abrir esta difusión. {error?.message}</Aviso>
      </>
    );
  }

  const inicio = r.startedAt ?? r.scheduledAt ?? r.createdAt;
  const grupo = (g: GrupoDeDifusion) => `/difusiones/nueva?grupo=${g}&de=${r.id}`;
  const verRespuestas = () => {
    setFiltro("REPLIED");
    tabla.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const grupos: [GrupoDeDifusion, number, string][] = [
    ["UNREAD", r.groups.unread, r.groups.unread === 1 ? "lo recibió y no lo ha leído" : "lo recibieron y no lo han leído"],
    ["UNANSWERED", r.groups.unanswered, r.groups.unanswered === 1 ? "lo leyó y no respondió" : "lo leyeron y no respondieron"],
  ];
  const tiempos: [string, number][] = [
    ["En la primera hora", r.replies.firstHour],
    ["El mismo día", r.replies.firstDay],
    ["Después", r.replies.later],
  ];

  return (
    <>
      <Encabezado
        seccion={fechaColombia(inicio)}
        {...partirNombre(r.name)}
        volver={{ href: "/difusiones", nombre: "Difusiones" }}
        acciones={
          <>
            {puedeDescargar ? (
              <Button type="button" variant="secondary" onClick={() => void descargar(r.id)}>
                <Download /> Descargar Excel
              </Button>
            ) : null}
            <Button variant="primary" asChild>
              <Link href={`/difusiones/nueva?repetir=${r.id}`}>
                <Repeat /> Repetir
              </Link>
            </Button>
          </>
        }
      />
      <Cifras r={r} />

      <div className="grid items-start gap-3.5 lg:grid-cols-[1.4fr_1fr]">
        <div className="grid min-w-0 gap-3.5">
          <Card data-testid="sigue" className={cn(tarjeta, "p-4 md:p-5")}>
            <header className="mb-2 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-extrabold">Sigue la conversación</h2>
                <p className="text-[13px] text-muted">Con un toque armas otra difusión solo para ese grupo</p>
              </div>
              <RedzyDeDifusion pose="meta" className="-my-2" />
            </header>
            {grupos.map(([g, n, texto]) => (
              <div key={g} data-grupo={g} className={linea}>
                <b className="min-w-0">
                  {entero(n)} {texto}
                </b>
                {n ? (
                  <Button variant="secondary" size="sm" asChild>
                    <Link href={grupo(g)}>Escribirles</Link>
                  </Button>
                ) : null}
              </div>
            ))}
            <div className={linea}>
              <b>
                {entero(r.groups.replied)} {r.groups.replied === 1 ? "respondió" : "respondieron"}
              </b>
              {r.groups.replied ? (
                <Button type="button" variant="primary" size="sm" onClick={verRespuestas}>
                  Ver chats
                </Button>
              ) : null}
            </div>
          </Card>
          <div ref={tabla} className="min-w-0">
            <PorPersona r={r} filtro={filtro} onFiltro={setFiltro} />
          </div>
        </div>

        <div className="grid min-w-0 gap-3.5">
          <Card className={cn(tarjeta, "p-4 md:p-5")}>
            <h2 className="font-display text-base font-extrabold">Lo que enviaste</h2>
            <div className="mt-2.5 rounded-2xl bg-surface-2 p-3">
              <div className="max-w-[92%] rounded-[4px_14px_14px_14px] bg-surface p-3 text-[13px] break-words whitespace-pre-wrap">
                {r.message ? (
                  <>
                    {r.message.headerMedia ? <p className="mb-2 rounded-lg bg-brand-soft py-4 text-center text-2xl">{r.message.headerMedia === "VIDEO" ? "🎬" : r.message.headerMedia === "IMAGE" ? "🖼️" : "📄"}</p> : null}
                    <p>{r.message.body}</p>
                    {r.message.footer ? <p className="mt-1 text-[12px] text-muted">{r.message.footer}</p> : null}
                    {r.message.buttons.map((b, i) => (
                      <p key={i} className="mt-2 border-t border-border pt-2 text-center font-semibold text-blue-600 dark:text-blue-300">
                        {b}
                      </p>
                    ))}
                  </>
                ) : (
                  <p className="text-muted">La plantilla «{r.definition.template.name}» ya no está en tu cuenta.</p>
                )}
              </div>
            </div>
            <p className="mt-2 text-[12px] text-muted">
              Costo aproximado: <b className="text-foreground">{dolares(r.cost.usd)}</b> · lo cobra Meta{r.cost.unpriced ? ` · ${personas(r.cost.unpriced)} de fuera de Colombia sin estimar` : ""}
            </p>
          </Card>
          {r.failures.length ? (
            <Card data-testid="motivos" className={cn(tarjeta, "p-4 md:p-5")}>
              <h2 className="mb-1 font-display text-base font-extrabold">Por qué no llegaron</h2>
              {r.failures.map((f) => (
                <div key={f.reason} className={linea}>
                  <span className="min-w-0 text-muted">{f.reason}</span>
                  <b>{entero(f.count)}</b>
                </div>
              ))}
            </Card>
          ) : null}
          <Card data-testid="respuestas" className={cn(tarjeta, "p-4 md:p-5")}>
            <header className="mb-1 flex items-center justify-between gap-3">
              <h2 className="font-display text-base font-extrabold">Cuándo respondieron</h2>
              <RedzyDeDifusion pose="globos" className="-my-2" />
            </header>
            {tiempos.map(([texto, n]) => (
              <div key={texto} className={linea}>
                <span className="text-muted">{texto}</span>
                <b>{entero(n)}</b>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </>
  );
}

function PorPersona({ r, filtro, onFiltro }: { r: InformeDeDifusion; filtro: FiltroDeDestinatarios; onFiltro: (f: FiltroDeDestinatarios) => void }) {
  const lista = useDestinatarios(r.id, filtro);
  const filas = lista.data?.pages.flatMap((p) => p.recipients) ?? [];
  const chips: { valor: FiltroDeDestinatarios; texto: string; n: number }[] = [
    { valor: "ALL", texto: "Todos", n: r.total },
    { valor: "REPLIED", texto: "Respondieron", n: r.groups.replied },
    { valor: "UNREAD", texto: "No leyeron", n: r.groups.unread },
    { valor: "FAILED", texto: "Fallaron", n: r.groups.failed },
  ];
  return (
    <Card data-testid="por-persona" className={cn(tarjeta, "p-4 md:p-5")}>
      <h2 className="font-display text-base font-extrabold">Persona por persona</h2>
      <div role="group" aria-label="Filtrar personas" className="my-2.5 flex gap-2 overflow-x-auto">
        {chips.map((c) => (
          <button key={c.valor} type="button" aria-pressed={filtro === c.valor} onClick={() => onFiltro(c.valor)} className={cn("min-h-9 rounded-full border px-3 text-[13px] whitespace-nowrap", filtro === c.valor ? "border-foreground bg-foreground text-background" : "border-border hover:bg-surface-2")}>
            {c.texto} {entero(c.n)}
          </button>
        ))}
      </div>
      {lista.isPending ? (
        <Skeleton className="h-32 rounded-xl" />
      ) : lista.error ? (
        <Aviso action={<Button size="sm" variant="secondary" onClick={() => lista.refetch()}>Reintentar</Button>}>No pudimos cargar las personas.</Aviso>
      ) : !filas.length ? (
        <p className="py-6 text-center text-[13px] text-muted">No hay nadie en este grupo.</p>
      ) : (
        <>
          <ul aria-label="Personas">
            {filas.map((d) => (
              <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-border py-2 text-[13px] sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1.5fr)_auto_auto]">
                <span className="min-w-0 font-medium break-words">{d.name}</span>
                <span className="min-w-0">
                  <span className={cn("rounded-full px-2.5 py-0.5 text-[11.5px] font-bold whitespace-nowrap", ESTADO[d.state].tono)}>{ESTADO[d.state].texto}</span>
                  {d.failure ? <span className="mt-0.5 block text-[12px] break-words text-muted">{d.failure}</span> : null}
                </span>
                <span className="text-[12px] whitespace-nowrap text-muted">{d.at ? cuando(d.at) : "—"}</span>
                <span className="justify-self-end">
                  {d.conversationId && d.state !== "FAILED" ? (
                    <Button variant="secondary" size="sm" asChild>
                      <Link href={`/bandeja/${d.conversationId}`} aria-label={`Abrir el chat de ${d.name}`}>
                        Abrir chat
                      </Link>
                    </Button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
          {lista.hasNextPage ? (
            <Button type="button" variant="ghost" size="sm" loading={lista.isFetchingNextPage} onClick={() => lista.fetchNextPage()}>
              Ver más
            </Button>
          ) : null}
        </>
      )}
    </Card>
  );
}
