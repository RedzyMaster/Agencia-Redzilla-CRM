"use client";

import { useSyncExternalStore } from "react";

/**
 * Un solo reloj compartido por toda la lista: avanza cada 30 segundos (solo mientras haya filas mirándolo) para que
 * «hace 5 min» se actualice sin que cada fila tenga su propio temporizador.
 */
const oyentes = new Set<() => void>();
let ahora = Date.now();
let temporizador: ReturnType<typeof setInterval> | undefined;

function suscribir(avisar: () => void) {
  oyentes.add(avisar);
  if (!temporizador) {
    ahora = Date.now();
    temporizador = setInterval(() => {
      ahora = Date.now();
      oyentes.forEach((o) => o());
    }, 30_000);
  }
  return () => {
    oyentes.delete(avisar);
    if (oyentes.size === 0 && temporizador) {
      clearInterval(temporizador);
      temporizador = undefined;
    }
  };
}

export function useReloj(): number {
  return useSyncExternalStore(suscribir, () => ahora, () => ahora);
}
