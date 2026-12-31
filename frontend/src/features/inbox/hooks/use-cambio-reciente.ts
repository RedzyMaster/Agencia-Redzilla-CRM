"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Es `true` durante `ms` después de que `valor` cambia (no al montar): sirve para animar solo el momento del cambio
 * (la estrella que se marca, el bot que se enciende) y no cada vez que la fila aparece en pantalla.
 */
export function useCambioReciente(valor: unknown, ms = 700): boolean {
  const anterior = useRef(valor);
  const [reciente, setReciente] = useState(false);
  useEffect(() => {
    if (Object.is(anterior.current, valor)) return;
    anterior.current = valor;
    setReciente(true);
    const t = setTimeout(() => setReciente(false), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return reciente;
}
