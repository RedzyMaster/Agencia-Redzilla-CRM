"use client";

import { ChevronDown } from "lucide-react";
import { Popover } from "@/components/ui/overlays";
import { cn } from "@/lib/utils";
import type { FiltrosDeInforme, OpcionesDeInforme } from "../../api/analytics.service";

interface Filtro {
  clave: keyof FiltrosDeInforme;
  nombre: string;
  todos: string;
  opciones: { id: string; nombre: string }[];
  /** Solo se puede elegir una. */
  una?: boolean;
}

export function listaDeFiltros(o: OpcionesDeInforme | undefined, asesor: boolean): Filtro[] {
  const filtros: Filtro[] = [
    { clave: "asesor", nombre: "Asesor", todos: "Todos", opciones: [...(o?.asesores ?? []), { id: "sin", nombre: "Sin asignar (solo IA)" }] },
    { clave: "canal", nombre: "Canal", todos: "Todos", opciones: o?.canales ?? [] },
    { clave: "etiqueta", nombre: "Etiqueta", todos: "Todas", opciones: o?.etiquetas ?? [] },
    { clave: "origen", nombre: "Origen", todos: "Todos", opciones: [{ id: "ANUNCIO", nombre: "Desde anuncios" }, { id: "DIRECTO", nombre: "Escribió directo" }] },
    { clave: "pais", nombre: "País", todos: "Todos", opciones: [...(o?.paises ?? []), "Sin país"].map((p) => ({ id: p, nombre: p })) },
    { clave: "cliente", nombre: "Cliente", todos: "Nuevos y antiguos", una: true, opciones: [{ id: "NUEVO", nombre: "Nuevos" }, { id: "ANTIGUO", nombre: "Antiguos" }] },
    { clave: "estado", nombre: "Estado", todos: "Todos", opciones: [{ id: "BOT", nombre: "Con la IA" }, { id: "OPEN", nombre: "Abiertos" }, { id: "RESOLVED", nombre: "Resueltos" }] },
  ];
  // El asesor ya ve solo lo suyo.
  return asesor ? filtros.slice(1) : filtros;
}

/** Todos los nombres elegidos en un filtro: el PDF tiene que decir cuáles fueron. */
export const nombresElegidos = (f: Filtro, valores: string[]) => valores.map((v) => f.opciones.find((o) => o.id === v)?.nombre ?? v).join(", ");

/** Lo elegido, para el botón: con más de dos, solo cuántos. */
export const elegido = (f: Filtro, valores: string[] | undefined) => (valores?.length ? (valores.length > 2 ? `${valores.length} elegidos` : nombresElegidos(f, valores)) : f.todos);

export function Filtros({ filtros, valor, onCambio }: { filtros: Filtro[]; valor: FiltrosDeInforme; onCambio: (v: FiltrosDeInforme) => void }) {
  const hay = Object.values(valor).some((v) => v?.length);
  return (
    <div data-testid="filtros" className="flex items-center gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible">
      <b className="hidden shrink-0 text-[13px] md:block">Filtrar:</b>
      {filtros.map((f) => {
        const marcadas = valor[f.clave] ?? [];
        const marcar = (id: string) => {
          const resto = marcadas.filter((x) => x !== id);
          onCambio({ ...valor, [f.clave]: marcadas.includes(id) ? resto : f.una ? [id] : [...resto, id] });
        };
        return (
          <Popover
            key={f.clave}
            label={f.nombre}
            className="max-h-[60vh] w-64 overflow-y-auto rounded-2xl p-2"
            trigger={
              <button type="button" data-testid={`filtro-${f.clave}`} className={cn("flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-3 py-1 text-left", marcadas.length ? "border-brand bg-brand-soft" : "border-border bg-surface")}>
                <span>
                  <span className="block text-[10.5px] font-medium tracking-wider text-muted uppercase">{f.nombre}</span>
                  <span className="block max-w-40 truncate text-[13px] font-semibold">{elegido(f, marcadas)}</span>
                </span>
                <ChevronDown className="size-3.5 text-muted" />
              </button>
            }
          >
            {f.opciones.length ? (
              f.opciones.map((o) => (
                <label key={o.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-sm font-medium hover:bg-surface-2">
                  <input type="checkbox" className="size-4 accent-[var(--color-brand)]" checked={marcadas.includes(o.id)} onChange={() => marcar(o.id)} />
                  <span className="min-w-0 flex-1 truncate">{o.nombre}</span>
                </label>
              ))
            ) : (
              <p className="p-2 text-sm text-muted">No hay opciones todavía.</p>
            )}
          </Popover>
        );
      })}
      {hay ? (
        <button type="button" className="min-h-11 shrink-0 px-1 text-[13px] font-semibold text-brand" onClick={() => onCambio({})}>
          Limpiar filtros
        </button>
      ) : null}
    </div>
  );
}
