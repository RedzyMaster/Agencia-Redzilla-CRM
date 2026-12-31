import { api } from "@/lib/api/client";
import type { Broadcast, BroadcastsAccess, ConfirmacionDeArchivo, DefinicionDeDifusion, Destinatario, DifusionDefinida, EnvioDeDifusion, FiltroDelResumen, FiltroDeDestinatarios, InformeDeDifusion, LecturaDeArchivo, ResumenDeDifusiones, VistaPreviaDeDifusion } from "../types";

export const broadcastsService = {
  access: () => api.get<BroadcastsAccess>("/broadcasts/access"),
  list: () => api.get<{ broadcasts: Broadcast[] }>("/broadcasts").then((r) => r.broadcasts),
  overview: (f: FiltroDelResumen = {}) => {
    const q = new URLSearchParams(Object.entries(f).filter((e): e is [string, string] => !!e[1])).toString();
    return api.get<ResumenDeDifusiones>(`/broadcasts/overview${q ? `?${q}` : ""}`);
  },
  detail: (id: string) => api.get<DifusionDefinida>(`/broadcasts/${encodeURIComponent(id)}`),
  report: (id: string) => api.get<InformeDeDifusion>(`/broadcasts/${encodeURIComponent(id)}/report`),
  recipients: (id: string, filter: FiltroDeDestinatarios, cursor?: string) => api.get<{ recipients: Destinatario[]; nextCursor: string | null }>(`/broadcasts/${encodeURIComponent(id)}/recipients?filter=${filter}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  export: (id: string) => api.get<{ name: string; content: string }>(`/broadcasts/${encodeURIComponent(id)}/export`),
  /** Manda la plantilla a un número, para verla antes. */
  test: (envio: Pick<DefinicionDeDifusion, "channelId" | "template" | "variables" | "mediaFileId"> & { phone: string }) => api.post<{ sent: true }>("/broadcasts/test", envio),
  cancel: (id: string) => api.post<Broadcast>(`/broadcasts/${id}/cancel`),
  /** No escribe nada en el servidor: solo cuenta. */
  preview: (definicion: DefinicionDeDifusion) => api.post<VistaPreviaDeDifusion>("/broadcasts/preview", definicion),
  /** Lee el archivo (campo `file`) y devuelve títulos, muestra y columnas sugeridas; todavía no crea contactos. */
  leerArchivo: (archivo: File) => {
    const formulario = new FormData();
    formulario.append("file", archivo, archivo.name);
    return api.post<LecturaDeArchivo>("/broadcasts/imports/read", formulario);
  },
  /** Crea los contactos del archivo con las columnas elegidas (por título). */
  confirmarArchivo: (importId: string, columnas: { phoneColumn: string; nameColumn?: string }) => api.post<ConfirmacionDeArchivo>(`/broadcasts/imports/${encodeURIComponent(importId)}/confirm`, columnas),
  /** Descarta una carga leída que no se confirmó (libera su lugar entre las 20 sin terminar). Una confirmada responde 409. */
  descartarArchivo: (importId: string) => api.delete<void>(`/broadcasts/imports/${encodeURIComponent(importId)}`),
  /** Sin `at` envía ahora; con `at` programa. */
  create: (envio: EnvioDeDifusion) => api.post<Broadcast>("/broadcasts", envio),
};
