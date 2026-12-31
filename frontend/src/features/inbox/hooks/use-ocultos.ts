"use client";

import { create } from "zustand";

/** Chats que ya se quitaron de la lista pero cuyo borrado definitivo espera unos segundos por si se pulsa «Deshacer». */
interface Ocultos {
  ids: ReadonlySet<string>;
  ocultar: (id: string) => void;
  mostrar: (id: string) => void;
}

export const useOcultos = create<Ocultos>((set) => ({
  ids: new Set(),
  ocultar: (id) => set((s) => ({ ids: new Set(s.ids).add(id) })),
  mostrar: (id) =>
    set((s) => {
      const siguientes = new Set(s.ids);
      siguientes.delete(id);
      return { ids: siguientes };
    }),
}));
