import type { ConversationListItem } from "../types";

/** Los plazos que puede tener un chat: tres relojes distintos, cada uno con su propio nombre. */
export type TipoDePlazo = "primera" | "siguiente" | "resolucion";
export interface Plazo {
  tipo: TipoDePlazo;
  vencido: boolean;
  texto: string;
}

type ConPlazos = Pick<ConversationListItem, "status" | "slaDueAt" | "firstResponseAt"> & { resolutionDueAt?: string | null };

const hora = (d: Date) => d.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
const fechaYHora = (d: Date, ahora: Date) =>
  d.toDateString() === ahora.toDateString() ? hora(d) : d.toLocaleString("es-CO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * Qué plazos corren en un chat y si ya se vencieron. El de respuesta es «primera» mientras nadie del equipo ha respondido
 * y «siguiente» después; el de resolución solo existe si la cuenta lo configuró. Un chat resuelto no tiene plazos.
 */
export function plazosDelChat(c: ConPlazos, ahora: Date = new Date()): Plazo[] {
  if (c.status === "RESOLVED") return [];
  const plazos: Plazo[] = [];
  if (c.slaDueAt) {
    const tipo: TipoDePlazo = c.firstResponseAt ? "siguiente" : "primera";
    const limite = new Date(c.slaDueAt);
    const vencido = limite < ahora;
    const nombre = tipo === "primera" ? "Primera respuesta" : "Siguiente respuesta";
    plazos.push({ tipo, vencido, texto: vencido ? `${nombre} vencida` : `${tipo === "primera" ? "Primera respuesta" : "Responder"} antes de ${hora(limite)}` });
  }
  if (c.resolutionDueAt) {
    const limite = new Date(c.resolutionDueAt);
    const vencido = limite < ahora;
    plazos.push({ tipo: "resolucion", vencido, texto: vencido ? "Plazo de resolución vencido" : `Resolver antes de ${fechaYHora(limite, ahora)}` });
  }
  return plazos;
}

/** Desde cuándo la cuenta regresiva de la fila se pone roja y desde cuándo late. */
export const URGENTE_MS = 15 * 60_000;
export const MUY_URGENTE_MS = 5 * 60_000;
/** Cuánto tiempo se queda la etiqueta «Vencida hace…» en la fila después de vencer el plazo. */
export const VENCIDA_VISIBLE_MS = 60 * 60_000;

/** «2 h 5 min», «12 min», «menos de 1 min»: lo que falta para que venza el plazo de respuesta. */
export function cuentaRegresiva(ms: number): string {
  const minutos = Math.ceil(ms / 60_000);
  if (ms < 60_000) return "menos de 1 min";
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto ? `${horas} h ${resto} min` : `${horas} h`;
}

/** Para la lista: un chat abierto con cualquiera de sus plazos pasado. */
export function estaVencido(c: ConPlazos, ahora: Date = new Date()): boolean {
  return c.status === "OPEN" && plazosDelChat(c, ahora).some((p) => p.vencido);
}
