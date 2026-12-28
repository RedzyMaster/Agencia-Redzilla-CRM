import type { VistaPreviaItem } from "../api/redzy.service";
import type { Turno } from "../store/conversacion.store";

/** Tope de la frase que acepta el servidor. */
const MAX_FRASE = 600;

/** Espera un «sí», o un dato que la destrabe. Lo que el rol no permite no espera nada. */
const esperaRespuesta = (i: VistaPreviaItem) => !!i.approved || (!!i.blocked && !i.blocked.startsWith("Tu rol"));

/** Si de la propuesta queda algo por hacer o por descartar: entonces lleva «Cancelar». */
export const quedaPendiente = (items: VistaPreviaItem[]) => items.some((i) => esperaRespuesta(i) || !!i.href);

/**
 * Lo que se pidió y quedó esperando respuesta (preguntó, o propuso y no se ha hecho nada). `null` si lo siguiente es un
 * pedido nuevo: tras algo que solo informa, algo que se canceló o algo de lo que ya se hizo una parte.
 */
export function pedidoPendiente(turnos: Turno[]): string | null {
  for (let i = turnos.length - 1; i >= 0; i--) {
    const t = turnos[i]!;
    // Un fallo no cambia de qué se venía hablando.
    if (t.de === "persona" || t.tipo === "error") continue;
    const pendiente = t.tipo === "pregunta" || (t.tipo === "propuesta" && t.viva && t.items.some(esperaRespuesta));
    return pendiente && t.peticion.camino === "pedir" ? t.peticion.texto : null;
  }
  return null;
}

/** Lo que se le manda al responder: lo pedido antes más la respuesta. Si no cabe devuelve `null`: nunca se recorta a escondidas. */
export function conRespuesta(anterior: string, respuesta: string) {
  const junto = `${anterior}\nY aclaro: ${respuesta}`;
  return junto.length <= MAX_FRASE ? junto : null;
}
