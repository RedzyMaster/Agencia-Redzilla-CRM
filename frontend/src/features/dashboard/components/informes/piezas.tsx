"use client";

import Image from "next/image";
import { type ReactNode } from "react";
import { Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { corta } from "../resumen/fechas";
import { chip, tarjeta } from "../resumen/piezas";

export type PoseDeInforme = "torre" | "meta" | "mapa" | "cartero" | "trofeo" | "carpeta" | "inventor" | "bombero" | "globos" | "llamada" | "lista";

export const ROJO = "#e52228";
export const NARANJA = "#f59e0b";
export const VERDE = "#16a34a";
/** El color oscuro de las gráficas: se aclara en el tema oscuro para que se siga viendo. */
export const TINTA = "var(--color-foreground)";
/** Un color por persona del equipo, en el orden del podio. */
export const DE_PERSONA = [ROJO, TINTA, NARANJA, "#2563eb", "#7c3aed", "#0d9488"];

export const num = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("es-CO"));
export const pct = (n: number | null | undefined) => (n == null ? "—" : `${n} %`);
export const tiempo = (min: number | null | undefined) => (min == null ? "—" : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`);
export const de100 = (parte: number, todo: number) => (todo ? Math.round((parte / todo) * 100) : 0);
export const iniciales = (nombre: string) =>
  nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

export function RedzyDeInforme({ pose, className }: { pose: PoseDeInforme; className?: string }) {
  return <Image src={`/redzy/informes/${pose}.webp`} alt="" data-testid={`redzy-${pose}`} width={96} height={96} unoptimized className={cn("size-[76px] shrink-0 object-contain md:size-[92px]", className)} />;
}

export function Bloque({ titulo, detalle, pose, testId, className, children }: { titulo: string; detalle?: string; pose?: PoseDeInforme; testId?: string; className?: string; children: ReactNode }) {
  return (
    <Card data-testid={testId} className={cn(tarjeta, "flex min-w-0 flex-col p-4 md:p-5", className)}>
      <header className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base leading-tight font-extrabold tracking-tight md:text-lg">{titulo}</h2>
          {detalle ? <p className="mt-0.5 text-[13px] text-muted">{detalle}</p> : null}
        </div>
        {pose ? <RedzyDeInforme pose={pose} className="-mt-2 -mr-1.5 -mb-2.5" /> : null}
      </header>
      {children}
    </Card>
  );
}

function Linea({ v, className }: { v: number[]; className: string }) {
  const max = Math.max(...v);
  const min = Math.min(...v);
  const puntos = v.map((x, i) => `${(i / (v.length - 1)) * 100},${22 - ((x - min) / (max - min || 1)) * 20}`).join(" ");
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden className={cn("hidden h-6 w-[76px] min-w-0 md:block", className)}>
      <polyline points={puntos} fill="none" stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export interface Kpi {
  titulo: string;
  valor: string;
  cambio?: string;
  bien?: boolean;
  pie?: string;
  linea?: (number | null)[];
}

export function Kpis({ datos }: { datos: Kpi[] }) {
  return (
    <section aria-label="Cifras" data-testid="cifras" className="grid grid-cols-2 gap-2.5 md:gap-4 lg:grid-cols-4">
      {datos.map((d, i) => {
        const puntos = d.linea?.filter((v): v is number => v != null) ?? [];
        return (
          <Card key={d.titulo} className={cn(tarjeta, "flex min-w-0 flex-col p-3.5 md:p-4", i === 0 && "border-0 bg-linear-to-br from-[#f0333a] to-[#a70f14] text-white")}>
            <p className={cn("text-[13px]", i === 0 ? "text-[#ffd9da]" : "text-muted")}>{d.titulo}</p>
            <p className="font-display text-[26px] leading-[1.25] font-extrabold tracking-[-0.03em] tabular md:text-[32px]">{d.valor}</p>
            <div className="flex min-h-[26px] items-center justify-between gap-1.5">
              {d.cambio ? <span className={cn(chip(d.bien), "whitespace-normal", i === 0 && "bg-white", i === 0 && d.bien === undefined && "text-[#a80d13]")}>{d.cambio}</span> : <span />}
              {puntos.length > 1 ? <Linea v={puntos} className={i === 0 ? "text-white" : "text-brand"} /> : null}
            </div>
            {d.pie ? <p className={cn("mt-1.5 text-xs", i === 0 ? "text-[#ffd9da]" : "text-muted")}>{d.pie}</p> : null}
          </Card>
        );
      })}
    </section>
  );
}

export function Vacio({ children }: { children: ReactNode }) {
  return <p className="py-3 text-sm text-muted">{children}</p>;
}

export function Nota({ children }: { children: ReactNode }) {
  return <p className="mt-3.5 border-t border-border pt-3 text-[13px] text-muted">{children}</p>;
}

/** Barras horizontales con la cifra y su parte. */
export function Barras({ filas, vacio = "Todavía no hay datos en estas fechas." }: { filas: { nombre: string; n: number | string; parte: number; color?: string }[]; vacio?: string }) {
  if (!filas.length) return <Vacio>{vacio}</Vacio>;
  return (
    <ul className="space-y-3">
      {filas.map((f) => (
        <li key={f.nombre}>
          <div className="mb-1 flex justify-between gap-2 text-[13px]">
            <span className="min-w-0 truncate">{f.nombre}</span>
            <b className="shrink-0 tabular">
              {f.n} {typeof f.n === "number" ? <span className="font-normal text-muted">{f.parte} %</span> : null}
            </b>
          </div>
          <div className="h-[9px] overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, f.parte)}%`, background: f.color ?? ROJO }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export const barrasDe = (lista: { nombre: string; n: number }[], total = lista.reduce((s, x) => s + x.n, 0)) => lista.map((x) => ({ ...x, parte: de100(x.n, total) }));

