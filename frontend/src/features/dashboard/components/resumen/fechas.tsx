"use client";

import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { HojaInferior } from "@/components/ui/hoja-inferior";
import { Popover } from "@/components/ui/overlays";
import { useMediaQuery } from "@/lib/use-media";
import { cn } from "@/lib/utils";
import type { Fechas } from "../../api/analytics.service";

export interface Eleccion {
  /** Nombre del atajo; vacío si las fechas se eligieron a mano. */
  nombre: string;
  /** Sin fechas, el servidor usa los últimos 7 días. */
  fechas: Fechas;
}

export const SIETE_DIAS: Eleccion = { nombre: "7 días", fechas: {} };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fecha = (s: string) => new Date(`${s}T00:00:00`);
export const corta = (s: string) => fecha(s).toLocaleDateString("es-CO", { day: "numeric", month: "short" }).replace(" de ", " ").replace(".", "");
export const rangoEnTexto = (desde: string, hasta: string) => (desde === hasta ? corta(desde) : `${corta(desde)} – ${corta(hasta)}`);

function atajos(hoy = new Date()): Eleccion[] {
  const [a, m, d] = [hoy.getFullYear(), hoy.getMonth(), hoy.getDate()];
  const entre = (nombre: string, desde: Date, hasta = hoy): Eleccion => ({ nombre, fechas: { desde: iso(desde), hasta: iso(hasta) } });
  return [
    entre("Hoy", hoy),
    entre("Ayer", new Date(a, m, d - 1), new Date(a, m, d - 1)),
    SIETE_DIAS,
    entre("30 días", new Date(a, m, d - 29)),
    entre("Este mes", new Date(a, m, 1)),
    entre("Mes pasado", new Date(a, m - 1, 1), new Date(a, m, 0)),
  ];
}

function Calendario({ actual, inicial, elegir }: { actual: string; inicial: { desde: string; hasta: string }; elegir: (e: Eleccion) => void }) {
  const hoy = iso(new Date());
  const [desde, setDesde] = useState(inicial.desde);
  const [hasta, setHasta] = useState<string | null>(inicial.hasta);
  const [mes, setMes] = useState(() => new Date(fecha(inicial.hasta).getFullYear(), fecha(inicial.hasta).getMonth(), 1));
  const [y, m] = [mes.getFullYear(), mes.getMonth()];
  const hueco = (mes.getDay() + 6) % 7;
  const dias = Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => iso(new Date(y, m, i + 1)));
  const fin = hasta ?? desde;
  const nombreDelMes = mes.toLocaleDateString("es-CO", { month: "long", year: "numeric" });
  // El servidor no acepta más de un año.
  const largo = hasta !== null && (fecha(hasta).getTime() - fecha(desde).getTime()) / 86_400_000 > 365;
  const tocar = (d: string) => {
    if (hasta !== null || d < desde) {
      setDesde(d);
      setHasta(null);
    } else setHasta(d);
  };
  const mover = "grid size-11 place-items-center rounded-full border border-border hover:bg-surface-2";

  return (
    <div className="flex flex-col md:flex-row">
      <div className="grid grid-cols-3 gap-1.5 bg-surface-2 p-3 md:flex md:w-36 md:flex-col md:gap-0.5">
        {atajos().map((a) => (
          <button key={a.nombre} type="button" aria-pressed={a.nombre === actual} onClick={() => elegir(a)} className={cn("min-h-11 rounded-lg px-3 text-center text-sm font-semibold md:text-left", a.nombre === actual ? "bg-foreground text-surface" : "bg-surface md:bg-transparent md:hover:bg-surface")}>
            {a.nombre}
          </button>
        ))}
      </div>
      <div className="p-3 md:w-80">
        <div className="mb-2 flex items-center justify-between">
          <button type="button" className={mover} aria-label="Mes anterior" onClick={() => setMes(new Date(y, m - 1, 1))}>
            <ChevronLeft className="size-4" />
          </button>
          <b className="font-display text-[15px] first-letter:uppercase">{nombreDelMes}</b>
          <button type="button" className={mover} aria-label="Mes siguiente" onClick={() => setMes(new Date(y, m + 1, 1))}>
            <ChevronRight className="size-4" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-y-0.5">
          {["lu", "ma", "mi", "ju", "vi", "sá", "do"].map((d) => (
            <span key={d} className="py-1 text-center text-[11px] font-semibold text-muted">
              {d}
            </span>
          ))}
          {Array.from({ length: hueco }, (_, i) => (
            <span key={`h${i}`} />
          ))}
          {dias.map((d, i) => {
            const punta = d === desde || d === fin;
            return (
              <button
                key={d}
                type="button"
                disabled={d > hoy}
                aria-label={corta(d)}
                aria-pressed={punta}
                onClick={() => tocar(d)}
                className={cn("min-h-11 text-sm disabled:text-muted/40", punta ? "bg-brand font-bold text-white" : d > desde && d < fin ? "bg-brand-soft" : "enabled:hover:bg-surface-2", d === desde && "rounded-l-xl", d === fin && "rounded-r-xl")}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
          <span className="text-[12.5px] text-muted">{largo ? "Elige como máximo un año" : hasta ? rangoEnTexto(desde, hasta) : "Elige el último día"}</span>
          <Button variant="primary" className="h-11" disabled={!hasta || largo} onClick={() => elegir({ nombre: "", fechas: { desde, hasta: hasta! } })}>
            Aplicar
          </Button>
        </div>
      </div>
    </div>
  );
}

/** El botón de fechas del Resumen: atajos y calendario. En el celular sube desde abajo. */
export function FiltroDeFechas({ eleccion, periodo, onCambio }: { eleccion: Eleccion; periodo?: { desde: string; hasta: string }; onCambio: (e: Eleccion) => void }) {
  const [abierto, setAbierto] = useState(false);
  const escritorio = useMediaQuery("(min-width: 768px)");
  const hoy = iso(new Date());
  const inicial = { desde: eleccion.fechas.desde ?? periodo?.desde ?? hoy, hasta: eleccion.fechas.hasta ?? periodo?.hasta ?? hoy };
  const calendario = (
    <Calendario
      actual={eleccion.nombre}
      inicial={inicial}
      elegir={(e) => {
        onCambio(e);
        setAbierto(false);
      }}
    />
  );
  const boton = (
    <button type="button" data-testid="filtro-fechas" onClick={escritorio ? undefined : () => setAbierto(true)} className="flex min-h-14 w-full items-center justify-between gap-4 rounded-2xl border border-border bg-surface px-4 py-1.5 text-left shadow-card md:w-auto">
      <span>
        <span className="block text-[11px] font-semibold tracking-wider text-muted uppercase">{eleccion.nombre || "Fechas elegidas"}</span>
        <span className="block font-display text-[15px] font-extrabold">{periodo ? rangoEnTexto(periodo.desde, periodo.hasta) : "…"}</span>
      </span>
      <ChevronDown className="size-4 text-brand" />
    </button>
  );
  if (escritorio)
    return (
      <Popover open={abierto} onOpenChange={setAbierto} trigger={boton} label="Elegir fechas" align="end" className="w-auto overflow-hidden rounded-2xl p-0">
        {calendario}
      </Popover>
    );
  return (
    <>
      {boton}
      <HojaInferior open={abierto} onOpenChange={setAbierto} title="Elegir fechas" sinRelleno>
        {calendario}
      </HojaInferior>
    </>
  );
}
