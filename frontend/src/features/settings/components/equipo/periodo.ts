/** El rango de fechas de la ficha y cómo se reparten las conexiones por día. */
import type { FichaDeMiembro } from "@/features/team";

export const ATAJOS = ["Hoy", "Ayer", "7 días", "15 días", "30 días"] as const;
export type Atajo = (typeof ATAJOS)[number];

export interface Rango {
  from: string;
  to: string;
}

export function rangoDe(atajo: Atajo, ahora = new Date()): Rango {
  const inicio = (diasAtras: number) => new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - diasAtras);
  if (atajo === "Ayer") return { from: inicio(1).toISOString(), to: new Date(inicio(0).getTime() - 1).toISOString() };
  const atras = atajo === "Hoy" ? 0 : Number.parseInt(atajo, 10) - 1;
  // Hasta el final de hoy, no hasta este instante: así entra lo que pase con la ficha abierta.
  return { from: inicio(atras).toISOString(), to: new Date(inicio(-1).getTime() - 1).toISOString() };
}

export interface Dia {
  clave: string;
  fecha: Date;
  /** Tramos conectados, en porcentaje del día. */
  tramos: { desde: number; ancho: number }[];
  primera: Date;
  ultima: Date;
  sigue: boolean;
}

const DIA = 86_400_000;

/** Los días con conexión dentro del rango, del más reciente al más antiguo. */
export function diasConectados({ before, changes }: FichaDeMiembro["connections"], { from, to }: Rango, ahora = new Date()): Dia[] {
  const fin = Math.min(new Date(to).getTime(), ahora.getTime());
  const tramos: [number, number, boolean][] = [];
  let abierto: number | null = before === "ONLINE" ? new Date(from).getTime() : null;
  for (const c of changes) {
    const t = new Date(c.at).getTime();
    if (c.presence === "ONLINE") abierto ??= t;
    else if (abierto !== null) {
      tramos.push([abierto, t, false]);
      abierto = null;
    }
  }
  if (abierto !== null && fin > abierto) tramos.push([abierto, fin, fin === ahora.getTime()]);

  const dias = new Map<string, Dia>();
  for (const [a, b, sigue] of tramos) {
    // Un tramo que cruza la medianoche se parte en cada día que toca.
    for (let t = a; t < b; ) {
      const d = new Date(t);
      const cero = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      const corte = Math.min(b, cero + DIA);
      const clave = new Date(cero).toDateString();
      const dia = dias.get(clave) ?? { clave, fecha: new Date(cero), tramos: [], primera: d, ultima: d, sigue: false };
      dia.tramos.push({ desde: ((t - cero) / DIA) * 100, ancho: Math.max(((corte - t) / DIA) * 100, 0.8) });
      dia.ultima = new Date(corte);
      dia.sigue ||= sigue && corte === b;
      dias.set(clave, dia);
      t = corte;
    }
  }
  return [...dias.values()].sort((x, y) => y.fecha.getTime() - x.fecha.getTime());
}
