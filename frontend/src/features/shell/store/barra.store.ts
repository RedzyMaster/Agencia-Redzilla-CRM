import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Interruptores de la barra de arriba. Se guardan en este navegador. */
export type FuncionDeBarra = "notificaciones" | "compacto" | "ayuda";

interface BarraState {
  activas: Record<FuncionDeBarra, boolean>;
  cambiar: (id: FuncionDeBarra, valor: boolean) => void;
}

export const useBarra = create<BarraState>()(
  persist(
    (set) => ({
      // De fábrica solo las notificaciones entran encendidas. «Compactar» y «Ayuda» (los botones flotantes Soporte, Redzy y Tour) entran apagadas,
      // y se apagan de nuevo cada vez que se inicia sesión.
      activas: { notificaciones: true, compacto: false, ayuda: false },
      cambiar: (id, valor) => set((s) => ({ activas: { ...s.activas, [id]: valor } })),
    }),
    {
      name: "redzy.barra",
      version: 3,
      // Versión 3: «Compactar» y «Ayuda» pasan a entrar apagadas.
      migrate: (guardado) => {
        const estado = guardado as { activas?: Record<string, boolean> };
        return { ...estado, activas: { notificaciones: true, ...estado.activas, compacto: false, ayuda: false } };
      },
    },
  ),
);
