import type { VistaPreviaItem } from "../api/redzy.service";
import type { Turno } from "../store/conversacion.store";

/** Tope de la frase que acepta el servidor. */
const MAX_FRASE = 600;

/** Espera un «sí», o un dato que la destrabe. Lo que el rol no permite no espera nada. */
const esperaRespuesta = (i: VistaPreviaItem) => !!i.approved || (!!i.blocked && !i.blocked.startsWith("Tu rol"));

/** Si de la propuesta queda algo por hacer o por descartar: entonces lleva «Cancelar». */
export const quedaPendiente = (items: VistaPreviaItem[]) => items.some((i) => esperaRespuesta(i) || !!i.href);

/**
 * El turno de Redzy que quedó esperando respuesta (preguntó, o propuso y no se ha hecho nada). `null` si lo siguiente es un
 * pedido nuevo: tras algo que solo informa, algo que se canceló o algo de lo que ya se hizo una parte.
 */
export function turnoPendiente(turnos: Turno[]) {
  for (let i = turnos.length - 1; i >= 0; i--) {
    const t = turnos[i]!;
    // Un fallo no cambia de qué se venía hablando.
    if (t.de === "persona" || t.tipo === "error") continue;
    if (!t.viva || (t.tipo !== "pregunta" && t.tipo !== "propuesta")) return null;
    const espera = t.tipo === "pregunta" || t.items.some(esperaRespuesta);
    return espera && t.peticion.camino === "pedir" ? { id: t.id, tipo: t.tipo, texto: t.peticion.texto } : null;
  }
  return null;
}

/** Lo que se pidió en ese turno: lo que se escriba después se junta con ello. */
export const pedidoPendiente = (turnos: Turno[]): string | null => turnoPendiente(turnos)?.texto ?? null;

/** Lo que se le manda al responder: lo pedido antes más la respuesta. Si no cabe devuelve `null`: nunca se recorta a escondidas. */
export function conRespuesta(anterior: string, respuesta: string) {
  const junto = `${anterior}\nY aclaro: ${respuesta}`;
  return junto.length <= MAX_FRASE ? junto : null;
}
