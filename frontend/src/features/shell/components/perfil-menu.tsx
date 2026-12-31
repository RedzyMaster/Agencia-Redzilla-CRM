"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CircleHelp, CreditCard, LifeBuoy, LogOut, ShieldCheck, User, Zap } from "lucide-react";
import { DropdownContent, DropdownItem, DropdownMenu, DropdownSeparator, DropdownTrigger } from "@/components/ui/overlays";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import { INICIO_ADMIN } from "@/features/admin-shell/navigation";
import { useCerrarSesion } from "../hooks/use-cerrar-sesion";
import { useNumeroSoporte } from "../hooks/use-numero-soporte";
import { enlaceDeSoporte } from "../soporte";

/** Insignia del plan: «Profesional» es PRO y «Básico» es API; otros nombres de plan no llevan insignia. */
export function insigniaDePlan(plan?: string): "PRO" | "API" | null {
  const p = (plan ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (p === "pro" || p.includes("profesional")) return "PRO";
  if (p.includes("basic")) return "API";
  return null;
}

const fila = "gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium [&_svg]:size-[18px] [&_svg]:text-foreground";

/** Menú de la persona en la barra lateral del escritorio: Perfil, Suscripción (con la insignia del plan), Centro de ayuda, Soporte y Cerrar sesión. */
export function PerfilMenu({
  children,
  triggerClassName,
  align = "start",
  "aria-label": ariaLabel,
}: {
  children: ReactNode;
  triggerClassName?: string;
  align?: "start" | "center" | "end";
  "aria-label"?: string;
}) {
  const cuenta = useActiveAccount();
  // R1 · El Básico no tiene API: su insignia «API» no se muestra.
  const insignia = cuenta?.basico ? null : insigniaDePlan(cuenta?.plan);
  const numeroSoporte = useNumeroSoporte();
  const cerrarSesion = useCerrarSesion();
  const router = useRouter();
  const esOperador = useSession((s) => s.user?.isPlatformAdmin ?? false);
  return (
    <DropdownMenu>
      <DropdownTrigger className={triggerClassName} aria-label={ariaLabel}>
        {children}
      </DropdownTrigger>
      <DropdownContent align={align} side="top" className="w-64 rounded-2xl p-1.5">
        <DropdownItem onSelect={() => router.push("/perfil")} className={fila}>
          <User />
          Perfil
        </DropdownItem>
        <DropdownItem onSelect={() => router.push("/suscripcion")} className={fila}>
          <CreditCard />
          Suscripción
          {insignia ? (
            <span className="ml-auto inline-flex items-center gap-1 rounded-md border-2 border-brand/50 bg-transparent px-1.5 py-0.5 text-[11px] font-bold text-brand">
              <Zap className="!size-3 !text-brand" fill="currentColor" />
              {insignia}
            </span>
          ) : null}
        </DropdownItem>
        <DropdownItem onSelect={() => router.push("/ayuda")} className={fila}>
          <CircleHelp />
          Centro de ayuda
        </DropdownItem>
        <DropdownItem onSelect={() => window.open(enlaceDeSoporte(undefined, numeroSoporte), "_blank", "noopener,noreferrer")} className={fila}>
          <LifeBuoy />
          Soporte
        </DropdownItem>
        <DropdownSeparator />
        {/* X4 · El operador que entró a la cuenta de un cliente vuelve a su entorno. Un cliente nunca lo ve. */}
        {esOperador ? (
          <DropdownItem onSelect={() => router.push(INICIO_ADMIN)} className={`${fila} min-h-11`}>
            <ShieldCheck />
            Volver al administrador
          </DropdownItem>
        ) : null}
        <DropdownItem onSelect={cerrarSesion} className={fila}>
          <LogOut />
          Cerrar sesión
        </DropdownItem>
      </DropdownContent>
    </DropdownMenu>
  );
}
