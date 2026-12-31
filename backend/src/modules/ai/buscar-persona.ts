/** A quién del equipo se refiere un nombre escrito como sea («Fer martines» → Fernando Martínez Gómez). */
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'don', 'dona', 'sr', 'sra']);

const palabras = (nombre: string) =>
  nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((p) => p && !PARTICULAS.has(p));

/** A una letra de distancia (cambiada, sobrante o faltante). */
function casi(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}

const parecida = (dicha: string, real: string) => dicha === real || (dicha.length >= 3 && real.startsWith(dicha)) || (dicha.length >= 4 && casi(dicha, real));

/** La única persona a la que puede referirse; `null` si no es ninguna o pueden ser varias: no se adivina. */
export function buscarPersona<T extends { name: string }>(dicho: string, equipo: T[]): T | null {
  const buscadas = palabras(dicho);
  if (!buscadas.length) return null;
  const exactas = equipo.filter((p) => palabras(p.name).join(' ') === buscadas.join(' '));
  if (exactas.length) return exactas.length === 1 ? exactas[0]! : null;
  const posibles = equipo.filter((p) => {
    const libres = palabras(p.name);
    return buscadas.every((b) => {
      const i = libres.findIndex((real) => parecida(b, real));
      if (i < 0) return false;
      libres.splice(i, 1);
      return true;
    });
  });
  return posibles.length === 1 ? posibles[0]! : null;
}
