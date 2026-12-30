"use client";

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { tarjeta } from "@/features/dashboard/components/resumen/piezas";
import { cn } from "@/lib/utils";

export const entero = (n: number) => new Intl.NumberFormat("es-CO").format(n);
export const personas = (n: number) => `${entero(n)} ${n === 1 ? "persona" : "personas"}`;
/** El costo lo cobra Meta en dólares. Un valor unitario muy pequeño se muestra con todos sus decimales. */
export const dolares = (n: number, decimales = 2) => `US$ ${new Intl.NumberFormat("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: decimales }).format(n)}`;

export { tarjeta };

export type PoseDeDifusion = "llamada" | "meta" | "globos" | "lista" | "cartero";

/** Las poses ya existentes de Redzy. Es decoración: el texto de al lado ya lo dice todo. */
export function RedzyDeDifusion({ pose, className }: { pose: PoseDeDifusion; className?: string }) {
  return <Image src={`/redzy/informes/${pose}.webp`} alt="" data-testid={`redzy-${pose}`} width={104} height={104} unoptimized className={cn("size-[76px] shrink-0 object-contain md:size-[96px]", className)} />;
}

/** Título de dos colores con la línea pequeña arriba («cuenta · Difusiones» o el camino de vuelta). */
export function Titulo({ inicio, rojo, volver, despues, acciones }: { inicio: string; rojo: string; volver?: string; despues?: string; acciones?: ReactNode }) {
  const cuenta = useActiveAccount()?.name;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-1 text-[11.5px] font-semibold tracking-wider text-muted uppercase">
          {volver ? (
            <Link href={volver} className="inline-flex min-h-8 items-center hover:text-brand">
              <ChevronLeft className="size-3.5" aria-hidden /> Difusiones
            </Link>
          ) : (
            `${cuenta ?? ""} · Difusiones`
          )}
          {despues ? <span>· {despues}</span> : null}
        </p>
        <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight break-words md:text-3xl">
          {inicio} <span className="text-brand">{rojo}</span>
        </h1>
      </div>
      {acciones ? <div className="flex flex-wrap items-center gap-2">{acciones}</div> : null}
    </div>
  );
}

/** Un bloque de la maqueta: cuadro negro con su letra, título y, a la derecha, la aclaración. */
export function Bloque({ letra, titulo, aparte, testId, children }: { letra?: string; titulo: string; aparte?: ReactNode; testId?: string; children: ReactNode }) {
  return (
    <Card data-testid={testId} className={cn(tarjeta, "min-w-0 p-3.5 md:p-5")}>
      <header className="mb-3 flex items-center gap-2.5">
        {letra ? (
          <span aria-hidden className="grid size-[26px] shrink-0 place-items-center rounded-lg bg-foreground text-[12px] font-bold text-background">
            {letra}
          </span>
        ) : null}
        <h2 className="font-display text-[15px] font-bold">{titulo}</h2>
        {aparte ? <span className="ml-auto text-right text-[12px] font-semibold text-muted">{aparte}</span> : null}
      </header>
      {children}
    </Card>
  );
}

/** Una de las opciones grandes (dibujo, nombre y para qué sirve). */
export function Elegir({ activa, dibujo, nombre, detalle, disabled, onClick }: { activa: boolean; dibujo?: string; nombre: string; detalle?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      disabled={disabled}
      onClick={onClick}
      className={cn("min-w-0 rounded-2xl border-[1.5px] p-2.5 text-center transition disabled:opacity-60 md:p-3.5", activa ? "border-brand bg-brand-soft/50 ring-2 ring-brand/20" : "border-border bg-surface hover:border-brand/40")}
    >
      {dibujo ? (
        <span aria-hidden className="mb-1 block text-2xl">
          {dibujo}
        </span>
      ) : null}
      <span className="block text-[13px] font-bold break-words md:text-sm">{nombre}</span>
      {detalle ? <span className="mt-0.5 block text-[12px] break-words text-muted">{detalle}</span> : null}
    </button>
  );
}

export const linea = "flex items-center justify-between gap-3 border-t border-border py-2.5 text-sm first:border-t-0";
