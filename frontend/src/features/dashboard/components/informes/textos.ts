import type { Informe } from "../../api/analytics.service";
import { de100, tiempo } from "./piezas";

export const PROBLEMA: Record<string, string> = {
  ENVIO: "El envío se demora",
  SIN_EXISTENCIAS: "No hay talla o referencia",
  PAGO: "Problemas con el pago",
  CAMBIO: "Cambio o devolución",
  PRECIO: "Precio muy alto",
  PRODUCTO: "Falla del producto",
  ATENCION: "Queja de la atención",
  OTRO: "Otros",
};

export const DIAS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
export const FRANJAS = ["mañana", "mediodía", "tarde", "noche"];

/** «▲ 18 % más» frente al periodo anterior. */
export function cambioPct(valor: number | null, antes: number | null) {
  if (valor == null || antes == null) return {};
  if (!antes) return valor ? { cambio: "Antes no había", bien: true } : {};
  const d = Math.round(((valor - antes) / antes) * 100);
  return d ? { cambio: `${d > 0 ? "▲" : "▼"} ${Math.abs(d)} % ${d > 0 ? "más" : "menos"}`, bien: d > 0 } : { cambio: "Igual que antes" };
}

/** En los tiempos, bajar es bueno. */
export function cambioTiempo(valor: number | null, antes: number | null) {
  if (valor == null || antes == null) return {};
  const d = valor - antes;
  return d ? { cambio: `${d < 0 ? "▼" : "▲"} ${tiempo(Math.abs(d))} ${d < 0 ? "más rápido" : "más lento"}`, bien: d < 0 } : { cambio: "Igual que antes" };
}

export function cambioPuntos(valor: number | null, antes: number | null) {
  if (valor == null || antes == null) return {};
  const d = valor - antes;
  return d ? { cambio: `${d > 0 ? "▲" : "▼"} ${Math.abs(d)} puntos`, bien: d > 0 } : { cambio: "Igual que antes" };
}

export function frase(i: Informe) {
  const { conversaciones, minutos } = i.general;
  if (!conversaciones.valor) return "No hubo conversaciones con estos filtros en estas fechas.";
  const c = cambioPct(conversaciones.valor, conversaciones.antes).cambio?.replace(/[▲▼] /, "");
  const t = cambioTiempo(minutos.valor, minutos.antes).cambio?.replace(/[▲▼] /, "");
  return `Atendiste ${conversaciones.valor} ${conversaciones.valor === 1 ? "conversación" : "conversaciones"}${c && c !== "Igual que antes" && c !== "Antes no había" ? `, ${c} que antes` : ""}${t && t !== "Igual que antes" ? `, y contestaste ${t}` : ""}.`;
}

/** Qué hacer el próximo mes, con reglas sobre sus propios números: no gasta IA. */
export function consejos(i: Informe): { titulo: string; detalle: string }[] {
  const lista: { titulo: string; detalle: string }[] = [];
  const [dentro, fuera] = i.respuestas.horario;
  if (i.general.sinVentana) lista.push({ titulo: "Recupera los chats sin respuesta", detalle: `${i.general.sinVentana} pasaron las 24 h: escríbeles con una plantilla.` });
  if (fuera?.mensajes && de100(fuera.mensajes, fuera.mensajes + dentro.mensajes) >= 15 && (fuera.en5 ?? 0) < (dentro.en5 ?? 0))
    lista.push({ titulo: "Cubre fuera de horario", detalle: `Allí contestas en 5 min el ${fuera.en5 ?? 0} %; dentro del horario, el ${dentro.en5 ?? 0} %. Deja a Redzy atendiendo.` });
  const anuncio = i.clientes.fuentes.find((f) => f.nombre !== "Escribió directo");
  if (anuncio) lista.push({ titulo: `Repite el anuncio «${anuncio.nombre}»`, detalle: `Trajo ${anuncio.n} ${anuncio.n === 1 ? "conversación" : "conversaciones"}.` });
  if (i.seguimiento.porEscribir) lista.push({ titulo: "Haz seguimiento", detalle: `La IA ve ${i.seguimiento.porEscribir} ${i.seguimiento.porEscribir === 1 ? "cliente al que conviene" : "clientes a los que conviene"} volver a escribir.` });
  if ((i.respuestas.mediana ?? 0) > 15) lista.push({ titulo: "Contesta más rápido", detalle: `Hoy tardas ${tiempo(i.respuestas.mediana)} en la primera respuesta.` });
  return lista.slice(0, 3);
}

export function lider(i: Informe) {
  const [primero, segundo] = i.equipo.personas;
  if (!primero?.contestadas) return "Nadie del equipo respondió conversaciones en estas fechas.";
  if (segundo && segundo.contestadas === primero.contestadas) return `${primero.nombre} y ${segundo.nombre} van empatados con ${primero.contestadas} ${primero.contestadas === 1 ? "conversación" : "conversaciones"} cada uno.`;
  return `${primero.nombre}: ${primero.contestadas} ${primero.contestadas === 1 ? "conversación" : "conversaciones"}, el ${primero.parte} % de lo que respondió tu equipo${primero.minutos != null ? `, en ${tiempo(primero.minutos)}` : ""}.`;
}
