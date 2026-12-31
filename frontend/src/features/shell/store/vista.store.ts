"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * Cómo prefiere ver la persona la Bandeja. `null` significa «sin elegir»: la ficha arranca cerrada y el menú
 * lo decide la pantalla según su ancho (completo solo en pantallas amplias). Se guarda en este navegador (para que no parpadee al
 * cargar) y `VistaSync` lo lleva al servidor, por persona y cuenta, para que la acompañe a otro equipo.
 */
export const FONDOS = [
  { id: "defecto", nombre: "Por Defecto" },
  { id: "liso", nombre: "Liso" },
  { id: "puntos", nombre: "Puntos" },
  { id: "beige", nombre: "Beige" },
  { id: "marca", nombre: "Color Marca" },
  { id: "ondas", nombre: "Ondas" },
] as const;
/** «propio» es la imagen que sube la persona y «color» un color liso que ella elige (se guardan solo en este navegador). */
export type FondoChat = (typeof FONDOS)[number]["id"] | "propio" | "color";

/** Color de los mensajes que envía el equipo: el verde suave de fábrica o el color de la marca. */
export type ColorDeMensajes = "suave" | "marca";

export const COLOR_DE_FONDO_VALIDO = /^#[0-9a-f]{6}$/i;


interface VistaState {
  /** La columna de filtros de la bandeja está contraída (solo en este navegador). */
  filtrosContraidos: boolean;
  setFiltrosContraidos: (contraidos: boolean) => void;
  /** El orden que la persona le dio a sus etiquetas (ids; solo en este navegador). Lo que no está en la lista va después, como siempre. */
  ordenEtiquetas: string[];
  setOrdenEtiquetas: (ids: string[]) => void;
  /** Fondo detrás de los mensajes del chat (solo en este navegador). */
  fondo: FondoChat;
  setFondo: (fondo: FondoChat) => void;
  /** Color de los mensajes enviados (solo en este navegador). */
  colorDeMensajes: ColorDeMensajes;
  setColorDeMensajes: (color: ColorDeMensajes) => void;
  /** Qué notas se ven dentro del chat: las internas del equipo y las del sistema (solo en este navegador). */
  verNotas: boolean;
  verNotasDelSistema: boolean;
  setVerNotas: (ver: boolean) => void;
  setVerNotasDelSistema: (ver: boolean) => void;
  /** Color liso elegido por la persona (#RRGGBB) para el fondo «color». */
  fondoColor: string;
  setFondoColor: (color: string) => void;
  /** Imagen propia como fondo (data URL reducida); `null` si no hay. */
  fondoPropio: string | null;
  setFondoPropio: (imagen: string | null) => void;
  /** Cuánto se oscurece (+) o aclara (−) la imagen propia, de -70 a 70. */
  fondoBrillo: number;
  setFondoBrillo: (valor: number) => void;
  /** ¿Dejó la persona abierta la ficha del contacto? `null` = nunca la tocó (entra cerrada). Se guarda en este navegador. */
  ficha: boolean | null;
  /** Menú lateral de solo íconos. */
  menuCompacto: boolean | null;
  setFicha: (abierta: boolean) => void;
  setMenuCompacto: (compacto: boolean) => void;
}

const elegirGuardado = (s: VistaState) => ({ filtrosContraidos: s.filtrosContraidos, ordenEtiquetas: s.ordenEtiquetas, menuCompacto: s.menuCompacto, ficha: s.ficha, fondo: s.fondo, colorDeMensajes: s.colorDeMensajes, fondoPropio: s.fondoPropio, fondoColor: s.fondoColor, fondoBrillo: s.fondoBrillo });

export const useVista = create<VistaState>()(
  persist(
    (set) => ({
      filtrosContraidos: false,
      setFiltrosContraidos: (filtrosContraidos) => set({ filtrosContraidos }),
      ordenEtiquetas: [],
      setOrdenEtiquetas: (ordenEtiquetas) => set({ ordenEtiquetas }),
      fondo: "defecto",
      setFondo: (fondo) => set({ fondo }),
      colorDeMensajes: "suave",
      setColorDeMensajes: (colorDeMensajes) => set({ colorDeMensajes }),
      fondoBrillo: 0,
      // Las notas arrancan ocultas: se ven solo si la persona las activa.
      verNotas: false,
      verNotasDelSistema: false,
      setVerNotas: (verNotas) => set({ verNotas }),
      setVerNotasDelSistema: (verNotasDelSistema) => set({ verNotasDelSistema }),
      setFondoBrillo: (valor) => set({ fondoBrillo: Math.max(-70, Math.min(70, Math.round(valor))) }),
      fondoColor: "#fef3c7",
      setFondoColor: (color) => set(COLOR_DE_FONDO_VALIDO.test(color) ? { fondoColor: color.toLowerCase(), fondo: "color" } : {}),
      fondoPropio: null,
      setFondoPropio: (fondoPropio) => set((s) => ({ fondoPropio, fondo: fondoPropio ? "propio" : s.fondo === "propio" ? "puntos" : s.fondo })),
      ficha: null,
      menuCompacto: null,
      setFicha: (ficha) => set({ ficha }),
      setMenuCompacto: (menuCompacto) => set({ menuCompacto }),
    }),
    {
      name: "redzy.vista",
      // Versión 1: el fondo por defecto pasó de «Puntos» a «Beige». Quien tenía «Puntos» (el de antes) pasa a beige; si lo vuelve a elegir, se respeta.
      version: 3,
      migrate: (guardado, version) => {
        const estado = guardado as ReturnType<typeof elegirGuardado>;
        // Versión 1: «Puntos» pasó a «Beige» de fábrica. Versión 2: se quitaron «Cuadrícula» y «Diagonales»; quien las tenía pasa a «Beige».
        const fondo = estado.fondo as string;
        // Versión 3: se quitó «Verde Suave» (quien lo tenía pasa a «Beige») y el fondo de fábrica pasó a ser «Por Defecto».
        if (fondo === "verde") return { ...estado, fondo: "beige" as const };
        if ((version < 1 && fondo === "puntos") || fondo === "cuadricula" || fondo === "diagonales") return { ...estado, fondo: "beige" as const };
        return estado;
      },
      partialize: elegirGuardado,
      // Las notas siempre arrancan ocultas: verlas dura mientras la persona tenga abierta la bandeja (lo que se guardó de antes se ignora).
      merge: (guardado, actual) => ({ ...actual, ...(guardado as object), verNotas: false, verNotasDelSistema: false }),
    },
  ),
);
