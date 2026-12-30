"use client";

import Image from "next/image";
import Link from "next/link";
import { Clock, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { useEstadoDelPlan } from "../hooks/use-estado-del-plan";
import { ESTILO_DEL_PLAN, PALABRA_DEL_PLAN, TEXTO_DEL_PLAN, textoDelPlan } from "./plan-estado";

export const ICONO_DEL_PLAN = { demo: Sparkles, activo: ShieldCheck, vence: Clock, suspendido: Lock } as const;

/**
 * Semáforo del plan: «Plan» y el estado en una palabra (Demo, Activo, Vence o Suspendido), con borde y sin fondo, del ancho de las demás filas del menú. Un clic lleva a Suscripción para pagar.
 * Con el menú contraído queda solo el ícono.
 */
export function PlanPastilla({ compacto = false, className }: { compacto?: boolean; className?: string }) {
  const { estado } = useEstadoDelPlan();
  const Icono = ICONO_DEL_PLAN[estado];
  const texto = textoDelPlan(estado, useActiveAccount()?.plan);
  return (
    <Link
      href="/suscripcion"
      title={`Suscripción: ${PALABRA_DEL_PLAN[estado]}`}
      aria-label={`Suscripción: ${PALABRA_DEL_PLAN[estado]}`}
      className={cn("flex h-10 w-full items-center justify-center gap-2 rounded-lg border-2 text-[13.5px] font-medium transition hover:bg-white/5", ESTILO_DEL_PLAN[estado], className)}
    >
      <Icono className="size-[18px] shrink-0" aria-hidden />
      {compacto ? null : <span className="min-w-0 truncate">{texto}</span>}
    </Link>
  );
}

/** La del menú lateral: Redzy, el nombre del plan y su estado con un punto del color del semáforo. */
export function PlanTarjeta({ compacto = false, className }: { compacto?: boolean; className?: string }) {
  const { estado } = useEstadoDelPlan();
  const plan = useActiveAccount()?.plan;
  return (
    <Link
      href="/suscripcion"
      title={textoDelPlan(estado, plan)}
      aria-label={`Suscripción: ${PALABRA_DEL_PLAN[estado]}`}
      className={cn("flex w-full items-center gap-2.5 rounded-2xl border bg-white/[0.04] transition hover:bg-white/[0.08]", compacto ? "justify-center p-1" : "p-2.5", ESTILO_DEL_PLAN[estado], className)}
    >
      <Image src="/iconos/redzy.png" alt="" width={44} height={44} unoptimized className={cn("shrink-0 rounded-xl object-contain", compacto ? "size-8" : "size-11")} />
      {compacto ? null : (
        <span className="min-w-0">
          <span className="block truncate font-display text-sm font-extrabold text-white">{estado === "demo" || !plan ? "Tu plan" : `Plan ${plan}`}</span>
          <span className={cn("flex items-center gap-1.5 text-xs font-semibold", TEXTO_DEL_PLAN[estado])}>
            <i aria-hidden className="size-[7px] rounded-full bg-current shadow-[0_0_0_3px_color-mix(in_srgb,currentColor_25%,transparent)]" />
            {PALABRA_DEL_PLAN[estado]}
          </span>
        </span>
      )}
    </Link>
  );
}
