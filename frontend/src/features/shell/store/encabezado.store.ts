import { create } from "zustand";

/** Lo que una parte de la página le presta al encabezado: dónde pintar, qué Redzy mostrar y la pestaña para la barra de arriba. */
type Estado = {
  cuerpo: HTMLElement | null;
  accion: HTMLElement | null;
  imagen: { src: string; ocultarEnCelular: boolean } | null;
  miga: string | null;
};

export const useEncabezado = create<Estado>(() => ({ cuerpo: null, accion: null, imagen: null, miga: null }));
export const ponerCuerpo = (cuerpo: HTMLElement | null) => useEncabezado.setState({ cuerpo });
export const ponerAccion = (accion: HTMLElement | null) => useEncabezado.setState({ accion });
