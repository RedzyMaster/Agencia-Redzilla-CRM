"use client";

import { useState } from "react";
import Link from "next/link";
import { Megaphone, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Aviso, Card, Input, Select, Skeleton } from "@/components/ui/primitives";
import { EmptyState } from "@/components/brand/brand";
import { PageContainer } from "@/components/layout/page-header";
import { Encabezado } from "@/features/shell/components/encabezado";
import { cn } from "@/lib/utils";
import { useChannels } from "@/features/settings/hooks/use-settings";
import { canalesDeEnvio, diaValido, hoyEnColombia } from "../lib/borrador";
import { useBroadcasts, useCancelBroadcast, useResumen } from "../hooks/use-broadcasts";
import type { Broadcast, BroadcastStatus, FiltroDelResumen, ResumenDeDifusiones } from "../types";
import { AccesoDifusiones } from "./acceso-difusiones";
import { FilaDifusion } from "./fila-difusion";
import { dolares, entero, personas, RedzyDeDifusion, tarjeta } from "./piezas";

const NUEVA = "/difusiones/nueva";

export function BroadcastsPage() {
  return (
    <PageContainer className="space-y-4">
      <AccesoDifusiones sinPermiso={<Encabezado seccion="Difusiones" titulo="Un mensaje," resalte="muchos clientes" />}>{() => <Contenido />}</AccesoDifusiones>
    </PageContainer>
  );
}

const FILTROS: { valor: "TODAS" | BroadcastStatus; texto: string }[] = [
  { valor: "TODAS", texto: "Todas" },
  { valor: "SCHEDULED", texto: "Programadas" },
  { valor: "SENDING", texto: "Enviando" },
  { valor: "FINISHED", texto: "Terminadas" },
  { valor: "CANCELED", texto: "Canceladas" },
];

const sinTildes = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const PERIODOS = [
  { valor: "7", texto: "7 días" },
  { valor: "30", texto: "30 días" },
  { valor: "90", texto: "90 días" },
  { valor: "TODO", texto: "Todo" },
  { valor: "FECHAS", texto: "Elegir fechas" },
] as const;
type Periodo = (typeof PERIODOS)[number]["valor"];

const diaDeColombia = (instante: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date(instante));

/** El primer día de los últimos `n`, contando hoy. */
const haceDias = (n: number) => diaDeColombia(Date.now() - (n - 1) * 86_400_000);

/** Desde y hasta qué día (de Colombia) van las cifras. */
function rangoDe(periodo: Periodo, desde: string, hasta: string): FiltroDelResumen {
  if (periodo === "TODO") return { from: "2000-01-01" };
  if (periodo === "FECHAS") {
    const de = diaValido(desde) ? desde : undefined;
    const a = diaValido(hasta) ? hasta : undefined;
    return de && a && de > a ? { from: a, to: de } : { from: de ?? "2000-01-01", to: a };
  }
  return { from: haceDias(Number(periodo)) };
}

const pildora = (activa: boolean) => cn("min-h-9 rounded-full border px-3.5 text-[13px] whitespace-nowrap", activa ? "border-brand bg-brand text-brand-foreground" : "border-border bg-surface hover:bg-surface-2");

function Cifras({ resumen, cuando }: { resumen: ResumenDeDifusiones; cuando: string }) {
  const { current: c, previous: p } = resumen;
  const de100 = c.sent ? Math.round((c.replied / c.sent) * 100) : 0;
  const cifras = [
    { titulo: "Personas alcanzadas", valor: entero(c.sent), pie: p ? `antes ${entero(p.sent)} · ${cuando}` : cuando },
    { titulo: "Lo leyeron", valor: c.sent ? `${Math.round(c.readPct)} %` : "—", pie: p?.sent ? `antes ${Math.round(p.readPct)} %` : cuando },
    { titulo: "Te respondieron", valor: entero(c.replied), pie: c.sent ? `${de100} de cada 100` : cuando },
    { titulo: "Costo aproximado", valor: dolares(c.costUsd), pie: c.unpriced ? `lo cobra Meta · ${entero(c.unpriced)} sin estimado` : "lo cobra Meta, no Redzilla" },
  ];
  return (
    <section aria-label="Cifras de las difusiones" data-testid="cifras" className="grid grid-cols-2 gap-2.5 md:gap-3.5 lg:grid-cols-4">
      {cifras.map((d, i) => (
        <Card key={d.titulo} className={cn(tarjeta, "min-w-0 p-3.5 md:p-4", i === 0 && "border-0 bg-linear-to-br from-[#ee3a3f] to-[#a50f14] text-white")}>
          <p className={cn("text-[13px]", i === 0 ? "text-[#ffd9da]" : "text-muted")}>{d.titulo}</p>
          <p className="font-display text-[24px] leading-snug font-extrabold tracking-tight break-words tabular md:text-[28px]">{d.valor}</p>
          <p className={cn("text-[12px]", i === 0 ? "text-[#ffd9da]" : "text-muted")}>{d.pie}</p>
        </Card>
      ))}
    </section>
  );
}