/** Columnas apiladas por día o semana. */
export function Columnas({ datos, series, alto = 160 }: { datos: { cubo: string; valores: number[] }[]; series: { nombre: string; color: string }[]; alto?: number }) {
  const max = Math.max(1, ...datos.map((d) => d.valores.reduce((s, v) => s + v, 0)));
  const cada = Math.max(1, Math.ceil(datos.length / 14));
  return (
    <figure>
      <div className="flex items-end gap-[3px] md:gap-1.5" style={{ height: alto }} role="img" aria-label={series.map((s, i) => `${s.nombre}: ${datos.reduce((t, d) => t + d.valores[i], 0)}`).join(", ")}>
        {datos.map((d) => (
          <div key={d.cubo} title={`${corta(d.cubo)}: ${d.valores.map((v, i) => `${series[i].nombre} ${v}`).join(", ")}`} className="flex h-full min-w-0 flex-1 flex-col-reverse items-center gap-0.5">
            {d.valores.map((v, i) => (v ? <span key={i} className="w-full max-w-6 rounded-[5px]" style={{ height: `${(v / max) * 96}%`, background: series[i].color }} /> : null))}
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[3px] md:gap-1.5" aria-hidden>
        {datos.map((d, i) => (
          <span key={d.cubo} className="min-w-0 flex-1 text-center text-[11px] whitespace-nowrap text-muted">
            {i % cada === 0 ? Number(d.cubo.slice(8)) : ""}
          </span>
        ))}
      </div>
      {series.length > 1 ? (
        <figcaption className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          {series.map((s) => (
            <span key={s.nombre} className="flex items-center gap-1.5">
              <i className="size-[9px] rounded-[3px]" style={{ background: s.color }} />
              {s.nombre}
            </span>
          ))}
        </figcaption>
      ) : null}
    </figure>
  );
}

/** Una sola barra partida en partes, con las cifras debajo. */
export function Partida({ partes }: { partes: { nombre: string; n: number; color: string }[] }) {
  return (
    <>
      <div className="mt-1.5 mb-3.5 flex h-4 gap-[3px] overflow-hidden rounded-full bg-surface-2">
        {partes.map((p) => (p.n ? <span key={p.nombre} style={{ flex: p.n, background: p.color }} /> : null))}
      </div>
      <dl className="grid grid-cols-3 gap-2">
        {partes.map((p) => (
          <div key={p.nombre} className="flex flex-col-reverse justify-end">
            <dt className="text-xs text-muted">{p.nombre}</dt>
            <dd className="font-display text-2xl font-extrabold tabular">
              <i className="mr-1.5 inline-block size-[9px] rounded-[3px]" style={{ background: p.color }} />
              {p.n}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export function Calor({ columnas, filas }: { columnas: string[]; filas: { nombre: string; valores: number[] }[] }) {
  const max = Math.max(1, ...filas.flatMap((f) => f.valores));
  return (
    <div className="grid items-center gap-1" style={{ gridTemplateColumns: `minmax(32px,auto) repeat(${columnas.length},1fr)` }}>
      <span />
      {columnas.map((c) => (
        <span key={c} className="truncate text-center text-[11px] text-muted">
          {c}
        </span>
      ))}
      {filas.map((f) => (
        <div key={f.nombre} className="contents">
          <span className="max-w-16 truncate text-[11px] text-muted">{f.nombre}</span>
          {f.valores.map((v, i) => (
            <span key={columnas[i]} title={`${f.nombre}, ${columnas[i]}: ${v}`} className="h-6 rounded-md" style={{ background: `rgba(229,34,40,${Math.max(0.06, v / max)})` }} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function Tabla({ titulos, filas, vacio }: { titulos: string[]; filas: { clave: string; celdas: ReactNode[] }[]; vacio?: string }) {
  if (!filas.length) return <Vacio>{vacio ?? "Todavía no hay datos en estas fechas."}</Vacio>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13.5px]">
        <thead>
          <tr>
            {titulos.map((t, i) => (
              <th key={i} className="px-1.5 pb-2 text-left text-xs font-medium whitespace-nowrap text-muted">
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.clave} className="border-t border-border">
              {f.celdas.map((c, i) => (
                <td key={i} className="px-1.5 py-2.5 align-middle whitespace-nowrap">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
