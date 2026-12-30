import { api } from "@/lib/api/client";

export type EstadoAgente = "OFF" | "TEST" | "REVIEW" | "ACTIVE" | "ASSIST";

export interface Agente {
  id: string;
  name: string;
  state: EstadoAgente;
  channelIds: string[];
  testPhones: string[];
  instructions: string;
  tone: string | null;
  knowledgeBase: string;
  qualificationCriteria: { key: string; question: string }[];
  replyDelaySeconds: number;
}

/** ASSIST no se elige: solo lo conservan las cuentas que ya lo tenían. */
export type CambiosDeAgente = Partial<Omit<Agente, "id" | "channelIds" | "state">> & { state?: Exclude<EstadoAgente, "ASSIST"> };

export interface TurnoDePrueba {
  role: "user" | "assistant";
  content: string;
}

export const agentesService = {
  list: () => api.get<Agente[]>("/ai/agents"),
  create: (name: string) => api.post<Agente>("/ai/agents", { name }),
  update: (id: string, cambios: CambiosDeAgente) => api.put<Agente>(`/ai/agents/${id}`, cambios),
  setChannels: (id: string, channelIds: string[]) => api.put<Agente>(`/ai/agents/${id}/channels`, { channelIds }),
  duplicate: (id: string) => api.post<Agente>(`/ai/agents/${id}/duplicate`, {}),
  remove: (id: string) => api.delete<{ deleted: boolean }>(`/ai/agents/${id}`),
  preview: (id: string, message: string, history: TurnoDePrueba[]) => api.post<{ reply: string; handoff: boolean; handoffReason: string | null }>(`/ai/agents/${id}/preview`, { message, history }),
};
