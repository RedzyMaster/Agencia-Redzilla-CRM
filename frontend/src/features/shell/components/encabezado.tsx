"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { cn } from "@/lib/utils";

const SOBRE = "text-[11.5px] font-semibold tracking-wider break-words text-muted uppercase";

/**
 * Así empieza toda página del CRM (menos la Bandeja, que tiene el suyo): arriba, en letra pequeña, la cuenta y la sección;
 * el título grande con la última parte en rojo; y los botones a la derecha. Las pestañas de la página van justo debajo.
 * La sección va dentro del h1 para que los lectores de pantalla la digan; con `volver`, ese lugar lo toma el camino de vuelta.
 */
export function Encabezado({ seccion, titulo, resalte, detalle, volver, acciones, plataforma, className }: {
  seccion: string;
  titulo: string;
  resalte: string;
  /** Una línea de ayuda, solo si enseña algo que el título no dice. */
  detalle?: ReactNode;
  volver?: { href: string; nombre: string };
  acciones?: ReactNode;
  /** Las pantallas del equipo de Redzy no son de ninguna cuenta. */
  plataforma?: boolean;
  className?: string;
}) {
  const cuenta = useActiveAccount()?.name;
  const de = plataforma ? "Plataforma" : cuenta;
  return (
    <header data-testid="encabezado" className={cn("flex flex-wrap items-center justify-between gap-3", className)}>
      <div className="min-w-0 max-w-full">
        {volver ? (
          <p className={cn(SOBRE, "flex flex-wrap items-center gap-x-1")}>
            <Link href={volver.href} className="-my-3.5 inline-flex min-h-11 items-center hover:text-brand">
              <ChevronLeft className="size-3.5" aria-hidden /> {volver.nombre}
            </Link>
            <span>· {seccion}</span>
          </p>
        ) : null}
        <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight break-words md:text-4xl md:leading-tight">
          {volver ? null : <span className={cn(SOBRE, "block font-sans leading-normal")}>{de ? `${de} · ${seccion}` : seccion}</span>}
          {titulo} <span className="text-brand">{resalte}</span>
        </h1>
        {detalle ? <p className="mt-1 max-w-3xl text-sm text-muted">{detalle}</p> : null}
      </div>
      {acciones ? <div className="flex flex-wrap items-center gap-2 max-md:w-full">{acciones}</div> : null}
    </header>
  );
}

/** El último trozo de un nombre propio va en rojo; si es una sola palabra, va entero. */
export function partirNombre(nombre: string) {
  const palabras = nombre.trim().split(/\s+/);
  const resalte = palabras.pop() ?? "";
  return { titulo: palabras.join(" "), resalte };
}

/** El fondo del bloque oscuro: el mismo en todas las páginas que lo llevan. */
export const FONDO_DEL_HEROE = "rounded-[22px] border-0 bg-linear-115 from-[#1c1c20] via-[#2a1113] to-[#8f1116] text-white";

/** El bloque oscuro: el texto a la izquierda y Redzy a la derecha. En el celular el botón baja a su propia línea, a todo el ancho. */
export function Heroe({ imagen, children, accion, className, ocultarImagenEnCelular, ...resto }: ComponentProps<"div"> & { imagen: string; accion?: ReactNode; ocultarImagenEnCelular?: boolean }) {
  return (
    <div className={cn(FONDO_DEL_HEROE, "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-4 p-[18px] md:px-8 md:py-[26px]", className)} {...resto}>
      <div className="min-w-0">{children}</div>
      <Image src={imagen} alt="" width={150} height={150} unoptimized className={cn("size-20 object-contain drop-shadow-xl md:size-[150px]", accion && "md:row-span-2", ocultarImagenEnCelular && "max-md:hidden")} />
      {accion ? <div className="max-md:col-span-2">{accion}</div> : null}
    </div>
  );
}

/** El botón rojo grande que va dentro del bloque oscuro. */
export const BOTON_DEL_HEROE = "h-12 w-full px-7 text-base font-bold md:w-auto";
