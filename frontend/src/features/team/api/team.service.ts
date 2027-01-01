import { api } from "@/lib/api/client";
import type { PermisosPropios } from "@/features/auth/permisos";
import type { AccountRole } from "@/features/auth/types";
import type { Asignacion, Carga, CifrasDeEquipo, DatosDeEquipo, Equipo, FichaDeMiembro, FiltroDeCanal, ReglasDeReparto, Invitacion, Member, PermisosDeInvitado, Presence } from "../types";

export const teamService = {
  list: () => api.get<{ members: Member[]; invitations: Invitacion[] }>("/members"),
  invite: (email: string, role: AccountRole, permisos?: PermisosDeInvitado) => api.post<{ inviteUrl: string | null; sentTo: string | null }>("/members/invite", { email, role, ...permisos }),
  cancelInvitation: (id: string) => api.delete<void>(`/members/invitations/${id}`),
  update: (id: string, data: { role?: AccountRole; isActive?: boolean; canManageTemplates?: boolean; canSendBroadcasts?: boolean; permisos?: PermisosPropios; channelIds?: string[] }) => api.patch(`/members/${id}`, data),
  eliminar: (id: string) => api.delete<void>(`/members/${id}`),
  workload: () => api.get<Carga[]>("/members/workload"),
  profile: (id: string, from: string, to: string, filtro: FiltroDeCanal = {}) => api.get<FichaDeMiembro>(`/members/${id}/profile`, { query: { from, to, ...filtro } }),
  rename: (id: string, name: string) => api.patch<{ name: string }>(`/members/${id}/name`, { name }),
  reglas: () => api.get<ReglasDeReparto>("/routing/rules"),
  guardarReglas: (reglas: ReglasDeReparto) => api.put<ReglasDeReparto>("/routing/rules", reglas),
  historial: () => api.get<Asignacion[]>("/routing/log"),
  equipos: () => api.get<Equipo[]>("/teams"),
  cifrasDeEquipos: () => api.get<CifrasDeEquipo[]>("/teams/stats"),
  crearEquipo: (datos: DatosDeEquipo) => api.post<{ id: string }>("/teams", datos),
  editarEquipo: (id: string, datos: DatosDeEquipo) => api.patch<{ id: string }>(`/teams/${id}`, datos),
  borrarEquipo: (id: string) => api.delete<void>(`/teams/${id}`),
  guardarReglasDeEquipo: (id: string, reglas: ReglasDeReparto | null) => api.put<{ reglas: ReglasDeReparto | null }>(`/teams/${id}/rules`, { reglas }),
  setPresence: (presence: Presence) => api.patch<{ presence: Presence }>("/members/me/presence", { presence }),
};
