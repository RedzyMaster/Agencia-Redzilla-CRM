"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { useEffect, type ComponentProps, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { cn } from "@/lib/utils";
import { ponerAccion, ponerCuerpo, useEncabezado } from "../store/encabezado.store";

/** El Redzy de cada sección cuando la página no pone otro. */
const REDZY: Record<string, string> = {
  Resumen: "resumen/surf",
  Contactos: "atiende",
  "Embudo de ventas": "informes/torre",
  Seguimientos: "informes/lista",
  Difusiones: "informes/cartero",
  Automatizaciones: "resumen/orquesta",
  Secuencias: "resumen/avion",
  Redzy: "trabaja",
  Informes: "resumen/telescopio",
  Perfil: "saluda",
  "Suscripción": "informes/trofeo",
  "Centro de ayuda": "informes/inventor",
  Ficha: "atiende",
  Resultado: "celebra",
  Crear: "informes/cartero",
};

/**
 * Así empieza toda página del CRM (menos la Bandeja, que tiene el suyo): un bloque oscuro con Redzy, el título grande con la
 * última parte en rojo y los botones a la derecha. Lo que la página quiera contar ahí dentro lo manda con `EnEncabezado`.
 */
export function Encabezado({ seccion, titulo, resalte, detalle, volver, acciones, imagen, miga, plataforma, bajo, className }: {
  seccion: string;
  titulo: string;
  resalte: string;
  /** Una línea de ayuda, solo si enseña algo que el título no dice. */
  detalle?: ReactNode;
  volver?: { href: string; nombre: string };
  acciones?: ReactNode;
  imagen?: string;
  /** La pestaña abierta, que la barra de arriba muestra junto a la sección. */
  miga?: string;
  /** Las pantallas del equipo de Redzy no son de ninguna cuenta. */
  plataforma?: boolean;
  /** Para las pantallas que necesitan todo el alto (el tablero del embudo). */
  bajo?: boolean;
  className?: string;
}) {
  const cuenta = useActiveAccount()?.name;
  const de = plataforma ? "Plataforma" : cuenta;
  const prestada = useEncabezado((s) => s.imagen);
  const src = prestada?.src ?? imagen ?? `/redzy/${REDZY[seccion] ?? "trabaja"}.webp`;
  useEffect(() => {
    useEncabezado.setState({ miga: miga ?? null });
    return () => useEncabezado.setState({ miga: null });
  }, [miga]);
  return (
    // `dark`: lo que va dentro (botones, filtros) toma los colores pensados para un fondo oscuro, también con el tema claro.
    <header data-testid="encabezado" className={cn("dark", FONDO_DEL_HEROE, "flex flex-wrap items-center gap-x-4 gap-y-3 p-4 md:gap-x-6 md:px-8", bajo ? "md:py-2" : "md:py-5", className)}>
      <Image
        src={src}
        alt=""
        data-testid={`redzy-${src.split("/").pop()?.replace(".webp", "")}`}
        width={132}
        height={132}
        unoptimized
        className={cn("size-16 shrink-0 object-contain drop-shadow-xl", volver || bajo ? "max-md:hidden md:size-16" : "md:size-[132px]", prestada?.ocultarEnCelular && "max-md:hidden")}
      />
      <div className="min-w-0 flex-1 basis-48">
        {volver ? (
          <p className="flex flex-wrap items-center gap-x-1 text-[11.5px] font-semibold tracking-wider break-words text-white/70 uppercase">
            <Link href={volver.href} className="-my-3.5 inline-flex min-h-11 items-center hover:text-white">
              <ChevronLeft className="size-3.5" aria-hidden /> {volver.nombre}
            </Link>
            <span>· {seccion}</span>
          </p>
        ) : null}
        <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight break-words md:text-4xl md:leading-tight">
          {/* La sección no se ve (la dice la barra de arriba), pero los lectores de pantalla la leen. */}
          {volver ? null : <span className="sr-only">{de ? `${de} · ${seccion}` : seccion} </span>}
          {titulo} <span className="text-[color-mix(in_oklab,var(--brand)_75%,white)]">{resalte}</span>
        </h1>
        {detalle ? <p className="mt-1 max-w-3xl text-sm text-white/80">{detalle}</p> : null}
        <div ref={ponerCuerpo} className="empty:hidden" />
      </div>
      <div className="flex flex-wrap items-center gap-2 has-[>div:only-child:empty]:hidden max-md:w-full">
        {acciones}
        <div ref={ponerAccion} className="contents" />
      </div>
    </header>
  );
}

/** El último trozo de un nombre propio va en rojo; si es una sola palabra, va entero. */
export function partirNombre(nombre: string) {
  const palabras = nombre.trim().split(/\s+/);
  const resalte = palabras.pop() ?? "";
  return { titulo: palabras.join(" "), resalte };
}

/** El fondo del bloque oscuro: el mismo en todas las páginas. */
export const FONDO_DEL_HEROE = "rounded-[22px] border-0 bg-linear-115 from-[#1c1c20] via-[#2a1113] to-[#8f1116] text-white";

/**
 * Lo que una parte de la página cuenta dentro del encabezado: su frase bajo el título, su botón a la derecha y, si quiere,
 * su propio Redzy. Así cada página tiene un solo bloque oscuro.
 */
export function EnEncabezado({ imagen, ocultarImagenEnCelular = false, accion, className, children, ...resto }: ComponentProps<"div"> & { imagen?: string; ocultarImagenEnCelular?: boolean; accion?: ReactNode }) {
  const cuerpo = useEncabezado((s) => s.cuerpo);
  const huecoDeAccion = useEncabezado((s) => s.accion);
  useEffect(() => {
    if (!imagen) return;
    useEncabezado.setState({ imagen: { src: imagen, ocultarEnCelular: ocultarImagenEnCelular } });
    return () => useEncabezado.setState({ imagen: null });
  }, [imagen, ocultarImagenEnCelular]);
  return (
    <>
      {cuerpo ? createPortal(<div className={cn("mt-2", className)} {...resto}>{children}</div>, cuerpo) : null}
      {accion && huecoDeAccion ? createPortal(<div className={cn("max-md:w-full", className)}>{accion}</div>, huecoDeAccion) : null}
    </>
  );
}

/** El botón rojo grande que va dentro del bloque oscuro. */
export const BOTON_DEL_HEROE = "h-12 w-full px-7 text-base font-bold md:w-auto";
