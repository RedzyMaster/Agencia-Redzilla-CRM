import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Lo que dice Redzy en el hilo. */
export function GloboRedzy({ children, alerta = false }: { children: ReactNode; alerta?: boolean }) {
  return (
    <div className={cn("max-w-full self-start rounded-[18px_18px_18px_4px] border border-border bg-surface px-3.5 py-2.5 text-[15px] leading-snug break-words text-foreground", alerta && "border-warning/60")}>
      {children}
    </div>
  );
}

/** Las pastillas de atajos, opciones y ejemplos. */
export const PASTILLA = "min-h-11 max-w-full rounded-full border border-border bg-surface px-[15px] py-1.5 text-sm font-medium break-words text-foreground hover:bg-surface-2 disabled:opacity-50";
