/** Un punto del resumen: con título («Necesidad») o solo texto. */
export interface PuntoDelResumen {
  titulo?: string;
  texto: string;
}

const MARCA = "\u0001";
/** Títulos que Redzy usa sin negrita. Solo estos: así «Nota: 10:30» dentro de una frase no se parte. */
const CONOCIDOS = /^(cliente|quién es|necesidad|qué necesita|datos(?: proporcionados)?|objeciones|siguiente paso(?: sugerido)?)\s*:\s*(.*)$/i;

/**
 * Convierte lo que escribió la IA en puntos legibles. Los resúmenes ya guardados traen marcas de Markdown
 * («**Cliente:** … - **Necesidad:** …», a veces todo en un renglón); aquí se quitan sin perder el texto.
 */
export function puntosDelResumen(resumen: string): PuntoDelResumen[] {
  const renglones = resumen
    .replace(/\r/g, "")
    // El encabezado que repite el título de la pantalla sobra.
    .replace(/^\s*(?:#+\s*)?\*\*\s*resumen[^*\n]*\*\*:?/i, "")
    .replace(/\*\*\s*([^*\n:]+?)\s*(?::\s*\*\*|\*\*\s*:)\s*/g, `\n${MARCA}$1: `)
    .replace(/\*\*|__|`/g, "")
    .split("\n");
  const puntos: PuntoDelResumen[] = [];
  for (const renglon of renglones) {
    const limpio = renglon
      .trim()
      .replace(/^(?:[-•*>]+|#+|\d+[.)])\s+/, "")
      .replace(/\s+[-•]$/, "")
      .trim();
    if (!limpio || /^[-•*]+$/.test(limpio)) continue;
    const partes = limpio.startsWith(MARCA) ? /^([^:]+):\s*(.*)$/.exec(limpio.slice(1)) : CONOCIDOS.exec(limpio);
    if (!partes) puntos.push({ texto: limpio.replaceAll(MARCA, "") });
    else if (partes[2].trim()) puntos.push({ titulo: partes[1].trim(), texto: partes[2].trim() });
  }
  return puntos;
}

export const esSiguientePaso = (p: PuntoDelResumen) => /^siguiente paso/i.test(p.titulo ?? "");
