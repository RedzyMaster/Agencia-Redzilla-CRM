"use client";

import { Coffee } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/store/session.store";
import { useMembers, useTeamMutations } from "@/features/team";
import { cn } from "@/lib/utils";

/** Mi estado en el reparto. `recibe` es falso para quien no recibe chats (observador, o soporte que no es del equipo). */
function useMiEstado() {
  const userId = useSession((s) => s.user?.id);
  const { data } = useMembers();
  const { presence } = useTeamMutations();
  const yo = data?.members.find((m) => m.userId === userId);
  // Mientras se guarda se muestra ya lo que se pidió: la respuesta al toque no espera al servidor.
  const ocupado = presence.isPending ? presence.variables === "BUSY" : yo?.presence === "BUSY";
  const poner = (quiereOcupado: boolean) => presence.mutate(quiereOcupado ? "BUSY" : "ONLINE", { onError: () => toast.error("No se pudo cambiar tu estado. Inténtalo de nuevo.") });
  return { recibe: !!yo && yo.role !== "VIEWER", ocupado, poner, guardando: presence.isPending };
}

/** El interruptor «Ocupado» dentro de la tuerca de la Bandeja. */
export function InterruptorOcupado() {
  const { recibe, ocupado, poner, guardando } = useMiEstado();
  if (!recibe) return null;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ocupado}
      aria-label="Ocupado"
      disabled={guardando}
      onClick={() => poner(!ocupado)}
      className={cn("mb-1 flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg border-2 px-2.5 py-2 text-left transition", ocupado ? "border-warning bg-warning/15" : "border-border-input bg-surface hover:border-foreground/40")}
    >
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
        <Coffee className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold">Ocupado</span>
        <span className="block text-[12px] leading-snug text-muted">{ocupado ? "No recibes chats nuevos" : "Actívalo para no recibir chats nuevos"}</span>
      </span>
      <span aria-hidden className={cn("relative h-6 w-10 shrink-0 rounded-full transition", ocupado ? "bg-warning" : "bg-border-input")}>
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", ocupado ? "left-[18px]" : "left-0.5")} />
      </span>
    </button>
  );
}

/** Con «Ocupado» puesto se ve siempre arriba de la lista, para que nadie se quede así sin darse cuenta. */
export function AvisoOcupado() {
  const { recibe, ocupado, poner, guardando } = useMiEstado();
  if (!recibe || !ocupado) return null;
  return (
    <div role="status" aria-label="Estás Ocupado" className="flex items-center gap-2 rounded-lg border border-warning bg-warning/15 py-1 pr-1 pl-3">
      <span className="min-w-0 flex-1 text-[12.5px] leading-snug">
        <strong className="font-semibold">Estás Ocupado:</strong> no recibes chats nuevos.
      </span>
      <Button variant="secondary" size="sm" className="h-9 shrink-0 border border-border-input max-md:h-11" disabled={guardando} onClick={() => poner(false)}>
        Volver a recibir
      </Button>
    </div>
  );
}
