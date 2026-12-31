import { clientTurns, realQuote } from './agent.quotes.js';

/**
 * Lo que la IA ya mandó en el chat no vuelve a salir porque sí: hace falta que, después de ese envío, el cliente lo nombre
 * o que la IA señale la frase con la que lo volvió a pedir. El primer envío no pasa por aquí.
 */
type Historial = (Parameters<typeof clientTurns>[0][number] & { status?: string | null; payload?: unknown })[];

const enviadoComo = (m: Historial[number]) => (m.direction === 'OUTBOUND' && m.status !== 'FAILED' ? (m.payload as { agentFile?: string } | null)?.agentFile : undefined);

/** Sin tildes ni mayúsculas, partido en palabras. */
const palabras = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u);

/** Pedir de nuevo sin nombrar nada: «reenvíalo», «no me llegó», «mándalo otra vez». */
const PIDE_REPETIR = /reenv|no me (ha )?llego|(mand|envi|pas)\w* (otra vez|de nuevo)/;
/** Lo nombra para decir que ya lo tiene. */
const YA_LO_TIENE = /gracias|ya (lo |la )?(vi|recibi|tengo)|ya me llego/;
/** Una ubicación casi nunca se pide por su nombre. */
const PIDE_EL_LUGAR = /\b(direccion|ubicacion|mapa)\b|\bdonde (queda|estan)/;

const plano = (texto: string) => palabras(texto).filter(Boolean).join(' ');

/** El cliente lo pide con sus palabras: pide repetirlo, lo nombra por lo principal («catálogo») o, de un lugar, pregunta dónde. */
function loPide({ name, kind }: { name: string; kind?: string }, dicho: string[]): boolean {
  const principal = palabras(name.replace(/\.[a-z0-9]{2,4}$/i, '')).find((p) => p.length >= 4 && p !== 'para');
  return dicho.map(plano).some((texto) => {
    if (PIDE_REPETIR.test(texto)) return true;
    if (YA_LO_TIENE.test(texto)) return false;
    return (!!principal && texto.split(' ').includes(principal)) || (kind === 'LOCATION' && PIDE_EL_LUGAR.test(texto));
  });
}

export const hayEnviados = (history: Historial) => history.some((m) => !!enviadoComo(m));

export function sinRepetidos<T extends { code: string; name: string; kind?: string }>(elegidos: T[], history: Historial, otraVez: { code: string; quote: string }[] | null | undefined): T[] {
  return elegidos.filter((archivo) => {
    const ultimo = history.findLastIndex((m) => enviadoComo(m) === archivo.name);
    if (ultimo < 0) return true;
    const dicho = clientTurns(history.slice(ultimo + 1));
    return loPide(archivo, dicho) || (otraVez ?? []).some((p) => p.code.trim().toUpperCase() === archivo.code && !!realQuote(p.quote, dicho));
  });
}
