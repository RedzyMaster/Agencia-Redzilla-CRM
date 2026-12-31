import { clientTurns, realQuote } from './agent.quotes.js';

/**
 * Lo que la IA ya mandó en el chat no vuelve a salir porque sí: hace falta que, después de ese envío, el cliente lo nombre
 * o que la IA señale la frase con la que lo volvió a pedir. El primer envío no pasa por aquí.
 */
type Historial = (Parameters<typeof clientTurns>[0][number] & { status?: string | null; payload?: unknown })[];

const enviadoComo = (m: Historial[number]) => (m.direction === 'OUTBOUND' && m.status !== 'FAILED' ? (m.payload as { agentFile?: string } | null)?.agentFile : undefined);

/** Sin tildes ni mayúsculas, partido en palabras. */
const palabras = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u);

/** Una ubicación casi nunca se pide por su nombre. */
const PIDE_EL_LUGAR = ['direccion', 'ubicacion', 'donde', 'mapa'];

/** El cliente dijo alguna palabra propia del nombre («catálogo» en «Catálogo de tareas.pdf») o, de un lugar, la dirección. */
function loNombra({ name: nombre, kind }: { name: string; kind?: string }, dicho: string[]): boolean {
  const propias = palabras(nombre.replace(/\.[a-z0-9]{2,4}$/i, '')).filter((p) => p.length >= 4 && p !== 'para');
  const oidas = new Set(dicho.flatMap(palabras));
  return [...propias, ...(kind === 'LOCATION' ? PIDE_EL_LUGAR : [])].some((p) => oidas.has(p));
}

export const hayEnviados = (history: Historial) => history.some((m) => !!enviadoComo(m));

export function sinRepetidos<T extends { code: string; name: string; kind?: string }>(elegidos: T[], history: Historial, otraVez: { code: string; quote: string }[] | null | undefined): T[] {
  return elegidos.filter((archivo) => {
    const ultimo = history.findLastIndex((m) => enviadoComo(m) === archivo.name);
    if (ultimo < 0) return true;
    const dicho = clientTurns(history.slice(ultimo + 1));
    return loNombra(archivo, dicho) || (otraVez ?? []).some((p) => p.code.trim().toUpperCase() === archivo.code && !!realQuote(p.quote, dicho));
  });
}
