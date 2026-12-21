import { colapsarSeccionesDeFiltros } from "@/features/inbox/components/panel-de-filtros-base";
import { useBarra } from "./store/barra.store";
import { useVista } from "./store/vista.store";

/** Aviso interno: en la Bandeja, «Compactar» pide cerrar el menú abierto y la ficha desplegada. */
export const EVENTO_COMPACTAR_BANDEJA = "redzy:compactar-bandeja";

/**
 * Enciende o apaga el Modo Compacto: contrae (o abre) el menú lateral principal. Al encenderlo dentro de la Bandeja además deja abiertas solo
 * «Atención» y «Etiquetas» en los filtros y cierra la ficha del contacto.
 */
export function aplicarModoCompacto(valor: boolean) {
  useBarra.getState().cambiar("compacto", valor);
  useVista.getState().setMenuCompacto(valor);
  if (valor && window.location.pathname.startsWith("/bandeja")) {
    colapsarSeccionesDeFiltros();
    useVista.getState().setFicha(false);
    window.dispatchEvent(new Event(EVENTO_COMPACTAR_BANDEJA));
  }
}
