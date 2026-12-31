import { api } from "@/lib/api/client";
import type { AccountRole } from "@/features/auth/types";
import type { Invitacion, Member, Permisos, Presence } from "../types";

export const teamService = {
  list: () => api.get<{ members: Member[]; invitations: Invitacion[] }>("/members"),
  invite: (email: string, role: AccountRole, permisos?: Permisos) => api.post<{ inviteUrl: string | null; sentTo: string | null }>("/members/invite", { email, role, ...permisos }),
  cancelInvitation: (id: string) => api.delete<void>(`/members/invitations/${id}`),
  update: (id: string, data: { role?: AccountRole; isActive?: boolean; canManageTemplates?: boolean; canSendBroadcasts?: boolean }) => api.patch(`/members/${id}`, data),
  setPresence: (presence: Presence) => api.patch<{ presence: Presence }>("/members/me/presence", { presence }),
};