function Sugerencia({ n }: { n: number }) {
  return (
    <section data-testid="sugerencia" className="flex flex-wrap items-center gap-4 rounded-[22px] bg-linear-to-r from-[#201417] from-45% to-[#8d1217] px-4 py-3 text-white md:flex-nowrap md:px-5">
      <RedzyDeDifusion pose={n ? "llamada" : "cartero"} />
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-base font-bold">
          {n ? `Redzy sugiere: ${personas(n)} ${n === 1 ? "espera" : "esperan"} un seguimiento` : "Redzy está al día: nadie espera seguimiento"}
        </h2>
        <p className="mt-0.5 text-[13px] text-[#f0cccc]">{n ? "Escríbeles antes de que se enfríen." : "Buen momento para contarles una novedad a tus clientes."}</p>
      </div>
      <Button variant="primary" asChild className="w-full md:w-auto">
        <Link href={n ? `${NUEVA}?seguimiento=1` : NUEVA}>Preparar el mensaje</Link>
      </Button>
    </section>
  );
}

function Contenido() {
  const { data, isPending, error, refetch, isRefetching } = useBroadcasts(true);
  const [periodo, setPeriodo] = useState<Periodo>("30");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [canalId, setCanalId] = useState("");
  const canales = canalesDeEnvio(useChannels().data);
  const rango = rangoDe(periodo, desde, hasta);
  const resumen = useResumen(true, { ...rango, ...(canalId ? { channelId: canalId } : {}) });
  const cancel = useCancelBroadcast();
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["valor"]>("TODAS");
  const [busqueda, setBusqueda] = useState("");
  // Solo se guarda cuál: el texto del diálogo se lee de la fila viva, que puede cambiar de estado mientras está abierto.
  const [aCancelarId, setACancelarId] = useState<string | null>(null);
  const viva = data?.find((b) => b.id === aCancelarId);
  const aCancelar = viva && (viva.status === "SCHEDULED" || viva.status === "SENDING") ? viva : null;
  const buscado = sinTildes(busqueda.trim());
  const desdeDia = rango.from ?? "2000-01-01";
  // Lo que aún no termina de salir se ve en cualquier periodo.
  const delPeriodo = (data ?? []).filter((b) => {
    if (canalId && b.channelId !== canalId) return false;
    if (b.status === "SCHEDULED" || b.status === "SENDING") return true;
    const dia = diaDeColombia(Date.parse(b.startedAt ?? b.createdAt));
    return dia >= desdeDia && (!rango.to || dia <= rango.to);
  });
  const ocultas = (data?.length ?? 0) - delPeriodo.length;
  const cuando = periodo === "TODO" ? "desde el comienzo" : periodo === "FECHAS" ? "en esas fechas" : `últimos ${periodo} días`;
  const verTodo = () => {
    setPeriodo("TODO");
    setCanalId("");
  };
  const visibles = delPeriodo.filter((b) => (filtro === "TODAS" || b.status === filtro) && (!buscado || sinTildes(`${b.name} ${b.body ?? ""}`).includes(buscado)));

  return (
    <>
      <Encabezado
        seccion="Difusiones"
        titulo="Un mensaje,"
        resalte="muchos clientes"
        acciones={
          <Button variant="primary" asChild>
            <Link href={NUEVA}>
              <Plus /> Nueva difusión
            </Link>
          </Button>
        }
      />

      {isPending && !error ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : error ? (
        <Aviso
          action={
            <Button size="sm" variant="secondary" loading={isRefetching} onClick={() => refetch()}>
              Intentar de nuevo
            </Button>
          }
        >
          No pudimos cargar las difusiones. {error.message}
        </Aviso>
      ) : data?.length ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Periodo de las cifras" className="flex min-w-0 gap-2 overflow-x-auto">
              {PERIODOS.map((o) => (
                <button key={o.valor} type="button" aria-pressed={periodo === o.valor} onClick={() => setPeriodo(o.valor)} className={pildora(periodo === o.valor)}>
                  {o.texto}
                </button>
              ))}
            </div>
            <Select aria-label="Filtrar por número" className="w-full md:ml-auto md:w-56" value={canalId} onChange={(e) => setCanalId(e.target.value)}>
              <option value="">Todos los números</option>
              {canales.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            {periodo === "FECHAS" ? (
              <div className="flex w-full flex-wrap items-center gap-2 text-[13px] text-muted">
                Desde <Input type="date" aria-label="Desde" className="w-44" max={hoyEnColombia()} value={desde} onChange={(e) => setDesde(e.target.value)} />
                hasta <Input type="date" aria-label="Hasta" className="w-44" max={hoyEnColombia()} value={hasta} onChange={(e) => setHasta(e.target.value)} />
              </div>
            ) : null}
          </div>
          {resumen.data?.current ? <Cifras resumen={resumen.data} cuando={cuando} /> : null}
          {resumen.data ? <Sugerencia n={resumen.data.followUp} /> : null}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <div role="group" aria-label="Filtrar por estado" className="flex min-w-0 gap-2 overflow-x-auto">
              {FILTROS.map((f) => {
                const n = f.valor === "TODAS" ? 0 : delPeriodo.filter((b) => b.status === f.valor).length;
                return (
                  <button
                    key={f.valor}
                    type="button"
                    aria-pressed={filtro === f.valor}
                    onClick={() => setFiltro(f.valor)}
                    className={cn("min-h-9 rounded-full border px-3.5 text-[13px] whitespace-nowrap", filtro === f.valor ? "border-foreground bg-foreground text-background" : "border-border bg-surface hover:bg-surface-2")}
                  >
                    {f.texto}
                    {n ? ` ${n}` : ""}
                  </button>
                );
              })}
            </div>
            <div className="relative w-full md:ml-auto md:w-64">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <Input type="search" aria-label="Buscar difusión" placeholder="Buscar por nombre o mensaje" className="pl-9" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
            </div>
          </div>
          {visibles.length ? (
            <ul aria-label="Difusiones" className="grid gap-2.5">
              {visibles.map((b) => (
                <FilaDifusion key={b.id} difusion={b} gasto={resumen.data?.costs?.[b.id]} onCancel={(b: Broadcast) => setACancelarId(b.id)} />
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl bg-surface-2 px-4 py-8 text-center text-[13px] text-muted">Ninguna difusión coincide con lo que buscas.</p>
          )}
          {ocultas > 0 ? (
            <p className="text-center text-[12.5px] text-muted">
              {ocultas === 1 ? "1 difusión queda" : `${entero(ocultas)} difusiones quedan`} fuera de este filtro.{" "}
              <button type="button" className="font-semibold text-brand underline" onClick={verTodo}>
                Ver todas
              </button>
            </p>
          ) : null}
        </>
      ) : (
        <Card className={tarjeta}>
          <EmptyState
            title="Aún no hay difusiones"
            description="Cuando crees una, aquí verás cuántos mensajes salieron, llegaron, se vieron y recibieron respuesta."
            action={
              <Button variant="primary" asChild>
                <Link href={NUEVA}>
                  <Megaphone /> Nueva difusión
                </Link>
              </Button>
            }
          />
        </Card>
      )}

      <Dialog
        open={!!aCancelar}
        onOpenChange={(abierto) => !abierto && setACancelarId(null)}
        title="¿Cancelar esta difusión?"
        description={
          aCancelar
            ? aCancelar.status === "SENDING"
              ? `«${aCancelar.name}» dejará de enviarse. Los mensajes que ya salieron no se pueden recoger; solo se detiene lo que falta.`
              : `«${aCancelar.name}» no saldrá. No se envía ningún mensaje.`
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setACancelarId(null)}>
              No, dejarla
            </Button>
            <Button variant="danger" loading={cancel.isPending} onClick={() => aCancelar && cancel.mutate(aCancelar.id, { onSettled: () => setACancelarId(null) })}>
              Sí, cancelar
            </Button>
          </>
        }
      />
    </>
  );
}
