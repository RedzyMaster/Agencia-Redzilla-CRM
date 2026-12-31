import { colapsarSeccionesDeFiltros } from "@/features/inbox/components/panel-de-filtros-base";
import { useBarra } from "./store/barra.store";
import { useVista } from "./store/vista.store";

/** Aviso interno: en la Bandeja, «Compactar» pide cerrar el menú abierto y la ficha desplegada. */
export const EVENTO_COMPACTAR_BANDEJA = "redzy:compactar-bandeja";

/**
 * Enciende o apaga el Modo Compacto: contrae (o abre) el menú lateral principal. Al encenderlo dentro de la Bandeja además contrae la columna de
 * Filtros rápidos y cierra la ficha del contacto (queda solo RedzyChats y el chat).
 */
export function aplicarModoCompacto(valor: boolean) {
  useBarra.getState().cambiar("compacto", valor);
  useVista.getState().setMenuCompacto(valor);
  // Al apagarlo, la columna de filtros vuelve a abrirse (la ficha se abre cuando la persona la pide).
  if (!valor && window.location.pathname.startsWith("/bandeja")) useVista.getState().setFiltrosContraidos(false);
  if (valor && window.location.pathname.startsWith("/bandeja")) {
    colapsarSeccionesDeFiltros();
    useVista.getState().setFiltrosContraidos(true);
    useVista.getState().setFicha(false);
    window.dispatchEvent(new Event(EVENTO_COMPACTAR_BANDEJA));
  }
}
