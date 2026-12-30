"use client";

import { useState } from "react";
import Link from "next/link";
import { Megaphone, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Aviso, Card, Input, Skeleton } from "@/components/ui/primitives";
import { EmptyState } from "@/components/brand/brand";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { cn } from "@/lib/utils";
import { useBroadcasts, useCancelBroadcast, useResumen } from "../hooks/use-broadcasts";
import type { Broadcast, BroadcastStatus, ResumenDeDifusiones } from "../types";
import { AccesoDifusiones } from "./acceso-difusiones";
import { FilaDifusion } from "./fila-difusion";
import { dolares, entero, personas, RedzyDeDifusion, tarjeta, Titulo } from "./piezas";

const NUEVA = "/difusiones/nueva";

export function BroadcastsPage() {
  return (
    <PageContainer className="space-y-4">
      <AccesoDifusiones sinPermiso={<PageHeader title="Difusiones" description="Mensajes de plantilla a muchas personas a la vez." />}>{() => <Contenido />}</AccesoDifusiones>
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

function Cifras({ resumen }: { resumen: ResumenDeDifusiones }) {
  const { current: c, previous: p } = resumen;
  const de100 = c.sent ? Math.round((c.replied / c.sent) * 100) : 0;
  const cifras = [
    { titulo: "Personas alcanzadas", valor: entero(c.sent), pie: p ? `antes ${entero(p.sent)} · últimos 30 días` : "últimos 30 días" },
    { titulo: "Lo leyeron", valor: c.sent ? `${Math.round(c.readPct)} %` : "—", pie: p?.sent ? `antes ${Math.round(p.readPct)} %` : "últimos 30 días" },
    { titulo: "Te respondieron", valor: entero(c.replied), pie: c.sent ? `${de100} de cada 100` : "últimos 30 días" },
    { titulo: "Costo aproximado", valor: dolares(c.costUsd), pie: c.unpriced ? `lo cobra Meta · ${entero(c.unpriced)} sin estimado` : "lo cobra Meta, no Redzilla" },
  ];
  return (
    <section aria-label="Cifras de 30 días" data-testid="cifras" className="grid grid-cols-2 gap-2.5 md:gap-3.5 lg:grid-cols-4">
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
      <RedzyDeDifusion pose="llamada" />
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-base font-bold">
          Redzy sugiere: {personas(n)} {n === 1 ? "espera" : "esperan"} un seguimiento
        </h2>
        <p className="mt-0.5 text-[13px] text-[#f0cccc]">Escríbeles antes de que se enfríen.</p>
      </div>
      <Button variant="primary" asChild className="w-full md:w-auto">
        <Link href={`${NUEVA}?seguimiento=1`}>Preparar el mensaje</Link>
      </Button>
    </section>
  );
}

function Contenido() {
  const { data, isPending, error, refetch, isRefetching } = useBroadcasts(true);
  const resumen = useResumen(true);
  const cancel = useCancelBroadcast();
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["valor"]>("TODAS");
  const [busqueda, setBusqueda] = useState("");
  // Solo se guarda cuál: el texto del diálogo se lee de la fila viva, que puede cambiar de estado mientras está abierto.
  const [aCancelarId, setACancelarId] = useState<string | null>(null);
  const viva = data?.find((b) => b.id === aCancelarId);
  const aCancelar = viva && (viva.status === "SCHEDULED" || viva.status === "SENDING") ? viva : null;
  const buscado = sinTildes(busqueda.trim());
  const visibles = (data ?? []).filter((b) => (filtro === "TODAS" || b.status === filtro) && (!buscado || sinTildes(`${b.name} ${b.body ?? ""}`).includes(buscado)));

  return (
    <>
      <Titulo
        inicio="Un mensaje,"
        rojo="muchos clientes"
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
          {resumen.data?.current ? <Cifras resumen={resumen.data} /> : null}
          {resumen.data?.followUp ? <Sugerencia n={resumen.data.followUp} /> : null}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <div role="group" aria-label="Filtrar por estado" className="flex min-w-0 gap-2 overflow-x-auto">
              {FILTROS.map((f) => {
                const n = f.valor === "TODAS" ? 0 : data.filter((b) => b.status === f.valor).length;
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
                <FilaDifusion key={b.id} difusion={b} onCancel={(b: Broadcast) => setACancelarId(b.id)} />
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl bg-surface-2 px-4 py-8 text-center text-[13px] text-muted">Ninguna difusión coincide con lo que buscas.</p>
          )}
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
