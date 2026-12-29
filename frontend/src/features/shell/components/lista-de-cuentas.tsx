"use client";

import { type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { DropdownItem } from "@/components/ui/overlays";
import { useEntrarACuenta } from "@/features/admin-tenants/components/entrar-a-cuenta";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import type { SessionUser } from "@/features/auth/types";
import { ChannelIcon } from "@/features/inbox/components/channel-icon";
import { formatPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import { colorDeCuenta } from "../color-de-cuenta";
import { marcarEntradaSinChat } from "../entrada";

/** Desde cuántas cuentas vinculadas aparece el selector para cambiar de cuenta. */
export const MIN_CUENTAS_PARA_CAMBIAR = 2;

type Cuenta = SessionUser["accounts"][number];

/**
 * J5 · Las cuentas de la persona, para el menú lateral (computador) y para «Más» (celular). Al elegir una se tira todo lo cargado de
 * la anterior y se entra por su Bandeja. `dialogo` va fuera del menú: pide el motivo a quien entra por ser del equipo de Redzy.
 */
export function useCuentas(): { puedeCambiar: boolean; lista: ReactNode; dialogo: ReactNode } {
  const user = useSession((s) => s.user);
  const setActiveAccount = useSession((s) => s.setActiveAccount);
  const activa = useActiveAccount();
  const router = useRouter();
  const qc = useQueryClient();
  const { entrar, dialogo } = useEntrarACuenta();
  const cuentas = user?.accounts ?? [];

  function elegir(a: Cuenta) {
    if (a.id === activa?.id) return;
    // Lo que quedaba a la vista (avisos emergentes) era de la cuenta que se deja.
    toast.dismiss();
    // G3 · Una cuenta a la que se entra por ser del equipo de Redzy pide el motivo (y lo anota) antes de pasar.
    if (a.porOperador) {
      entrar({ id: a.id, name: a.name });
      return;
    }
    setActiveAccount(a.id);
    qc.clear();
    marcarEntradaSinChat();
    router.push("/bandeja");
  }

  const lista = cuentas.map((a) => {
    const actual = a.id === activa?.id;
    return (
      <DropdownItem key={a.id} aria-current={actual ? "true" : undefined} className={cn("min-h-11", actual && "bg-surface-2")} onSelect={() => elegir(a)}>
        <span className="grid size-8 shrink-0 place-items-center rounded-md text-xs font-bold text-white" style={{ background: colorDeCuenta(a) }}>
          {a.name.slice(0, 1)}
        </span>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <span className="block">{a.name}</span>
          <span className="block text-[11px] font-normal text-muted">{a.phone ? formatPhone(a.phone) : "Sin número conectado"}</span>
        </span>
        {/* Logo del canal conectado: a color en la cuenta activa y en gris en las demás. */}
        {a.phone ? <ChannelIcon type="WHATSAPP" className={cn("!size-5 shrink-0", !actual && "opacity-60 grayscale")} /> : null}
        {actual ? <Check className="!size-4 shrink-0 text-brand" aria-label="Estás aquí" /> : null}
      </DropdownItem>
    );
  });

  return { puedeCambiar: cuentas.length >= MIN_CUENTAS_PARA_CAMBIAR, lista, dialogo };
}
