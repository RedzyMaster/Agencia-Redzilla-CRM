"use client";

import { Check } from "lucide-react";
import { useVista, type ColorDeMensajes } from "@/features/shell/store/vista.store";
import { cn } from "@/lib/utils";

export const NOMBRE_DEL_COLOR: Record<ColorDeMensajes, string> = { suave: "Por defecto", marca: "Color de la marca" };
const COLORES: { id: ColorDeMensajes; detalle: string; burbuja: string }[] = [
  { id: "suave", detalle: "Verde suave del sistema", burbuja: "bg-(--burbuja-enviada) text-foreground" },
  { id: "marca", detalle: "El color de tu empresa", burbuja: "bg-brand text-brand-foreground" },
];

/** De qué color se ven los mensajes que envía el equipo. Cambia al instante y solo para quien lo elige. */
export function ColorDeLosMensajes() {
  const elegido = useVista((s) => s.colorDeMensajes);
  const elegir = useVista((s) => s.setColorDeMensajes);
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Color de los mensajes" className="grid grid-cols-2 gap-2.5">
        {COLORES.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={elegido === c.id}
            onClick={() => elegir(c.id)}
            className={cn("relative cursor-pointer rounded-xl border p-2 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand", elegido === c.id ? "border-brand ring-1 ring-brand" : "border-border hover:border-border-input")}
          >
            <span aria-hidden className="flex flex-col gap-1.5 rounded-lg bg-[#ebe4da] p-2.5 text-[11px] leading-none dark:bg-chat-bg">
              <span className="self-start rounded-md bg-bubble-in px-2 py-1.5 shadow-card">Hola</span>
              <span className={cn("self-end rounded-md px-2 py-1.5 shadow-card", c.burbuja)}>¡Claro!</span>
            </span>
            <span className="mt-2 block text-[13px] font-semibold">{NOMBRE_DEL_COLOR[c.id]}</span>
            <span className="block text-[12px] text-muted">{c.detalle}</span>
            {elegido === c.id ? (
              <span aria-hidden className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-brand text-brand-foreground">
                <Check className="size-3" strokeWidth={4} />
              </span>
            ) : null}
          </button>
        ))}
      </div>
      <p className="text-[12px] text-muted">Solo cambia lo que ves tú. Tus clientes y tu equipo no notan la diferencia.</p>
    </div>
  );
}
