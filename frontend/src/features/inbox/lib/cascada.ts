import type { Message } from "../types";

/** Lugar de un mensaje en su tanda: solo el primero lleva la punta, y la hora no se repite si el siguiente dice lo mismo. */
export interface LugarEnCascada {
  primero: boolean;
  conHora: boolean;
}

type Parte = Pick<Message, "id" | "type" | "direction" | "senderType" | "senderUserId" | "senderName" | "status" | "createdAt" | "starredAt">;

const autor = (m: Parte) => `${m.direction}|${m.senderType}|${m.senderUserId ?? m.senderName ?? ""}`;
const minuto = (m: Parte) => Math.floor(new Date(m.createdAt).getTime() / 60_000);

/** Agrupa los mensajes seguidos de una misma persona, como en WhatsApp. Una nota o el aviso de «mensajes nuevos» (`corteEn`) cortan la tanda. */
export function enCascada(mensajes: readonly Parte[], corteEn?: string | null): Map<string, LugarEnCascada> {
  const lugares = new Map<string, LugarEnCascada>();
  const sigueLaTanda = (a: Parte | undefined, b: Parte | undefined) => !!a && !!b && a.type !== "NOTE" && b.type !== "NOTE" && b.id !== corteEn && autor(a) === autor(b);
  mensajes.forEach((m, i) => {
    const siguiente = mensajes[i + 1];
    const repetida = sigueLaTanda(m, siguiente) && minuto(m) === minuto(siguiente) && m.status === siguiente.status && !m.starredAt;
    lugares.set(m.id, { primero: !sigueLaTanda(mensajes[i - 1], m), conHora: !repetida });
  });
  return lugares;
}
