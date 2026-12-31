"use client";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/store/session.store";
import { useMembers, useTeamMutations } from "@/features/team";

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
