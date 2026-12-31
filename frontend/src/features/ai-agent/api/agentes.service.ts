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
  /** Lo que puede hacer en el CRM. Vacío: solo conversa. */
  actions: AccionDeAgente[];
  /** Con una persona en el chat: true = Redzy se pausa; false = sigue atendiendo. */
  pauseOnHumanReply: boolean;
  naturalConversation: boolean;
  /** Archivos ya leídos. */
  readFiles: number;
}

export type AccionDeAgente = "STAGE" | "REMINDER" | "DATA" | "ASSIGN" | "OFF";

export interface ArchivoDelAgente {
  id: string;
  name: string;
  /** KNOWLEDGE: lo que sabe. SEND: lo que puede enviar. */
  use?: "KNOWLEDGE" | "SEND";
  kind: "TEXT" | "DOCUMENT" | "IMAGE" | "AUDIO" | "VIDEO" | "LOCATION" | "WEB";
  /** Solo en un sitio web: cómo quedó cada página. */
  web?: { todo: boolean; paginas: { url: string; estado: "READY" | "CUT" | "FAILED"; motivo?: string }[] } | null;
  whenToSend?: string | null;
  lat?: number | null;
  lng?: number | null;
  address?: string | null;
  sizeBytes: number | null;
  status: "READING" | "READY" | "FAILED";
  readError: string | null;
  /** Leído, pero no cabe en lo que la IA recibe: en parte (CUT) o nada (OUT). */
  left?: "CUT" | "OUT" | null;
}

/** ASSIST no se elige: solo lo conservan las cuentas que ya lo tenían. */
export type CambiosDeAgente = Partial<Omit<Agente, "id" | "channelIds" | "state" | "readFiles">> & { state?: Exclude<EstadoAgente, "ASSIST"> };

export interface TurnoDePrueba {
  role: "user" | "assistant";
  content: string;
}

/** Lo que se le manda a la prueba: un mensaje o un punto del mapa. */
export type EntradaDePrueba = { message: string } | { location: { lat: number; lng: number } };

export const agentesService = {
  list: () => api.get<Agente[]>("/ai/agents"),
  create: (name: string) => api.post<Agente>("/ai/agents", { name }),
  update: (id: string, cambios: CambiosDeAgente) => api.put<Agente>(`/ai/agents/${id}`, cambios),
  setChannels: (id: string, channelIds: string[]) => api.put<Agente>(`/ai/agents/${id}/channels`, { channelIds }),
  duplicate: (id: string) => api.post<Agente>(`/ai/agents/${id}/duplicate`, {}),
  remove: (id: string) => api.delete<{ deleted: boolean }>(`/ai/agents/${id}`),
  files: (id: string) => api.get<ArchivoDelAgente[]>(`/ai/agents/${id}/files`),
  uploadFile: (id: string, file: File, use: "KNOWLEDGE" | "SEND" = "KNOWLEDGE") => api.upload<ArchivoDelAgente>(`/ai/agents/${id}/files${use === "SEND" ? "?use=SEND" : ""}`, file, { headers: { "x-file-name": encodeURIComponent(file.name) } }),
  addSite: (id: string, sitio: { urls: string[]; todo: boolean }) => api.post<ArchivoDelAgente>(`/ai/agents/${id}/files/website`, sitio),
  addLocation: (id: string, lugar: { name: string; lat: number; lng: number; address?: string; whenToSend: string }) => api.post<ArchivoDelAgente>(`/ai/agents/${id}/files/location`, lugar),
  editFile: (id: string, fileId: string, cambios: { whenToSend?: string; name?: string }) => api.patch<ArchivoDelAgente>(`/ai/agents/${id}/files/${fileId}`, cambios),
  retryFile: (id: string, fileId: string) => api.post<ArchivoDelAgente>(`/ai/agents/${id}/files/${fileId}/retry`, {}),
  removeFile: (id: string, fileId: string) => api.delete<{ deleted: boolean }>(`/ai/agents/${id}/files/${fileId}`),
  /** `sent` es lo que leyó la IA: así se recuerda en el siguiente turno. */
  preview: (id: string, entrada: EntradaDePrueba, history: TurnoDePrueba[]) => api.post<{ reply: string; sent: string; handoff: boolean; handoffReason: string | null; files?: { name: string; kind: ArchivoDelAgente["kind"] }[]; /** Lo que haría en el CRM. */ actions?: string[] }>(`/ai/agents/${id}/preview`, { ...entrada, history }),
  previewFile: (id: string, file: File) => api.upload<{ ok: true; content: string } | { ok: false; reason: string }>(`/ai/agents/${id}/preview/file`, file),
};
