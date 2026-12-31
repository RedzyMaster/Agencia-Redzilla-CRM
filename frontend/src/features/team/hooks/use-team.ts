"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSession } from "@/features/auth/store/session.store";
import type { AccountRole } from "@/features/auth/types";
import type { Permisos } from "../types";
import { teamService } from "../api/team.service";

export function useMembers() {
  const acc = useSession((s) => s.activeAccountId);
  return useQuery({ queryKey: ["members", acc], queryFn: teamService.list, enabled: !!acc, staleTime: 30_000 });
}

/** Nombre por userId (asesores en la bandeja, el embudo y los informes). */

export function useMemberMap() {
  const { data } = useMembers();
  return new Map((data?.members ?? []).map((m) => [m.userId, m]));
}


export function useTeamMutations() {
  const qc = useQueryClient();
  const acc = useSession((s) => s.activeAccountId);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["members", acc] });
    // Las invitaciones ocupan cupo del plan.
    qc.invalidateQueries({ queryKey: ["billing", acc, "limites"] });
  };
  return {
    invite: useMutation({ mutationFn: (v: { email: string; role: AccountRole; permisos?: Permisos }) => teamService.invite(v.email, v.role, v.permisos), onSuccess: refresh }),
    cancelar: useMutation({ mutationFn: teamService.cancelInvitation, onSuccess: () => (refresh(), toast.success("Invitación cancelada")), onError: (e) => toast.error(e.message) }),
    update: useMutation({
      mutationFn: (v: { id: string; role?: AccountRole; isActive?: boolean; canManageTemplates?: boolean; canSendBroadcasts?: boolean }) => teamService.update(v.id, v),
      onSuccess: () => {
        refresh();
        // El permiso de plantillas cambia lo que esa persona ve en Ajustes.
        qc.invalidateQueries({ queryKey: ["templates", acc] });
        // El permiso de difusiones cambia si esa persona ve la sección y la lista.
        qc.invalidateQueries({ queryKey: ["broadcasts", acc] });
        toast.success("Equipo actualizado");
      },
      onError: (e) => toast.error(e.message),
    }),
    presence: useMutation({ mutationFn: teamService.setPresence, onSuccess: refresh }),
  };
}
