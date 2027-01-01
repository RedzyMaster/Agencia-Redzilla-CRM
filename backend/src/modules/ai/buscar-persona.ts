/** A quién del equipo se refiere un nombre escrito como sea («Fer martines» → Fernando Martínez Gómez). */
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'don', 'dona', 'sr', 'sra']);

const palabras = (nombre: string) =>
  nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((p) => p && !PARTICULAS.has(p))
    // Se oyen igual: «Gomes» es «Gómez».
    .map((p) => p.replaceAll('z', 's').replaceAll('v', 'b'));

/** A una letra de distancia (cambiada, sobrante o faltante). */
function casi(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}

/** «Daniel» y «Daniela», «Mario» y «María» son dos personas, no un error al escribir. */
const otroGenero = (a: string, b: string) => a === `${b}a` || b === `${a}a` || (a.length === b.length && a.slice(0, -1) === b.slice(0, -1) && /^(ao|oa)$/.test(a.slice(-1) + b.slice(-1)));

/** Un nombre corto a medias («Fer») solo vale acompañado de otra palabra; una letra cambiada, solo en palabras largas. */
const parecida = (dicha: string, real: string, acompanada: boolean) =>
  dicha === real || (!otroGenero(dicha, real) && ((real.startsWith(dicha) && dicha.length >= (acompanada ? 3 : 4)) || (dicha.length >= 6 && casi(dicha, real))));

/**
 * A quién del equipo le anunció la respuesta al cliente («te paso con Camilo»): nombre completo, o el de pila detrás de «con» o
 * «a», para no confundirlo con el saludo a un cliente que se llame igual. Si pueden ser varias, ninguna.
 */
export function asesorNombrado<T extends { name: string }>(respuesta: string, equipo: T[]): T | null {
  const llano = (t: string) => ` ${t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join(' ')} `;
  const texto = llano(respuesta);
  const tras = (nombre: string) => ['con', 'a', 'asesor', 'asesora'].some((antes) => texto.includes(` ${antes} ${nombre} `));
  const nombrados = equipo.filter((p) => {
    const completo = llano(p.name).trim();
    const pila = completo.split(' ')[0];
    // Un nombre completo de varias palabras no se confunde con un saludo al cliente.
    return (completo !== pila && texto.includes(` ${completo} `)) || tras(completo) || tras(pila);
  });
  return nombrados.length === 1 ? nombrados[0]! : null;
}

/** La única persona a la que puede referirse; `null` si no es ninguna o pueden ser varias: no se adivina. */
export function buscarPersona<T extends { name: string }>(dicho: string, equipo: T[]): T | null {
  const buscadas = palabras(dicho);
  if (!buscadas.length) return null;
  const exactas = equipo.filter((p) => palabras(p.name).join(' ') === buscadas.join(' '));
  if (exactas.length) return exactas.length === 1 ? exactas[0]! : null;
  const conTodas = (vale: (dicha: string, real: string) => boolean) =>
    equipo.filter((p) => {
      const libres = palabras(p.name);
      return buscadas.every((b) => {
        const i = libres.findIndex((real) => vale(b, real));
        if (i < 0) return false;
        libres.splice(i, 1);
        return true;
      });
    });
  // Quien tiene las palabras tal cual gana a quien solo se parece.
  const tal = conTodas((a, b) => a === b);
  const posibles = tal.length ? tal : conTodas((a, b) => parecida(a, b, buscadas.length > 1));
  return posibles.length === 1 ? posibles[0]! : null;
}
