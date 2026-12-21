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
      // Modo compacto encendido por defecto: el menú lateral principal entra contraído (da sitio a la Bandeja).
      // «Ayuda» (los botones flotantes Soporte, Redzy y Tour) entra encendida; quien la apaga no los ve.
      activas: { notificaciones: true, compacto: true, ayuda: true },
      cambiar: (id, valor) => set((s) => ({ activas: { ...s.activas, [id]: valor } })),
    }),
    {
      name: "redzy.barra",
      // Versión 1: el modo compacto pasó a ser el de fábrica; quien lo tenía apagado de antes entra con el nuevo (si lo apaga, se respeta).
      version: 2,
      // Versión 2: aparece «Ayuda» (los botones flotantes), encendida de fábrica.
      migrate: (guardado, version) => {
        const estado = guardado as { activas?: Record<string, boolean> };
        const base = version < 1 ? { ...estado, activas: { notificaciones: true, ...estado.activas, compacto: true } } : estado;
        return version < 2 ? { ...base, activas: { ...base.activas, ayuda: true } } : base;
      },
    },
  ),
);
