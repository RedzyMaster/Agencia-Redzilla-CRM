import type { PersonSource } from "@/features/contacts/types";
import type { ConversationDetail } from "../types";

export interface OrigenDelChat {
  /** Llegó por algo de Meta (anuncio o publicación): se distingue de quien escribió directo. */
  deMeta: boolean;
  titulo: string;
  detalle: string;
  anuncio?: string;
  texto?: string;
  idDelAnuncio?: string;
  enlace?: string;
}

const DIRECTO: Record<Exclude<PersonSource, "META_AD">, [titulo: string, detalle: string]> = {
  WHATSAPP: ["WhatsApp directo", "Escribió al número, sin pasar por un anuncio"],
  INSTAGRAM: ["Instagram", "Escribió por mensaje directo"],
  MESSENGER: ["Messenger", "Escribió por mensaje directo"],
  TELEGRAM: ["Telegram", "Escribió por mensaje directo"],
  TIKTOK: ["TikTok", "Escribió por mensaje directo"],
  WEBCHAT: ["Chat de la página web", "Escribió desde tu sitio"],
  IMPORT: ["Lista importada", "El equipo lo cargó desde un archivo"],
  MANUAL: ["Añadido a mano", "Lo creó alguien del equipo"],
  API: ["Otra aplicación", "Lo creó un sistema conectado a Redzy"],
};

/** De dónde llegó: manda el anuncio de este chat; si no trae, el primer origen guardado del contacto; si tampoco, el canal. */
export function origenDelChat(c: Pick<ConversationDetail, "referral" | "channel">, primerOrigen?: PersonSource | null): OrigenDelChat {
  const r = c.referral;
  if (r) {
    const publicacion = r.source_type === "post";
    return {
      deMeta: true,
      titulo: publicacion ? "Publicación de Meta" : "Meta Ads",
      detalle: publicacion ? "Escribió desde una publicación" : "Escribió desde un anuncio",
      anuncio: r.headline || undefined,
      texto: r.body || undefined,
      idDelAnuncio: r.source_id || undefined,
      // El enlace viene del mensaje recibido: solo se ofrece si es una dirección web segura.
      enlace: r.source_url && /^https:\/\//i.test(r.source_url) ? r.source_url : undefined,
    };
  }
  if (primerOrigen === "META_AD") return { deMeta: true, titulo: "Meta Ads", detalle: "Llegó la primera vez por un anuncio" };
  const [titulo, detalle] = (primerOrigen && DIRECTO[primerOrigen]) || (DIRECTO as Record<string, [string, string]>)[c.channel.type] || [c.channel.name, "Escribió directo"];
  return { deMeta: false, titulo, detalle };
}
