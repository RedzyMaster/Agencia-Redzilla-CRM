import Image from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Piezas que comparten Perfil, Suscripción y Centro de ayuda. */

export function Titulo({ sobre, titulo }: { sobre?: ReactNode; titulo: ReactNode }) {
  return (
    <div className="min-w-0">
      {sobre ? <p className="text-[11px] font-bold tracking-widest break-words text-muted uppercase">{sobre}</p> : null}
      <h1 className="font-display text-3xl font-extrabold tracking-tight">{titulo}</h1>
    </div>
  );
}

/** El bloque oscuro de arriba, con un Redzy. En el celular el botón baja a su propia línea. */
export function Heroe({ imagen, children, accion, className }: { imagen: string; children: ReactNode; accion?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-4 rounded-3xl bg-[linear-gradient(100deg,#201417_45%,#8d1217)] p-4 text-white sm:flex-nowrap sm:px-5", className)}>
      <Image src={imagen} alt="" width={120} height={120} unoptimized className="size-20 shrink-0 object-contain sm:size-28" />
      <div className="min-w-0 flex-1 basis-40">{children}</div>
      {accion ? <div className="w-full shrink-0 sm:w-auto">{accion}</div> : null}
    </div>
  );
}

export function Dato({ titulo, valor, detalle, destacado }: { titulo: string; valor: ReactNode; detalle: ReactNode; destacado?: boolean }) {
  return (
    <div className={cn("min-w-0 rounded-2xl border p-4", destacado ? "border-transparent bg-[linear-gradient(135deg,#ee3a3f,#a50f14)] text-white" : "border-border bg-surface")}>
      <p className={cn("text-[13px]", destacado ? "text-white/80" : "text-muted")}>{titulo}</p>
      <p className="text-2xl font-extrabold break-words">{valor}</p>
      <p className={cn("text-[13px]", destacado ? "text-white/80" : "text-muted")}>{detalle}</p>
    </div>
  );
}

/** Fila de una lista: icono, qué es y, a la derecha, su botón o su estado. */
export function Fila({ icono, titulo, estado, children, como: Etiqueta = "div" }: { icono: ReactNode; titulo: ReactNode; estado?: ReactNode; children?: ReactNode; como?: "div" | "li" }) {
  return (
    <Etiqueta className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3">
      <div className="flex min-w-0 flex-1 basis-48 items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-foreground [&_svg]:size-5">{icono}</span>
        <div className="min-w-0">
          <p className="text-sm font-semibold">{titulo}</p>
          {estado ? <p className="text-[13px] break-words text-muted">{estado}</p> : null}
        </div>
      </div>
      {children}
    </Etiqueta>
  );
}
