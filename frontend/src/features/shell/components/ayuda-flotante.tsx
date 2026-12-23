"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { useTour } from "@/features/bienvenida/store/tour.store";
import { useRedzy } from "@/features/redzy";
import { cn } from "@/lib/utils";
import { useNumeroSoporte } from "../hooks/use-numero-soporte";
import { enlaceDeAyuda } from "../soporte";

/** Imágenes de los botones (en `public/iconos/`): Redzy con el pulgar arriba, Tour con la duda y Soporte con los audífonos de WhatsApp. */
export const ICONO_REDZY = "/iconos/redzy.png";
export const ICONO_TOUR = "/iconos/tour.png";
export const ICONO_SOPORTE = "/iconos/soporte.png";

/**
 * Cómo se siente cada botón:
 *  · reposo: la imagen sola, de 58 px;
 *  · hover: crece un poco más y sale su nombre a la izquierda (sin giros ni brillos);
 *  · active (al presionar): se hunde y se encoge de golpe;
 *  · teclado: aro de enfoque visible.
 */
const BOTON =
  "group relative block size-[58px] cursor-pointer rounded-2xl drop-shadow-[0_6px_8px_rgba(0,0,0,0.3)] " +
  "transition-[transform,filter] duration-200 ease-out " +
  "hover:scale-[1.16] hover:drop-shadow-[0_8px_10px_rgba(0,0,0,0.35)] " +
  "active:scale-90 active:drop-shadow-[0_2px_3px_rgba(0,0,0,0.4)] active:duration-100 " +
  "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/60";

/** Nombre que sale a la izquierda del botón al pasar el mouse o enfocarlo. */
const Etiqueta = ({ texto }: { texto: string }) => (
  <span
    aria-hidden
    className="pointer-events-none absolute top-1/2 right-full mr-3 -translate-y-1/2 translate-x-3 scale-90 rounded-full bg-sidebar px-3.5 py-1.5 text-sm font-bold whitespace-nowrap text-white opacity-0 shadow-lg transition duration-200 ease-out group-hover:translate-x-0 group-hover:scale-100 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:scale-100 group-focus-visible:opacity-100"
  >
    {texto}
  </span>
);

const Imagen = ({ src }: { src: string }) => (
  <Image src={src} alt="" width={96} height={96} className="size-full rounded-2xl object-contain" />
);

/** Cada botón entra (y sale) con su propio retardo. Entran de abajo hacia arriba y salen al revés: primero el de arriba. */
const estilo = (entra: number, sale: number) => ({ "--retardo": `${entra}ms`, "--retardo-salida": `${sale}ms` }) as CSSProperties;

/** Alto que ocupa, desde abajo, la barra que los botones no deben tapar. */
const ALTO_A_LIBRAR = "--ayuda-alto-a-librar";
/** Ancho de la columna de botones contando su margen derecho: una barra que no llega hasta ahí no estorba. */
const ANCHO_DE_LA_COLUMNA = 82;

/**
 * `ref` para una barra pegada abajo (la caja de escribir del chat): mientras quede debajo de los botones flotantes, estos
 * suben por encima de ella y la siguen si crece (archivo pendiente, varias líneas).
 */
export function librarDeLaAyuda(barra: HTMLElement | null) {
  if (!barra) return;
  const raiz = document.documentElement;
  const medir = () => {
    const caja = barra.getBoundingClientRect();
    const debajo = caja.height > 0 && caja.right > raiz.clientWidth - ANCHO_DE_LA_COLUMNA;
    raiz.style.setProperty(ALTO_A_LIBRAR, `${debajo ? Math.round(window.innerHeight - caja.top) : 0}px`);
  };
  const observador = new ResizeObserver(medir);
  observador.observe(barra);
  window.addEventListener("resize", medir);
  return () => {
    observador.disconnect();
    window.removeEventListener("resize", medir);
    raiz.style.removeProperty(ALTO_A_LIBRAR);
  };
}

/**
 * Tres botones flotantes abajo a la derecha que salen cuando «Ayuda» está encendida en la barra de arriba:
 * Soporte (WhatsApp), Redzy (la asistente) y Tour (repite el recorrido). Solo en computador y tableta.
 * Entran uno tras otro, de abajo hacia arriba.
 */
export function AyudaFlotante({ visible, className }: { visible: boolean; className?: string }) {
  const cuenta = useActiveAccount();
  const numeroSoporte = useNumeroSoporte();
  const abrirRedzy = useRedzy((s) => s.abrir);
  const iniciarTour = useTour((s) => s.iniciar);
  const conRedzy = cuenta?.role !== "VIEWER";
  // Al apagar «Ayuda» los botones hacen la entrada al revés (se van hacia la esquina) y solo entonces se quitan.
  const [terminado, setTerminado] = useState(!visible);
  if (visible && terminado) setTerminado(false);
  if (!visible && terminado) return null;
  return (
    <div
      data-testid="ayuda-flotante"
      data-saliendo={visible ? undefined : ""}
      onAnimationEnd={(e) => {
        if (!visible && e.animationName === "ayuda-sale" && (e.target as HTMLElement).dataset.ultimo !== undefined) setTerminado(true);
      }}
      className={cn("fixed right-6 bottom-[calc(var(--ayuda-alto-a-librar,0px)+1.5rem)] z-40 hidden flex-col items-center gap-4 md:flex", className)}
    >
      {/* De arriba hacia abajo: WhatsApp, Redzy y Tour. Entran de abajo hacia arriba. */}
      <div className="ayuda-item" style={estilo(conRedzy ? 360 : 180, 0)}>
        <a href={enlaceDeAyuda(cuenta?.name, numeroSoporte)} target="_blank" rel="noopener noreferrer" aria-label="Soporte por WhatsApp" className={BOTON}>
          <Imagen src={ICONO_SOPORTE} />
          <Etiqueta texto="Soporte" />
        </a>
      </div>
      {conRedzy ? (
        <div className="ayuda-item" style={estilo(180, 140)}>
          <button type="button" onClick={abrirRedzy} aria-label="Redzy, tu asistente" data-tour="redzy" className={BOTON}>
            <Imagen src={ICONO_REDZY} />
            <Etiqueta texto="Redzy IA" />
          </button>
        </div>
      ) : null}
      <div className="ayuda-item" data-ultimo style={estilo(0, conRedzy ? 280 : 140)}>
        <button type="button" onClick={iniciarTour} aria-label="Repetir el tour" className={BOTON}>
          <Imagen src={ICONO_TOUR} />
          <Etiqueta texto="Tour" />
        </button>
      </div>
    </div>
  );
}
