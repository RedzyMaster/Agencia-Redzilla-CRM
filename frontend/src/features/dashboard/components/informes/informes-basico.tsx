"use client";

import { Download } from "lucide-react";
import { useCallback, useState, type KeyboardEvent } from "react";
import { PageContainer } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/primitives";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { cn } from "@/lib/utils";
import type { FiltrosDeInforme, Informe } from "../../api/analytics.service";
import { useInforme, useOpcionesDeInforme } from "../../hooks/use-analytics";
import { FiltroDeFechas, type Eleccion } from "../resumen/fechas";
import { VistaDelPdf } from "./exportar";
import { nombresElegidos, Filtros, listaDeFiltros } from "./filtros";
import { Clientes, Equipo, General, IaYRedzy, Mensajes, Respuestas, Seguimiento } from "./pestanas";
import { de100, tiempo } from "./piezas";

/** Sin fechas, el servidor usa los últimos 30 días. */
const TREINTA: Eleccion = { nombre: "30 días", fechas: {} };

function pestanasDe(i: Informe) {
  const [primero] = i.equipo.personas;
  return [
    { id: "general", nombre: "General", dato: `${i.general.conversaciones.valor} conversaciones` },
    { id: "respuestas", nombre: "Respuestas", dato: `${tiempo(i.respuestas.mediana)} en contestar` },
    { id: "clientes", nombre: "Clientes", dato: `${i.clientes.nuevos} nuevos` },
    { id: "mensajes", nombre: "Mensajes", dato: i.mensajes.entregados ? `${de100(i.mensajes.leidos, i.mensajes.entregados)} % leídos` : `${i.mensajes.recibidos} recibidos` },
    { id: "equipo", nombre: "Equipo", dato: primero?.contestadas ? `${primero.nombre.split(" ")[0]} va de primero` : "Quién respondió más" },
    ...(i.ia ? [{ id: "ia", nombre: "IA y Redzy", dato: `${i.ia.quien.ia} sin una persona` }] : []),
    { id: "seguimiento", nombre: "Seguimiento", dato: i.seguimiento.analizados ? `${i.seguimiento.porEscribir} por escribir` : "La IA lee cada noche" },
  ];
}

export function InformesBasico() {
  const cuenta = useActiveAccount();
  const asesor = cuenta?.role === "ADVISOR";
  const [eleccion, setEleccion] = useState<Eleccion>(TREINTA);
  const [filtros, setFiltros] = useState<FiltrosDeInforme>({});
  const [pestana, setPestana] = useState("general");
  const [exportando, setExportando] = useState(false);
  const cerrar = useCallback(() => setExportando(false), []);
  const { data: opciones } = useOpcionesDeInforme();
  const { data: i, isPlaceholderData, isError, refetch } = useInforme(eleccion.fechas, filtros);
  const lista = listaDeFiltros(opciones, asesor);
  const puestos = lista.filter((f) => filtros[f.clave]?.length).map((f) => `${f.nombre}: ${nombresElegidos(f, filtros[f.clave] as string[])}`);
  const pestanas = i ? pestanasDe(i) : [];
  const activa = pestanas.some((p) => p.id === pestana) ? pestana : "general";

  const mover = (e: KeyboardEvent<HTMLDivElement>) => {
    const paso = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!paso) return;
    const n = (pestanas.findIndex((p) => p.id === activa) + paso + pestanas.length) % pestanas.length;
    setPestana(pestanas[n].id);
    (e.currentTarget.children[n] as HTMLElement).focus();
  };

  return (
    <PageContainer className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11.5px] font-semibold tracking-wider text-muted uppercase">{cuenta?.name} · Informes</p>
          <h1 className="font-display text-[26px] leading-tight font-extrabold tracking-[-0.035em] md:text-[34px]">
            Tus resultados<span className="text-brand">, listos para mostrar</span>
          </h1>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2.5 md:w-auto">
          <FiltroDeFechas eleccion={eleccion} periodo={i?.periodo} onCambio={setEleccion} />
          <Button variant="primary" className="h-14 w-full rounded-2xl md:w-auto" disabled={!i || isPlaceholderData} onClick={() => setExportando(true)}>
            <Download className="size-4" /> Exportar informe
          </Button>
        </div>
      </header>

      <Filtros filtros={lista} valor={filtros} onCambio={setFiltros} />

      {!i ? (
        isError ? (
          <div className="rounded-2xl border border-border p-6 text-center">
            <p className="mb-3">No pudimos cargar el informe.</p>
            <Button variant="secondary" onClick={() => void refetch()}>
              Volver a intentar
            </Button>
          </div>
        ) : (
          <Skeleton className="h-96 rounded-2xl" />
        )
      ) : (
        <>
          <div role="tablist" aria-label="Secciones del informe" onKeyDown={mover} className="flex gap-6 overflow-x-auto border-b border-border">
            {pestanas.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                id={`tab-${p.id}`}
                aria-selected={p.id === activa}
                aria-controls="panel-informe"
                tabIndex={p.id === activa ? 0 : -1}
                onClick={() => setPestana(p.id)}
                className={cn("shrink-0 border-b-4 px-0.5 pt-1.5 pb-2.5 text-left whitespace-nowrap", p.id === activa ? "border-brand" : "border-transparent")}
              >
                <b className={cn("block font-display text-[19px] font-extrabold", p.id === activa ? "text-foreground" : "text-muted/70")}>{p.nombre}</b>
                <span className={cn("block text-xs", p.id === activa ? "text-brand" : "text-muted")}>{p.dato}</span>
              </button>
            ))}
          </div>
          <div id="panel-informe" role="tabpanel" aria-labelledby={`tab-${activa}`} aria-busy={isPlaceholderData} className={cn("space-y-4 transition-opacity", isPlaceholderData && "opacity-60")}>
            {activa === "general" ? <General i={i} verEsperando="/bandeja" /> : null}
            {activa === "respuestas" ? <Respuestas i={i} /> : null}
            {activa === "clientes" ? <Clientes i={i} /> : null}
            {activa === "mensajes" ? <Mensajes i={i} /> : null}
            {activa === "equipo" ? <Equipo i={i} /> : null}
            {activa === "ia" && i.ia ? <IaYRedzy i={i} /> : null}
            {activa === "seguimiento" ? <Seguimiento i={i} /> : null}
          </div>
          {exportando ? <VistaDelPdf i={i} cuenta={cuenta?.name ?? ""} filtros={puestos.join(" · ") || "ninguno (toda la cuenta)"} cerrar={cerrar} /> : null}
        </>
      )}
    </PageContainer>
  );
}
