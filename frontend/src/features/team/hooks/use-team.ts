"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSession } from "@/features/auth/store/session.store";
import type { AccountRole } from "@/features/auth/types";
import type { PermisosPropios } from "@/features/auth/permisos";
import type { DatosDeEquipo, FiltroDeCanal, PermisosDeInvitado, ReglasDeReparto } from "../types";
import { teamService } from "../api/team.service";

export function useMembers() {
  const acc = useSession((s) => s.activeAccountId);
  return useQuery({ queryKey: ["members", acc], queryFn: teamService.list, enabled: !!acc, staleTime: 30_000 });
}

export function useCarga(activo: boolean) {
  const acc = useSession((s) => s.activeAccountId);
  return useQuery({ queryKey: ["members", acc, "carga"], queryFn: teamService.workload, enabled: !!acc && activo, staleTime: 30_000 });
}

export function useFicha(id: string, from: string, to: string, filtro: FiltroDeCanal = {}) {
  const acc = useSession((s) => s.activeAccountId);
  return useQuery({ queryKey: ["members", acc, "ficha", id, from, to, filtro], queryFn: () => teamService.profile(id, from, to, filtro), enabled: !!acc, placeholderData: (antes) => antes });
}

export function useReglas(activo = true) {
  const acc = useSession((s) => s.activeAccountId);
  return useQuery({ queryKey: ["reparto", acc, "reglas"], queryFn: teamService.reglas, enabled: !!acc && activo });
}

export function useHistorialDeReparto(abierto: boolean) {
  const acc = useSession((s) => s.activeAccountId);
  return useQuery({ queryKey: ["reparto", acc, "historial"], queryFn: teamService.historial, enabled: !!acc && abierto, staleTime: 0 });
}

export function useGuardarReglas() {
  const qc = useQueryClient();
  const acc = useSession((s) => s.activeAccountId);
  return useMutation({
    mutationFn: teamService.guardarReglas,
    onSuccess: (r) => {
      qc.setQueryData(["reparto", acc, "reglas"], r);
      toast.success("Reparto guardado");
    },
    onError: (e) => toast.error(e.message),
  });
}

export function useEquipos() {
  const acc = useSession((s) => s.activeAccountId);
  return useQuery({ queryKey: ["equipos", acc], queryFn: teamService.equipos, enabled: !!acc, staleTime: 30_000 });
}

export function useCifrasDeEquipos(activo: boolean) {
  const acc = useSession((s) => s.activeAccountId);
  return useQuery({ queryKey: ["equipos", acc, "cifras"], queryFn: teamService.cifrasDeEquipos, enabled: !!acc && activo, staleTime: 30_000 });
}

export function useMutacionesDeEquipos() {
  const qc = useQueryClient();
  const acc = useSession((s) => s.activeAccountId);
  const listo = (mensaje: string) => () => {
    qc.invalidateQueries({ queryKey: ["equipos", acc] });
    toast.success(mensaje);
  };
  const onError = (e: Error) => toast.error(e.message);
  return {
    guardar: useMutation({ mutationFn: (v: { id: string | null; datos: DatosDeEquipo }) => (v.id ? teamService.editarEquipo(v.id, v.datos) : teamService.crearEquipo(v.datos)), onSuccess: listo("Equipo guardado"), onError }),
    borrar: useMutation({
      mutationFn: teamService.borrarEquipo,
      onSuccess: () => {
        // Si era el respaldo, las reglas guardadas en pantalla aún lo nombran: se vuelven a pedir.
        qc.removeQueries({ queryKey: ["reparto", acc] });
        listo("Equipo borrado")();
      },
      onError,
    }),
    reglas: useMutation({ mutationFn: (v: { id: string; reglas: ReglasDeReparto | null }) => teamService.guardarReglasDeEquipo(v.id, v.reglas), onSuccess: listo("Reparto guardado"), onError }),
  };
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
    invite: useMutation({ mutationFn: (v: { email: string; role: AccountRole; permisos?: PermisosDeInvitado }) => teamService.invite(v.email, v.role, v.permisos), onSuccess: refresh }),
    cancelar: useMutation({ mutationFn: teamService.cancelInvitation, onSuccess: () => (refresh(), toast.success("Invitación cancelada")), onError: (e) => toast.error(e.message) }),
    update: useMutation({
      mutationFn: (v: { id: string; role?: AccountRole; isActive?: boolean; canManageTemplates?: boolean; canSendBroadcasts?: boolean; permisos?: PermisosPropios; channelIds?: string[] }) => teamService.update(v.id, v),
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
    renombrar: useMutation({ mutationFn: (v: { id: string; name: string }) => teamService.rename(v.id, v.name), onSuccess: () => {
        refresh();
        toast.success("Nombre actualizado");
      }, onError: (e) => toast.error(e.message) }),
    eliminar: useMutation({ mutationFn: teamService.eliminar, onSuccess: () => (refresh(), qc.invalidateQueries({ queryKey: ["equipos", acc] }), toast.success("Persona eliminada del equipo")), onError: (e) => toast.error(e.message) }),
    presence: useMutation({ mutationFn: teamService.setPresence, onSuccess: refresh }),
  };
}
