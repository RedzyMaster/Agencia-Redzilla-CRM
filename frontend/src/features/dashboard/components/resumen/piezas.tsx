"use client";

import Image from "next/image";
import Link from "next/link";
import { type ReactNode } from "react";
import { Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export type Pose = "surf" | "malabares" | "reloj" | "pesca" | "telescopio" | "orquesta" | "planta" | "avion" | "enredo" | "flotador";

/** Dos poses traen más margen transparente que las demás: se amplían para que todos se vean del mismo tamaño. */
const AMPLIAR: Partial<Record<Pose, string>> = { surf: "scale-[1.19]", reloj: "scale-[1.11]" };

/** La pose es decoración: el texto de al lado ya lo dice todo. */
export function Redzy({ pose, grande, className }: { pose: Pose; grande?: boolean; className?: string }) {
  return (
    <Image
      src={`/redzy/resumen/${pose}.webp`}
      alt=""
      data-testid={`redzy-${pose}`}
      width={grande ? 170 : 100}
      height={grande ? 170 : 100}
      unoptimized
      className={cn("shrink-0 object-contain", grande ? "size-[104px] md:size-[170px]" : "size-[84px] md:size-[100px]", AMPLIAR[pose], className)}
    />
  );
}

export function Panel({ testId, titulo, detalle, pose, className, children }: { testId: string; titulo: string; detalle?: string; pose?: Pose; className?: string; children: ReactNode }) {
  return (
    <Card data-testid={testId} className={cn(tarjeta, "flex min-w-0 flex-col", className)}>
      <header className="flex min-h-[104px] items-center gap-3 pt-2.5 pr-2.5 pl-4 md:min-h-[120px] md:pt-3 md:pr-4 md:pl-[22px]">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base leading-tight font-extrabold tracking-tight md:text-lg">{titulo}</h2>
          {detalle ? <p className="mt-0.5 text-[13px] text-muted">{detalle}</p> : null}
        </div>
        {pose ? <Redzy pose={pose} /> : null}
      </header>
      <div className="flex flex-1 flex-col px-4 pt-2 pb-[18px] md:px-[22px] md:pb-[22px]">{children}</div>
    </Card>
  );
}

/** La tarjeta de la maqueta: esquinas amplias y sombra suave. */
export const tarjeta = "rounded-[22px] !shadow-[0_14px_34px_-28px_#0007]";
/** La etiqueta pequeña: gris, verde o roja. */
export const chip = (bien?: boolean) => cn("rounded-full px-2.5 py-[3px] text-xs font-semibold whitespace-nowrap", bien === undefined ? "bg-surface-2 text-muted" : bien ? "bg-success/10 text-success" : "bg-danger/10 text-danger");

export const fila = "flex min-h-11 items-center justify-between gap-3 border-t border-border py-1.5 text-sm first:border-t-0";
export const enlace = "inline-flex min-h-11 shrink-0 items-center font-semibold text-brand";
export const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

export interface Dato {
  titulo: string;
  valor: ReactNode;
  pie?: string;
  bien?: boolean;
  href: string;
  /** Los valores de cada barra del rango, para la línea pequeña. */
  linea?: number[];
}

function Linea({ v, className }: { v: number[]; className: string }) {
  const max = Math.max(...v);
  const min = Math.min(...v);
  const puntos = v.map((x, i) => `${(i / (v.length - 1)) * 100},${22 - ((x - min) / (max - min || 1)) * 18}`).join(" ");
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden className={cn("hidden h-6 w-[76px] min-w-0 md:block", className)}>
      <polyline points={puntos} fill="none" stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Las cifras de arriba de cada pestaña. La primera va en rojo. */
export function Cifras({ datos, testId, className }: { datos: Dato[]; testId?: string; className?: string }) {
  return (
    <section data-testid={testId} aria-label="Cifras" className={cn("grid grid-cols-2 gap-2.5 md:gap-[18px] lg:grid-cols-4", className)}>
      {datos.map((d, i) => (
        <Link key={d.titulo} href={d.href} className="min-w-0">
          <Card className={cn(tarjeta, "flex h-full flex-col gap-1 p-3.5 md:px-5 md:py-[18px]", i === 0 && "border-0 bg-linear-to-br from-[#f0353a] to-[#a80d13] text-white")}>
            <p className={cn("text-[13px] font-medium", i === 0 ? "text-white" : "text-muted")}>{d.titulo}</p>
            <p className="font-display text-[28px] leading-[1.15] font-extrabold tracking-[-0.035em] tabular md:text-4xl">{d.valor}</p>
            <div className="flex min-h-[26px] items-center justify-between gap-2">
              {d.pie ? (
                <span className={cn(chip(d.bien), i === 0 && "bg-white", i === 0 && d.bien === undefined && "text-[#a80d13]")}>{d.pie}</span>
              ) : (
                <span />
              )}
              {d.linea && d.linea.length > 1 ? <Linea v={d.linea} className={i === 0 ? "text-white" : "text-brand"} /> : null}
            </div>
          </Card>
        </Link>
      ))}
    </section>
  );
}
