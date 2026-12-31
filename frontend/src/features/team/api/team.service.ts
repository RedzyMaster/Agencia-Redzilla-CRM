import { api } from "@/lib/api/client";
import type { AccountRole } from "@/features/auth/types";
import type { Asignacion, Carga, FichaDeMiembro, ReglasDeReparto, Invitacion, Member, Permisos, Presence } from "../types";

export const teamService = {
  list: () => api.get<{ members: Member[]; invitations: Invitacion[] }>("/members"),
  invite: (email: string, role: AccountRole, permisos?: Permisos) => api.post<{ inviteUrl: string | null; sentTo: string | null }>("/members/invite", { email, role, ...permisos }),
  cancelInvitation: (id: string) => api.delete<void>(`/members/invitations/${id}`),
  update: (id: string, data: { role?: AccountRole; isActive?: boolean; canManageTemplates?: boolean; canSendBroadcasts?: boolean }) => api.patch(`/members/${id}`, data),
  workload: () => api.get<Carga[]>("/members/workload"),
  profile: (id: string, from: string, to: string) => api.get<FichaDeMiembro>(`/members/${id}/profile`, { query: { from, to } }),
  rename: (id: string, name: string) => api.patch<{ name: string }>(`/members/${id}/name`, { name }),
  passwordReset: (id: string) => api.post<void>(`/members/${id}/password-reset`),
  reglas: () => api.get<ReglasDeReparto>("/routing/rules"),
  guardarReglas: (reglas: ReglasDeReparto) => api.put<ReglasDeReparto>("/routing/rules", reglas),
  historial: () => api.get<Asignacion[]>("/routing/log"),
  setPresence: (presence: Presence) => api.patch<{ presence: Presence }>("/members/me/presence", { presence }),
};
