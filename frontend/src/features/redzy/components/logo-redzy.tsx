import { cn } from "@/lib/utils";

/*
 * Negro o blanco según la luminancia (WCAG) del color de marca: con corte en 0,179 cualquiera de los dos da al menos 4,5 a 1
 * sobre cualquier color (A47). Se calcula en CSS porque la marca de la cuenta solo cambia --brand, no --brand-foreground.
 */
const CANAL = "clamp(0, (0.179 - (0.2126 * r + 0.7152 * g + 0.0722 * b)) * 1000, 1)";
const TEXTO_SOBRE_MARCA = `color(from var(--brand) srgb-linear calc(${CANAL}) calc(${CANAL}) calc(${CANAL}))`;

/** «Redzy» como logo, con el sello «IA». Las letras son blancas: va sobre el escenario oscuro. */
export function LogoRedzy({ grande = false, className }: { grande?: boolean; className?: string }) {
  return (
    <span className={cn("font-display inline-flex items-start gap-[5px] leading-none font-extrabold tracking-[-0.02em] text-white italic", grande ? "text-[26px]" : "text-[22px]", className)}>
      Redzy
      {/* El borde claro dibuja el sello cuando la marca es tan oscura como el escenario. */}
      <span className={cn("-mt-[3px] rounded-[7px_7px_7px_2px] bg-brand py-[3px] pr-1.5 pl-[5px] leading-none tracking-[0.02em] ring-1 ring-white/25", grande ? "text-xs" : "text-[11px]")} style={{ color: TEXTO_SOBRE_MARCA }}>
        IA
      </span>
    </span>
  );
}
