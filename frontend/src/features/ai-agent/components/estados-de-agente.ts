import { Eye, FlaskConical, LifeBuoy, Power, Zap, type LucideIcon } from "lucide-react";
import type { Agente, EstadoAgente } from "../api/agentes.service";

export const ESTADOS: Record<EstadoAgente, { etiqueta: string; que: string; tono: string; icono: LucideIcon }> = {
  OFF: { etiqueta: "Apagado", que: "No contesta a nadie: atiende tu equipo.", tono: "bg-surface-2 text-muted", icono: Power },
  TEST: { etiqueta: "Pruebas", que: "Contesta solo a los números de prueba.", tono: "bg-surface-2 text-foreground", icono: FlaskConical },
  REVIEW: { etiqueta: "Con revisión", que: "Propone la respuesta y una persona la envía o la corrige.", tono: "bg-warning/10 text-warning", icono: Eye },
  ACTIVE: { etiqueta: "Activo", que: "Contesta solo a tus clientes y pasa a una persona cuando hace falta.", tono: "bg-success/10 text-success", icono: Zap },
  ASSIST: { etiqueta: "Solo apoya", que: "Resume y sugiere al asesor; no le escribe al cliente.", tono: "bg-surface-2 text-foreground", icono: LifeBuoy },
};

/** Lo que falta para que el agente sirva, en el orden de los tres pasos. */
export function pasosQueFaltan(a: Pick<Agente, "instructions" | "knowledgeBase" | "channelIds" | "readFiles">) {
  return [!a.instructions.trim() && "cómo debe atender", !a.knowledgeBase.trim() && !a.readFiles && "qué debe saber", !a.channelIds.length && "dónde responde"].filter((x): x is string => !!x);
}

export const enLista = (cosas: string[]) => (cosas.length > 1 ? `${cosas.slice(0, -1).join(", ")} y ${cosas.at(-1)}` : (cosas[0] ?? ""));

/** Lo que pasa al borrar un agente, para pedir la confirmación. */
export function avisoDeBorrado(canales: (string | undefined)[]) {
  const nombres = canales.filter((c): c is string => !!c);
  return `${nombres.length ? `${enLista(nombres)} ${nombres.length === 1 ? "se queda" : "se quedan"} sin agente. ` : ""}Los chats y los mensajes se conservan.`;
}
