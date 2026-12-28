import { cn } from "@/lib/utils";

/** «Redzy» como logo, con el sello «IA». Las letras son blancas: va sobre el escenario oscuro. */
export function LogoRedzy({ grande = false, className }: { grande?: boolean; className?: string }) {
  return (
    <span className={cn("font-display inline-flex items-start gap-[5px] leading-none font-extrabold tracking-[-0.02em] text-white italic", grande ? "text-[26px]" : "text-[22px]", className)}>
      Redzy
      {/* Sus colores están en `.redzy-sello` (globals.css). El borde claro lo dibuja cuando la marca es tan oscura como el escenario. */}
      <span className={cn("redzy-sello -mt-[3px] rounded-[7px_7px_7px_2px] py-[3px] pr-1.5 pl-[5px] leading-none tracking-[0.02em] ring-1 ring-white/25", grande ? "text-xs" : "text-[11px]")}>
        IA
      </span>
    </span>
  );
}
