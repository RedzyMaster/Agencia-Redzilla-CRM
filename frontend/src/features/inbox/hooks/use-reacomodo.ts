"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

const sinMovimiento = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Anima la lista de chats cuando cambia su orden: los que se mueven se deslizan a su nuevo sitio (con un pequeño rebote si
 * suben) y el chat que llega de nuevo entra deslizándose desde arriba con un destello suave. Cada fila lleva
 * `data-fila-id`. `clave` es la vista o la búsqueda: al cambiarla todo es nuevo y no se anima. Lo que se añade al final
 * al «Cargar más» tampoco.
 */
export function useReacomodo(contenedor: RefObject<HTMLElement | null>, ids: string[], clave: string) {
  const previo = useRef<{ clave: string; tops: Map<string, number>; ultimo: number } | null>(null);
  // La vista o la búsqueda anterior, aunque la lista se haya vaciado un momento mientras llegaba la nueva.
  const claveAnterior = useRef<string | null>(null);
  const firma = ids.join("|");

  useLayoutEffect(() => {
    const cont = contenedor.current;
    if (!cont) return;
    const filas = Array.from(cont.querySelectorAll<HTMLElement>("[data-fila-id]"));
    const tops = new Map(filas.map((el) => [el.dataset.filaId!, el.offsetTop]));
    const antes = previo.current;
    if (antes && antes.clave === clave && !sinMovimiento()) {
      filas.forEach((el, indice) => {
        const id = el.dataset.filaId!;
        const topAntes = antes.tops.get(id);
        if (topAntes === undefined) {
          // Nueva: solo si entra por arriba o en medio, no al final de la lista (eso es «Cargar más»).
          if (indice < antes.ultimo) entrar(el);
          return;
        }
        const delta = topAntes - el.offsetTop;
        if (Math.abs(delta) > 1) mover(el, delta);
      });
    }
    else if (filas.length && claveAnterior.current !== null && claveAnterior.current !== clave && !sinMovimiento()) {
      // Cambió el filtro: los chats que siguen en la lista se deslizan a su nuevo sitio y los demás entran en cascada.
      filas.forEach((el, indice) => {
        const topAntes = antes?.tops.get(el.dataset.filaId!);
        if (topAntes !== undefined) {
          const delta = topAntes - el.offsetTop;
          if (Math.abs(delta) > 1) mover(el, delta);
        } else if (indice < 8) {
          cascada(el, indice);
        }
      });
    }
    if (filas.length) claveAnterior.current = clave;
    previo.current = filas.length ? { clave, tops, ultimo: filas.length } : null;
  }, [contenedor, firma, clave]);
}

function mover(el: HTMLElement, delta: number) {
  const sube = delta > 0;
  el.animate([{ transform: `translateY(${delta}px)` }, { transform: "none" }], {
    duration: sube ? 480 : 320,
    easing: sube ? "cubic-bezier(0.3, 1.35, 0.5, 1)" : "cubic-bezier(0.2, 0.8, 0.3, 1)",
  });
}

function cascada(el: HTMLElement, indice: number) {
  el.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: indice * 28, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)", fill: "backwards" });
}

function entrar(el: HTMLElement) {
  el.animate([{ opacity: 0, transform: "translateY(-18px)" }, { opacity: 1, transform: "none" }], { duration: 400, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" });
  el.animate([{ backgroundColor: "color-mix(in oklab, var(--brand) 16%, transparent)" }, { backgroundColor: "transparent" }], { duration: 1400, easing: "ease-out" });
}

/** Encoge la fila y la desliza hacia un lado antes de que salga de la lista; devuelve cuando termina. */
export function animarSalida(el: HTMLElement | null): Promise<void> {
  if (!el || sinMovimiento()) return Promise.resolve();
  const alto = el.getBoundingClientRect().height;
  el.style.overflow = "hidden";
  const a = el.animate(
    [
      { height: `${alto}px`, opacity: 1, transform: "none" },
      { height: `${alto}px`, opacity: 0, transform: "translateX(-32px)", offset: 0.55 },
      { height: "0px", opacity: 0, transform: "translateX(-32px)" },
    ],
    { duration: 320, easing: "ease-in", fill: "forwards" },
  );
  return a.finished.then(() => undefined, () => undefined);
}
