/** Cuentas de Informes sin base de datos: país del teléfono, medianas, quién contestó y horario de atención. */

const PAISES: [string, string][] = [
  ['1809', 'República Dominicana'], ['1829', 'República Dominicana'], ['1849', 'República Dominicana'],
  ['502', 'Guatemala'], ['503', 'El Salvador'], ['504', 'Honduras'], ['505', 'Nicaragua'], ['506', 'Costa Rica'], ['507', 'Panamá'],
  ['591', 'Bolivia'], ['593', 'Ecuador'], ['595', 'Paraguay'], ['598', 'Uruguay'],
  ['34', 'España'], ['51', 'Perú'], ['52', 'México'], ['53', 'Cuba'], ['54', 'Argentina'], ['55', 'Brasil'], ['56', 'Chile'], ['57', 'Colombia'], ['58', 'Venezuela'],
  ['1', 'Estados Unidos y Canadá'],
];

export const SIN_PAIS = 'Sin país';

export function paisDelTelefono(telefono: string | null | undefined): string {
  const digitos = (telefono ?? '').replace(/\D/g, '');
  return PAISES.find(([indicativo]) => digitos.length > 7 && digitos.startsWith(indicativo))?.[1] ?? SIN_PAIS;
}

/** Los indicativos de un país, para filtrar en la base. */
export const indicativosDe = (pais: string) => PAISES.filter(([, nombre]) => nombre === pais).map(([i]) => i);
/** Los de República Dominicana también empiezan por 1: hay que sacarlos de Estados Unidos y Canadá. */
export const INDICATIVOS = PAISES.map(([i]) => i);

export function percentil(valores: number[], p: number): number | null {
  if (!valores.length) return null;
  const orden = [...valores].sort((a, b) => a - b);
  const i = (orden.length - 1) * p;
  const bajo = Math.floor(i);
  return orden[bajo] + (orden[Math.ceil(i)] - orden[bajo]) * (i - bajo);
}

export const porcentaje = (parte: number, todo: number) => (todo ? Math.round((parte / todo) * 100) : null);

export type Quien = 'ia' | 'paso' | 'equipo' | 'sin';

export function quienContesto(ia: boolean, persona: boolean): Quien {
  if (ia && persona) return 'paso';
  if (ia) return 'ia';
  return persona ? 'equipo' : 'sin';
}

/** Sin horario propio de la cuenta: lunes a sábado de 8:00 a 18:00. `dia` es 1 (lunes) a 7. */
export const enHorario = (dia: number, hora: number) => dia <= 6 && hora >= 8 && hora < 18;

/** Franjas del mapa de calor: mañana, mediodía, tarde y noche. */
export const franja = (hora: number) => (hora >= 6 && hora < 11 ? 0 : hora >= 11 && hora < 14 ? 1 : hora >= 14 && hora < 19 ? 2 : 3);

/** Cubetas del tiempo de espera, en minutos: menos de 1, 1–5, 5–15, 15–60 y más de 60. */
export function reparto(minutos: (number | null)[]) {
  const r = [0, 0, 0, 0, 0, 0];
  for (const m of minutos) r[m == null ? 5 : m < 1 ? 0 : m <= 5 ? 1 : m <= 15 ? 2 : m <= 60 ? 3 : 4]++;
  return r;
}

/** Más de esto conectado de una sola vez es que alguien olvidó ponerse ausente. */
const TOPE_SEGUIDO = 12 * 60;

/** Minutos «disponible» de cada persona a partir de sus cambios, en orden. */
export function minutosConectado(cambios: { userId: string; presence: string; createdAt: Date }[], hasta: Date) {
  const total = new Map<string, number>();
  const desde = new Map<string, Date>();
  const cerrar = (userId: string, fin: Date) => {
    const inicio = desde.get(userId);
    if (inicio) total.set(userId, (total.get(userId) ?? 0) + Math.min(TOPE_SEGUIDO, (fin.getTime() - inicio.getTime()) / 60_000));
    desde.delete(userId);
  };
  for (const c of cambios) {
    if (c.presence === 'ONLINE') {
      if (!desde.has(c.userId)) desde.set(c.userId, c.createdAt);
    } else cerrar(c.userId, c.createdAt);
  }
  for (const userId of [...desde.keys()]) cerrar(userId, hasta);
  return total;
}
