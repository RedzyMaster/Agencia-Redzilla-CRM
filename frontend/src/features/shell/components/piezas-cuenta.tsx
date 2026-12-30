"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Piezas que comparten Perfil, Suscripción y Centro de ayuda. */

const PANTALLAS = [
  { href: "/perfil", nombre: "Perfil" },
  { href: "/suscripcion", nombre: "Suscripción" },
  { href: "/ayuda", nombre: "Centro de ayuda" },
];

/** Las tres pantallas de la cuenta, para pasar de una a otra sin abrir el menú. */
export function PestanasDeCuenta() {
  const ruta = usePathname();
  return (
    <nav aria-label="Tu cuenta" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-surface p-1">
      {PANTALLAS.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={ruta === p.href ? "page" : undefined}
          className={cn("flex min-h-11 shrink-0 items-center rounded-full px-3 text-[13px] font-semibold sm:px-5", ruta === p.href ? "bg-foreground text-background" : "text-muted hover:text-foreground")}
        >
          {p.nombre}
        </Link>
      ))}
    </nav>
  );
}

/** Título de la pantalla: la sección en letra pequeña y una frase con la última parte en rojo. La sección va dentro del h1 para los lectores de pantalla. */
export function Titulo({ sobre, titulo, resalte }: { sobre: ReactNode; titulo: string; resalte: string }) {
  return (
    <h1 className="min-w-0 font-display text-3xl font-extrabold tracking-tight break-words">
      <span className="block font-sans text-[11px] font-bold tracking-widest text-muted uppercase">{sobre}</span>
      {titulo} <span className="text-brand">{resalte}</span>
    </h1>
  );
}

/** El bloque oscuro de arriba, con un Redzy. En el celular el botón baja a su propia línea. */
export function Heroe({ imagen, children, accion, className }: { imagen: string; children: ReactNode; accion?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-4 rounded-3xl bg-[linear-gradient(100deg,#201417_45%,#8d1217)] p-4 text-white sm:flex-nowrap sm:px-6 sm:py-5", className)}>
      <Image src={imagen} alt="" width={128} height={128} unoptimized className="size-20 shrink-0 object-contain sm:size-32" />
      <div className="min-w-0 flex-1 basis-40">{children}</div>
      {accion ? <div className="w-full shrink-0 sm:w-auto">{accion}</div> : null}
    </div>
  );
}

/** El botón rojo grande que va dentro del bloque oscuro. */
export const BOTON_DEL_HEROE = "h-12 w-full px-7 text-base font-bold sm:w-auto";

export function Dato({ titulo, valor, detalle, destacado }: { titulo: string; valor: ReactNode; detalle: ReactNode; destacado?: boolean }) {
  return (
    <div className={cn("min-w-0 rounded-3xl border p-5", destacado ? "border-transparent bg-[linear-gradient(135deg,#ee3a3f,#a50f14)] text-white" : "border-border bg-surface shadow-card")}>
      <p className={cn("text-[13px]", destacado ? "text-white/80" : "text-muted")}>{titulo}</p>
      <p className="my-0.5 text-3xl font-extrabold break-words">{valor}</p>
      <p className={cn("text-[13px]", destacado ? "text-white/80" : "text-muted")}>{detalle}</p>
    </div>
  );
}

const CAJA_DEL_ICONO = "grid size-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand [&_svg]:size-5";

/** Encabezado de una tarjeta: icono, título y de qué trata. */
export function Cabecera({ icono, titulo, detalle, id }: { icono: ReactNode; titulo: ReactNode; detalle?: ReactNode; id?: string }) {
  return (
    <div className="flex items-center gap-3 px-5 pt-5">
      <span className={CAJA_DEL_ICONO} aria-hidden>
        {icono}
      </span>
      <div className="min-w-0">
        <h2 id={id} className="text-base font-bold">{titulo}</h2>
        {detalle ? <p className="text-[13px] text-muted">{detalle}</p> : null}
      </div>
    </div>
  );
}

/** Fila de una lista: icono, qué es y, a la derecha, su botón o su estado. */
export function Fila({ icono, titulo, estado, children, como: Etiqueta = "div" }: { icono: ReactNode; titulo: ReactNode; estado?: ReactNode; children?: ReactNode; como?: "div" | "li" }) {
  return (
    <Etiqueta className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3">
      <div className="flex min-w-0 flex-1 basis-48 items-center gap-3">
        <span className={CAJA_DEL_ICONO}>{icono}</span>
        <div className="min-w-0">
          <p className="text-sm font-semibold">{titulo}</p>
          {estado ? <p className="text-[13px] break-words text-muted">{estado}</p> : null}
        </div>
      </div>
      {children}
    </Etiqueta>
  );
}
