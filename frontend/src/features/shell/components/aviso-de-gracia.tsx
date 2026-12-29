"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarClock } from "lucide-react";
import { useResumenDeCobro } from "../hooks/use-cobro";

/**
 * P3 · Aviso fijo de los días de gracia: del 1 al 5, con el mes sin pagar, la cuenta sigue activa y aquí se le recuerda pagar.
 * El texto y los días que quedan los da el servidor (`cobro.gracia`); si no hay gracia, no se pinta nada. No se puede cerrar:
 * se va solo al pagar. En «Suscripción» no lleva botón porque el de pagar ya está en la pantalla.
 */
export function AvisoDeGracia() {
  const { data } = useResumenDeCobro();
  const pathname = usePathname();
  const gracia = data?.cobro?.gracia;
  if (!gracia) return null;
  return (
    <div role="status" data-testid="aviso-de-gracia" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-brand/30 bg-brand/10 px-4 py-2 text-[13px] text-foreground md:px-8">
      <CalendarClock className="size-4 shrink-0 text-brand" aria-hidden />
      <p className="min-w-0 flex-1 basis-48">
        {gracia.texto} <strong className="font-semibold" data-testid="dias-de-gracia">{gracia.quedan}</strong>
      </p>
      {pathname === "/suscripcion" ? null : (
        <Link href="/suscripcion" className="inline-flex min-h-11 items-center rounded-lg bg-brand px-4 font-semibold text-white">
          Pagar ahora
        </Link>
      )}
    </div>
  );
}
