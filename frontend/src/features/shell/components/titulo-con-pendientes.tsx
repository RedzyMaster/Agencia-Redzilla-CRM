"use client";

import { useEffect } from "react";
import { useMenu } from "../hooks/use-menu";

/** «(2) » al principio del título: lo que dejó puesto este componente, para poder quitarlo o cambiarlo. */
const PREFIJO = /^\(\d+\+?\)\s/;

/**
 * Pone el número de chats pendientes antes del nombre en la pestaña del navegador: «(2) Redzy · CRM omnicanal».
 * Es el mismo número del globito rojo de la Bandeja (sin responder; para un asesor, sus chats) y se mantiene al día con
 * los avisos en vivo. Al cambiar de página Next reescribe el título: se vuelve a poner el número. Con cero, no se ve nada.
 */
export function TituloConPendientes() {
  const { badges } = useMenu();
  const pendientes = badges.inbox;

  useEffect(() => {
    const prefijo = pendientes > 0 ? `(${pendientes > 99 ? "99+" : pendientes}) ` : "";
    const aplicar = () => {
      const nuevo = prefijo + document.title.replace(PREFIJO, "");
      if (document.title !== nuevo) document.title = nuevo;
    };
    aplicar();
    // Next cambia el texto o reemplaza la etiqueta <title> entera: se vigila toda la cabecera.
    const observador = new MutationObserver(aplicar);
    observador.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => {
      observador.disconnect();
      document.title = document.title.replace(PREFIJO, "");
    };
  }, [pendientes]);

  return null;
}
