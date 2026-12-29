"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import { cn } from "@/lib/utils";
import { colorDeCuenta } from "../color-de-cuenta";
import { textoDelContador } from "../estado-del-plan";

/**
 * A2 · Pastilla «Te quedan N días» de la cuenta en prueba. Un toque lleva a Suscripción para pagar.
 * En celular mide 44 px de alto; en computador cabe en la barra de arriba. No sale si la cuenta ya paga un plan.
 */
export function ContadorDePrueba({ className }: { className?: string }) {
  const cuenta = useActiveAccount();
  const texto = textoDelContador(cuenta?.plan, cuenta?.planVenceEl);
  if (!texto) return null;
  return (
    <Link
      href="/suscripcion"
      data-testid="contador-de-prueba"
      aria-label={`${texto}. Ir a pagar`}
      className={cn("inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-brand px-3.5 text-[13px] font-semibold text-white transition hover:bg-brand/20 md:min-h-8", className)}
    >
      <Sparkles className="size-4 shrink-0 text-brand" aria-hidden />
      {texto}
    </Link>
  );
}

/**
 * Encabezado del celular: una franja oscura con el nombre de la cuenta y, a la derecha, el contador de la prueba. Con una sola cuenta
 * solo se pinta si hay contador. J5 · Con varias se pinta siempre, para saber en cuál se está; dentro de un chat o con la cuenta
 * bloqueada va en una línea (`compacto`), que casi no le quita alto a lo demás.
 */
export function EncabezadoMovil({ compacto = false }: { compacto?: boolean }) {
  const cuenta = useActiveAccount();
  const varias = useSession((s) => (s.user?.accounts.length ?? 0) > 1);
  const contador = !compacto && textoDelContador(cuenta?.plan, cuenta?.planVenceEl);
  if (!cuenta || (!varias && !contador)) return null;
  return (
    <header data-testid="encabezado-movil" className={cn("flex shrink-0 items-center justify-between gap-3 bg-sidebar px-4 text-white md:hidden", compacto ? "py-1" : "min-h-14 py-1.5")}>
      <p className="flex min-w-0 flex-1 items-center gap-2 text-[13px] font-medium">
        {varias ? <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: colorDeCuenta(cuenta) }} /> : null}
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {varias ? <span className="text-white/70">Cuenta: </span> : null}
          {cuenta.name}
        </span>
      </p>
      {contador ? <ContadorDePrueba className="shrink-0" /> : null}
    </header>
  );
}
