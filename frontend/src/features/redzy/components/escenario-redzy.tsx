import type { ReactNode } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { LogoRedzy } from "./logo-redzy";

/** Las poses que ya existen en `public/redzy/`. */
export type PoseRedzy = "saluda" | "trabaja" | "atiende" | "celebra";

/** El fondo del escenario: el oscuro del ingreso, con sus puntos. Igual en tema claro y oscuro. */
export const FONDO_ESCENARIO = "bg-[#151518] [background-image:radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1.3px)] [background-size:16px_16px] text-white";

/** Al abrir: escenario alto con Redzy grande y su globo. `acciones` va arriba a la derecha (por ejemplo, «Cerrar»). */
export function EscenarioRedzy({ pose, saludo, acciones, className }: { pose: PoseRedzy; saludo: string; acciones?: ReactNode; className?: string }) {
  return (
    <div data-testid="redzy-escenario" data-pose={pose} className={cn("relative flex min-h-[300px] flex-auto flex-col overflow-hidden pb-[18px] bajo:min-h-[224px]", FONDO_ESCENARIO, className)}>
      <div className="relative z-20 flex min-h-[60px] items-center justify-between gap-2 pt-2 pr-1.5 pl-[18px]">
        <LogoRedzy grande />
        {acciones}
      </div>
      <div className="relative grid min-h-[196px] flex-1 place-items-center bajo:min-h-[136px]">
        <div className="relative mt-[18px] size-[164px] rounded-full border-2 border-brand bg-[#232327] bajo:mt-2 bajo:size-[118px]">
          <span aria-hidden className="absolute -inset-[30px] rounded-full border border-[#2f2f35] bajo:-inset-[20px]" />
          <span aria-hidden className="absolute -inset-[62px] rounded-full border border-[#2f2f35] bajo:-inset-[40px]" />
          <Image src={`/redzy/${pose}.webp`} alt="" draggable={false} width={192} height={192} loading="eager" className="redzy-flota absolute -bottom-1 left-1/2 z-[1] -ml-24 size-48 max-w-none object-contain bajo:-ml-[72px] bajo:size-36" />
        </div>
        {/* Un nombre largo baja de renglón en vez de salirse de la pantalla. */}
        <p className="absolute top-1 left-[calc(50%+46px)] z-[2] max-w-[calc(50%-54px)] rounded-[16px_16px_16px_4px] bg-white px-[13px] py-[7px] text-[15px] font-bold break-words text-[#17171a]">{saludo}</p>
      </div>
      <p className="relative z-[2] px-6 pt-2.5 pb-3.5 text-center text-[15px] text-[#d4d4d8] bajo:px-4 bajo:pt-1 bajo:pb-2 bajo:text-sm">Pregúntame por tu cuenta o pídeme una tarea.</p>
    </div>
  );
}
