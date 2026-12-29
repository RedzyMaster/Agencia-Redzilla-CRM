import type { ReactNode } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { FONDO_ESCENARIO, type PoseRedzy } from "./escenario-redzy";
import { LogoRedzy } from "./logo-redzy";

export type EstadoRedzy = "listo" | "trabajando" | "espera" | "hecho";

const ESTADOS: Record<EstadoRedzy, string> = {
  listo: "Listo para ayudarte",
  trabajando: "Trabajando…",
  espera: "Espera tu «sí»",
  hecho: "¡Listo!",
};

/** El escenario compacto de la conversación. `acciones` va a la derecha («Nueva», «Cerrar»). */
export function CabeceraRedzy({ pose, estado, acciones, className }: { pose: PoseRedzy; estado: EstadoRedzy; acciones?: ReactNode; className?: string }) {
  return (
    <div data-testid="redzy-escenario" data-pose={pose} className={cn("relative flex min-h-[68px] flex-none items-center gap-2.5 overflow-hidden pt-2.5 pr-1.5 pb-7 pl-3.5", FONDO_ESCENARIO, className)}>
      <span className="grid size-[46px] shrink-0 place-items-center rounded-full border-2 border-brand bg-[#232327]">
        <Image src={`/redzy/${pose}.webp`} alt="" draggable={false} width={38} height={38} loading="eager" className="size-[38px] object-contain" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-[5px]">
        <LogoRedzy />
        <span className="flex items-center gap-1.5 text-[13px] leading-tight whitespace-nowrap text-[#d4d4d8]">
          <span aria-hidden className={cn("size-[7px] shrink-0 rounded-full", estado === "espera" ? "bg-warning" : "bg-success")} />
          {ESTADOS[estado]}
        </span>
      </div>
      {acciones}
    </div>
  );
}
