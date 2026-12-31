import type { Message } from "../types";

export interface ErrorDeConversacion {
  id: string;
  createdAt: string;
  titulo: string;
  detalle: string;
  /** Lo que pasó dicho en palabras claras, cuando se reconoce el motivo. */
  explicacion?: string;
}

/** Cómo se llama lo que se intentó mandar, para decir «Audio no enviado», «Video no enviado»… */
const QUE_SE_MANDABA: Record<Message["type"], string> = {
  TEXT: "Mensaje",
  IMAGE: "Imagen",
  AUDIO: "Audio",
  VIDEO: "Video",
  DOCUMENT: "Documento",
  TEMPLATE: "Plantilla",
  NOTE: "Nota",
  LOCATION: "Ubicación",
  INTERACTIVE: "Mensaje con botones",
  CALL: "Llamada",
  UNSUPPORTED: "Mensaje",
};

/**
 * Motivos conocidos de Meta/WhatsApp (por su código o por su texto) explicados en español sencillo. El primero que coincide gana;
 * si ninguno coincide, la tabla solo muestra el motivo tal como lo guardó el servidor.
 */
const EXPLICACIONES: { patron: RegExp; texto: string }[] = [
  { patron: /131026|undeliverable|not a whatsapp|no whatsapp/i, texto: "El número no tiene WhatsApp, está mal escrito o no aceptó los términos de WhatsApp." },
  { patron: /131047|re-?engagement|24 ?h(our)?s?|ventana/i, texto: "Pasaron más de 24 horas desde que el cliente escribió: solo se puede enviar una plantilla aprobada." },
  { patron: /131049|ecosystem|healthy/i, texto: "Meta limitó este mensaje de marketing para cuidar la experiencia del cliente. Prueba más tarde o con otra plantilla." },
  { patron: /131048|spam rate|131056|pair rate/i, texto: "Se enviaron demasiados mensajes al mismo número o con baja calidad: Meta pidió esperar." },
  { patron: /130429|rate limit|throughput/i, texto: "Se están enviando demasiados mensajes por segundo. Se puede reintentar en un momento." },
  { patron: /131051|unsupported message type/i, texto: "WhatsApp no admite ese tipo de mensaje para este número." },
  { patron: /131052|131053|media (download|upload)|media file|file too large|too large/i, texto: "El archivo no se pudo subir o descargar: puede pesar demasiado o ser de un formato que WhatsApp no acepta." },
  { patron: /132001|template name does not exist|template does not exist/i, texto: "La plantilla no existe o no está aprobada en ese idioma." },
  { patron: /132012|132000|parameter|param(s)? (format|number)/i, texto: "Los datos que llenan la plantilla no coinciden con lo que pide: falta o sobra algún campo." },
  { patron: /132015|132016|paused|disabled/i, texto: "Meta pausó o desactivó esta plantilla por mala calidad. Hay que crear o editar otra." },
  { patron: /132005|132007|text too long|content policy|format policy/i, texto: "El texto de la plantilla es muy largo o incumple las reglas de formato de Meta." },
  { patron: /131031|account (has been )?(locked|restricted)/i, texto: "La cuenta de WhatsApp Business está bloqueada o restringida por Meta." },
  { patron: /131042|payment|billing/i, texto: "Hay un problema de pago con la cuenta de WhatsApp Business en Meta." },
  { patron: /133010|not registered|phone number not/i, texto: "El número de WhatsApp de la empresa no está registrado o conectado." },
  { patron: /\b190\b|access token|session has expired|oauth/i, texto: "La conexión con WhatsApp venció: hay que volver a conectar el canal." },
  { patron: /no recipient|sin destinatario/i, texto: "Esta persona no tiene un número o identificador para este canal." },
];

function explicar(detalle: string): string | undefined {
  return EXPLICACIONES.find((x) => x.patron.test(detalle))?.texto;
}

/** Lo que recibimos y no llegó completo, según el tipo original que dice Meta. */
const LO_RECIBIDO: Record<string, string> = {
  video: "Video",
  image: "Imagen",
  audio: "Audio",
  document: "Documento",
  sticker: "Sticker",
};

/**
 * Los errores de una conversación para el bloque «Errores» de la ficha, del más nuevo al más viejo: lo que enviamos y falló
 * (con el motivo que guardó el servidor) y lo que recibimos y Meta marcó como no compatible (con su aviso y su código).
 */
export function erroresDeLaConversacion(mensajes: Message[]): ErrorDeConversacion[] {
  const errores: ErrorDeConversacion[] = [];
  for (const m of mensajes) {
    if (m.direction === "OUTBOUND" && m.status === "FAILED") {
      const detalle = m.error?.trim() || "Sin motivo guardado";
      errores.push({ id: m.id, createdAt: m.createdAt, titulo: `${QUE_SE_MANDABA[m.type] ?? "Mensaje"} no enviado`, detalle, explicacion: explicar(detalle) });
      continue;
    }
    const p = m.payload as { kind?: string; originalType?: string; errorCode?: number; errorTitle?: string } | null | undefined;
    if (m.direction === "INBOUND" && p?.kind === "unsupported") {
      const que = (p.originalType && LO_RECIBIDO[p.originalType]) || "Mensaje";
      const aviso = p.errorTitle?.trim();
      errores.push({
        id: m.id,
        createdAt: m.createdAt,
        titulo: `${que} recibido que no llegó completo`,
        detalle: aviso ? (p.errorCode ? `${aviso} (${p.errorCode})` : aviso) : "WhatsApp no lo entregó y no dio motivo",
        explicacion: explicar(`${p.errorCode ?? ""} ${aviso ?? ""}`),
      });
    }
  }
  return errores.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
