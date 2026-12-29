import { isDeepStrictEqual } from 'node:util';
import type { ChannelType } from '../../generated/prisma/client.js';
import { rangoFlexible, type Periodo } from '../analytics/period.js';
import type { ConsultaResuelta, RespuestaRedzy } from './redzy.schemas.js';

/*
 * La frase, las cifras, la lista y los atajos de cada consulta. Funciones puras: los datos llegan ya consultados, y la
 * hora y la zona como argumentos.
 */

export interface Contexto {
  query: ConsultaResuelta;
  /** R1 · La cuenta ve la versión recortada: sin ventas, embudo ni seguimientos. */
  basico?: boolean;
  timezone: string;
  ahora: Date;
  /** Los nombres de los filtros de la consulta; los pone el servidor a partir de los ids. */
  nombres?: { asesor?: string; etiqueta?: string; canal?: ChannelType };
  esAsesor?: boolean;
}

export interface Actividad {
  wrote: number;
  unanswered: number;
  businessOnly: number;
  importedOnly: number;
}

export interface DatosDeConversaciones {
  actividad?: Actividad;
  total: number;
  chats: { id: string; status: string; awaitingSince: Date | string | null; person: { name: string | null } | null }[];
  cursor?: string;
}

export interface Kpis {
  newContacts: { value: number };
  conversations: { value: number };
  firstResponseMinutes: { value: number | null };
  wonValue: { value: number; count: number };
}

export interface DatosDeInforme {
  currency: string;
  kpis: Kpis;
  funnel: { stageId: string; name: string; count: number; value: number }[];
  ai?: { resolvedWithoutHuman: number } | null;
  /** «Lo que detectó la IA»: a cuántas personas marcó con cada etiqueta del sistema en el periodo. */
  signals?: { tagId: string; name: string; people: number }[];
}

export interface DatosDeEquipo {
  /** Todos; aquí se cortan de 10 en 10 a partir de `desde`. */
  miembros: { userId: string; name: string; conversations: number; firstResponseMinutes: number | null; wonCount: number }[];
  desde?: number;
}

export interface DatosDeContactos {
  /** `IdentityService.list` solo lo da en la primera página (después, `null`): quien llama conserva el de la primera. */
  total: number;
  contactos: { id: string; name?: string | null; firstName?: string | null; lastName?: string | null }[];
  cursor?: string;
}

export interface DatosDeSeguimientos {
  conteos: { overdue: number; today: number; upcoming: number };
  /** La página ya cortada (`TasksService.list` con salto y tope); `desde` es su posición entre las de los grupos pedidos. */
  tareas: { id: string; title: string; dueAt: Date | string; person: { id: string; name: string | null } | null }[];
  desde?: number;
}

export interface DatosDeActividadDeIA {
  ai: { resolvedWithoutHuman: number; handedOff: number } | null;
  redzy: { tasksDone: number } | null;
}

export interface DatosDeActividadDelEquipo {
  total: number;
  items: { id: string; at: Date | string; text: string; actor: { kind?: string; name: string; approvedBy?: string }; source?: { name: string } | null }[];
  cursor?: string;
}

export interface DatosDelDia {
  actividad: Actividad;
  seguimientos: { overdue: number; today: number };
  kpis: Kpis;
  currency: string;
  ai?: { resolvedWithoutHuman: number } | null;
}

type Lista = NonNullable<RespuestaRedzy['list']>;
type Cifra = RespuestaRedzy['figures'][number];
type Atajo = RespuestaRedzy['chips'][number];

/**
 * En consulta con la persona responsable: la cifra «Ya respondidas» y el detalle «respondida» de cada chat (un chat que no
 * espera puede no haberlo contestado nadie). Las dos se quitan poniendo esto en `false`.
 */
export const MOSTRAR_RESPONDIDAS: boolean = true;

const POR_PAGINA = 10;
const HOY: Periodo = { kind: 'TODAY' };
const NOMBRE_DE_CANAL: Record<ChannelType, string> = { WHATSAPP: 'WhatsApp', INSTAGRAM: 'Instagram', MESSENGER: 'Messenger', TELEGRAM: 'Telegram', TIKTOK: 'TikTok', WEBCHAT: 'el chat web' };
const NOMBRE_DE_ESTADO = { NEW: 'Nuevo', INTERESTED: 'Interesado', CUSTOMER: 'Cliente', LOST: 'Perdido' } as const;
/** Cada estado de chat: cómo se llama en la Bandeja (cifra y dirección) y cómo se dice en una frase. */
const ESTADOS_DE_CHAT = {
  UNANSWERED: { cifra: 'Sin responder', vista: 'sin-responder', uno: 'sin responder', varios: 'sin responder' },
  UNREAD: { cifra: 'Sin leer', vista: 'no-leidas', uno: 'sin leer', varios: 'sin leer' },
  OVERDUE: { cifra: 'Vencidas', vista: 'vencidas', uno: 'vencido', varios: 'vencidos' },
  UNASSIGNED: { cifra: 'Sin asignar', vista: 'sin-asignar', uno: 'sin asignar', varios: 'sin asignar' },
  // Lo que empieza con «que» va después de los filtros (si no, «requieren asesor de Camilo») y en cero cambia de modo.
  HANDOFF: { cifra: 'Requiere asesor', vista: 'requiere-asesor', uno: 'que requiere asesor', varios: 'que requieren asesor', ninguno: 'que requieran asesor' },
} as const;

const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const cifra = (label: string, value: Cifra['value'], alerta = false): Cifra => ({ label, value, ...(alerta && value !== 0 ? { tone: 'alert' as const } : {}) });

// --- Fechas ---

function formato(timeZone: string, opciones: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat('es-CO', { ...opciones, timeZone });
  } catch {
    return new Intl.DateTimeFormat('es-CO', { ...opciones, timeZone: 'America/Bogota' });
  }
}

function partes(instante: Date, timeZone: string) {
  const f = formato(timeZone, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const p = Object.fromEntries(f.formatToParts(instante).map((x) => [x.type, x.value]));
  return { semana: p.weekday, dia: p.day, mes: p.month, anio: p.year };
}

type Dia = ReturnType<typeof partes>;

/** El día de `ahora` en la zona de la cuenta, como `YYYY-MM-DD`, para compararlo con las fechas pedidas. */
function diaDeHoy(ahora: Date, timezone: string): string {
  const f = formato(timezone, { year: 'numeric', month: '2-digit', day: '2-digit' });
  const { year, month, day } = Object.fromEntries(f.formatToParts(ahora).map((x) => [x.type, x.value]));
  return `${year}-${month}-${day}`;
}

/**
 * El primer y el último día del periodo que se usó (los que toca el rango, cuyo final no se incluye), y el año que hay que
 * decir al final: el suyo si cae entero en un año que no es el de `ahora`. Si cruza de año, `cruza`: cada extremo lleva
 * el suyo. Solo entre dos fechas enteras en el futuro, donde no se usó nada, valen las que se pidieron.
 */
function extremos(p: Periodo, rango: { from: Date; to: Date } | undefined, timezone: string, ahora?: Date) {
  let pedidas: string[] | undefined;
  if (p.kind === 'RANGE') {
    const fechas = [p.from, p.to].sort();
    if (!rango || (ahora && fechas[0] > diaDeHoy(ahora, timezone))) pedidas = fechas;
  }
  const [a, b]: Dia[] = pedidas
    ? pedidas.map((fecha) => partes(new Date(`${fecha}T12:00:00Z`), 'UTC'))
    : [partes(rango!.from, timezone), partes(new Date(Math.max(rango!.from.getTime(), rango!.to.getTime() - 1)), timezone)];
  const cruza = a.anio !== b.anio;
  const anio = !cruza && ahora && a.anio !== partes(ahora, timezone).anio ? ` de ${a.anio}` : '';
  return { a, b, cruza, anio };
}

export function etiquetaDelPeriodo(p: Periodo, rango: { from: Date; to: Date }, timezone: string, ahora?: Date): string {
  const { a, b, cruza, anio } = extremos(p, rango, timezone, ahora);
  const dia = (d: Dia) => `${d.semana} ${d.dia} de ${d.mes}${cruza ? ` de ${d.anio}` : ''}`;
  if (p.kind === 'TODAY') return `hoy, ${dia(a)}${anio}`;
  if (p.kind === 'YESTERDAY') return `ayer, ${dia(a)}${anio}`;
  if (dia(a) === dia(b)) return `el ${dia(a)}${anio}`;
  // El mes se dice una sola vez si no cambia.
  const inicio = a.mes === b.mes && !cruza ? `${a.semana} ${a.dia}` : dia(a);
  return `del ${inicio} al ${dia(b)}${anio}`;
}

/** Un momento suelto; con el año si no es el de `ahora`, como en los periodos. */
function fechaYHora(instante: Date | string, timezone: string, ahora: Date): string {
  const d = new Date(instante);
  const { dia, mes, anio } = partes(d, timezone);
  return `${dia} de ${mes}${anio === partes(ahora, timezone).anio ? '' : ` de ${anio}`}, ${formato(timezone, { hour: 'numeric', minute: '2-digit', hour12: true }).format(d)}`;
}

function rangoDe(c: Contexto, p: Periodo) {
  const rango = rangoFlexible(p, c.timezone, c.ahora);
  return 'outOfRange' in rango ? undefined : rango;
}

/** Cómo empieza una frase sobre un periodo («Hoy», «La semana pasada»…). */
function fraseDelPeriodo(c: Contexto, p: Periodo): string {
  switch (p.kind) {
    case 'TODAY':
      return 'Hoy';
    case 'YESTERDAY':
      return 'Ayer';
    case 'THIS_WEEK':
      return 'Esta semana';
    case 'LAST_WEEK':
      return 'La semana pasada';
    case 'THIS_MONTH':
      return 'Este mes';
    case 'LAST_MONTH':
      return 'El mes pasado';
    case 'LAST_N_DAYS':
      return p.days === 1 ? 'En el último día' : `En los últimos ${p.days} días`;
    case 'RANGE': {
      const { a, b, cruza, anio } = extremos(p, rangoDe(c, p), c.timezone, c.ahora);
      if (!cruza && a.mes === b.mes) return a.dia === b.dia ? `El ${a.dia} de ${a.mes}${anio}` : `Del ${a.dia} al ${b.dia} de ${b.mes}${anio}`;
      const conAnio = (d: Dia) => (cruza ? ` de ${d.anio}` : '');
      return `Del ${a.dia} de ${a.mes}${conAnio(a)} al ${b.dia} de ${b.mes}${conAnio(b)}${anio}`;
    }
  }
}

/** El mismo periodo dicho detrás de algo: «de hoy», «del mes pasado», «de los últimos 7 días». */
function delPeriodo(inicio: string): string {
  const texto = inicio.toLowerCase().replace(/^en /, '');
  return texto.startsWith('del ') ? texto : texto.startsWith('el ') ? `d${texto}` : `de ${texto}`;
}

/** El periodo de la consulta (hoy si no dice): cómo empieza la frase y su etiqueta. */
function periodoDe(c: Contexto) {
  const p = c.query.period ?? HOY;
  const rango = rangoDe(c, p);
  return { inicio: fraseDelPeriodo(c, p), ...(rango ? { periodLabel: etiquetaDelPeriodo(p, rango, c.timezone, c.ahora) } : {}) };
}

/** «Ver el informe completo» solo en los periodos que Informes tiene: en otro mostraría otras cifras. */
function enlaceAlInforme(c: Contexto): Pick<RespuestaRedzy, 'link'> {
  const p = c.query.period ?? HOY;
  const loTiene = p.kind === 'TODAY' || (p.kind === 'LAST_N_DAYS' && (p.days === 7 || p.days === 30));
  return loTiene ? { link: { label: 'Ver el informe completo', href: '/informes' } } : {};
}

// --- Atajos ---

/** Para comparar consultas: no decir el periodo es decir hoy. */
const conPeriodo = (q: ConsultaResuelta): ConsultaResuelta => ({ ...q, period: q.period ?? HOY });

/** Los tres primeros que no repitan lo que ya se preguntó. */
const atajos = (c: Contexto, candidatos: Atajo[]): Atajo[] => candidatos.filter((a) => !isDeepStrictEqual(conPeriodo(a.query), conPeriodo(c.query))).slice(0, 3);

const atajosDePeriodo = (c: Contexto): Atajo[] => [
  { label: 'Hoy', query: { ...c.query, period: HOY } },
  { label: '¿Y ayer?', query: { ...c.query, period: { kind: 'YESTERDAY' } } },
  { label: 'Esta semana', query: { ...c.query, period: { kind: 'THIS_WEEK' } } },
];

// --- Conversaciones ---

/** Canal y etiqueta («por Instagram con la etiqueta «VIP»»), o nada. */
function canalYEtiqueta(c: Contexto): string {
  const { canal, etiqueta } = c.nombres ?? {};
  return `${canal ? ` por ${NOMBRE_DE_CANAL[canal]}` : ''}${etiqueta ? ` con la etiqueta «${etiqueta}»` : ''}`;
}

/** Los filtros de lo que cuenta chats: el responsable va como «de Camilo». */
const filtros = (c: Contexto) => `${c.nombres?.asesor ? ` de ${c.nombres.asesor}` : ''}${canalYEtiqueta(c)}`;

/** Los de lo que cuenta mensajes o historial: «de Camilo» a secas diría que es esa persona quien escribe. */
const enLosChats = (c: Contexto) => `${c.nombres?.asesor ? ` en los chats de ${c.nombres.asesor}` : ''}${canalYEtiqueta(c)}`;

/** Cerrado: el periodo de la consulta terminó antes de hoy, contado en la zona de la cuenta. */
function estaCerrado(c: Contexto): boolean {
  const p = c.query.period ?? HOY;
  if (p.kind !== 'RANGE') return p.kind === 'YESTERDAY' || p.kind === 'LAST_WEEK' || p.kind === 'LAST_MONTH';
  const ultimo = p.from > p.to ? p.from : p.to;
  return ultimo < diaDeHoy(c.ahora, c.timezone);
}

/** La frase de quiénes escribieron: la comparten las conversaciones del periodo y el resumen del día. */
function fraseDeActividad(c: Contexto, inicio: string, { wrote, unanswered, importedOnly }: Actividad): string {
  const asesor = c.nombres?.asesor;
  const resto = canalYEtiqueta(c);
  const cerrado = estaCerrado(c);
  if (wrote) {
    const aQuien = asesor ? `a ${asesor} le` : 'te';
    return `${inicio} ${aQuien} ${wrote === 1 ? 'escribió' : 'escribieron'} ${cuantos(wrote, 'persona', 'personas')}${resto} y ${unanswered} ${unanswered === 1 ? 'sigue' : 'siguen'} sin respuesta.`;
  }
  if (importedOnly) return `${inicio} no ${cerrado ? 'hubo' : 'hay'} mensajes nuevos${enLosChats(c)}. En ${asesor ? 'su' : 'el'} historial importado hay ${cuantos(importedOnly, 'persona que escribió', 'personas que escribieron')}${resto}.`;
  const escribio = cerrado ? 'escribió' : 'ha escrito';
  return asesor ? `${inicio} no le ${escribio} nadie a ${asesor}${resto}.` : `${inicio} no ${escribio} nadie${resto}.`;
}

const notaDelHistorial = (c: Contexto, { wrote, importedOnly }: Actividad) => (wrote && importedOnly ? `En el historial importado hay ${importedOnly} más${enLosChats(c)}.` : '');

/** Solo para quien ve toda la cuenta: un asesor no sabe si a esa persona le escribieron en el chat de otro. */
function notaDelNegocio(c: Contexto, { businessOnly }: Actividad): string {
  if (c.esAsesor || !businessOnly) return '';
  const uno = businessOnly === 1;
  const deQuien = c.nombres?.asesor ? ` de los chats de ${c.nombres.asesor},` : '';
  return `Aparte,${deQuien} a ${businessOnly} ${uno ? 'le' : 'les'} escribió el negocio${canalYEtiqueta(c)} y no ${uno ? 'ha' : 'han'} escrito en este periodo.`;
}

const cifrasDeActividad = ({ wrote, unanswered }: Actividad): Cifra[] => [
  cifra('Te escribieron', wrote),
  cifra('Siguen sin respuesta', unanswered, true),
  ...(MOSTRAR_RESPONDIDAS ? [cifra('Ya respondidas', wrote - unanswered)] : []),
];

function espera(desde: Date | string, ahora: Date): string {
  const minutos = Math.floor((ahora.getTime() - new Date(desde).getTime()) / 60_000);
  if (minutos < 1) return 'Espera hace menos de 1 min';
  if (minutos < 60) return `Espera hace ${minutos} min`;
  if (minutos < 24 * 60) return `Espera hace ${Math.floor(minutos / 60)} h${minutos % 60 ? ` ${minutos % 60} min` : ''}`;
  return `Espera hace ${cuantos(Math.floor(minutos / (24 * 60)), 'día', 'días')}`;
}

function listaDeChats(c: Contexto, d: DatosDeConversaciones): { list?: Lista } {
  if (!d.total) return {};
  const { period, state, assigneeId, tagId, channelIds } = c.query;
  const items: Lista['items'] = d.chats.map((chat) => {
    const detail = chat.awaitingSince && chat.status !== 'RESOLVED' ? espera(chat.awaitingSince, c.ahora) : MOSTRAR_RESPONDIDAS && !state ? 'Respondida' : undefined;
    return { key: chat.id, kind: 'chat', title: chat.person?.name || 'Sin nombre', ...(detail ? { detail } : {}), href: `/bandeja/${chat.id}` };
  });
  let more: Lista['more'] = d.cursor ? { kind: 'page', cursor: d.cursor } : undefined;
  // La Bandeja no filtra por fechas ni muestra lo archivado: solo lo pendiente sin periodo enlaza allá.
  if (state && !period) {
    const porIds = Object.entries({ responsable: assigneeId ? [assigneeId] : [], etiqueta: tagId ? [tagId] : [], canal: channelIds ?? [] });
    const parametros = [`vista=${ESTADOS_DE_CHAT[state].vista}`, ...porIds.filter(([, ids]) => ids.length).map(([k, ids]) => `${k}=${ids.map(encodeURIComponent).join(',')}`)];
    more = d.total > POR_PAGINA ? { kind: 'link', label: `Ver los ${d.total} en la Bandeja`, href: `/bandeja?${parametros.join('&')}` } : undefined;
  }
  // Los que esperan salen primero (el que más lleva, arriba): se dice, para que se lea en ese orden.
  const hayEsperando = d.chats.some((chat) => chat.awaitingSince && chat.status !== 'RESOLVED');
  const title = state === 'UNANSWERED' ? 'Sin responder · la que más espera, primero' : !state && hayEsperando ? 'Chats · primero los que esperan' : 'Chats';
  return { list: { title, items, total: d.total, ...(more ? { more } : {}) } };
}

/** Chats en un estado, estén como estén las fechas: el total es de chats. */
function respuestaDeEstado(c: Contexto, d: DatosDeConversaciones, state: NonNullable<ConsultaResuelta['state']>): RespuestaRedzy {
  const { query } = c;
  const e = ESTADOS_DE_CHAT[state];
  const conFiltros = (chats: string, estado: string) => ('ninguno' in e ? `${chats}${filtros(c)} ${estado}` : `${chats} ${estado}${filtros(c)}`);
  const chats = conFiltros(cuantos(d.total, 'chat', 'chats'), d.total === 1 ? e.uno : e.varios);
  const ninguno = conFiltros('No hay chats', 'ninguno' in e ? e.ninguno : e.varios);
  const chips = atajos(c, (['UNANSWERED', 'UNREAD', 'OVERDUE'] as const).map((s) => ({ label: ESTADOS_DE_CHAT[s].cifra, query: { ...query, state: s } })));
  if (!query.period) {
    const sentence = d.total ? `Hay ${chats}.` : `${ninguno}.`;
    return { query, sentence, figures: [cifra(e.cifra, d.total, state === 'UNANSWERED' || state === 'OVERDUE')], ...listaDeChats(c, d), chips };
  }
  // Con periodo no lleva cifra: la de la Bandeja es otra, y las de un periodo son de personas.
  const { inicio, periodLabel } = periodoDe(c);
  const cuando = inicio[0].toLowerCase() + inicio.slice(1);
  const sentence = d.total ? `Hay ${chats} en ${d.total === 1 ? 'el' : 'los'} que escribieron ${cuando}.` : `${ninguno} en los que hayan escrito ${cuando}.`;
  return { query, sentence, periodLabel, figures: [], ...listaDeChats(c, d), chips };
}

export function respuestaDeConversaciones(c: Contexto, d: DatosDeConversaciones): RespuestaRedzy {
  const { query } = c;
  if (query.state) return respuestaDeEstado(c, d, query.state);

  const a = d.actividad;
  if (!a) throw new Error('Una respuesta de un periodo necesita la actividad');
  const { inicio, periodLabel } = periodoDe(c);
  const note = [notaDelNegocio(c, a), notaDelHistorial(c, a)].filter(Boolean).join(' ');
  const porAsesor: Atajo[] = c.esAsesor ? [] : [{ label: 'Por asesor', query: { type: 'TEAM', period: query.period ?? HOY } }];
  return {
    query,
    sentence: fraseDeActividad(c, inicio, a),
    ...(note ? { note } : {}),
    periodLabel,
    figures: a.wrote ? cifrasDeActividad(a) : [],
    ...listaDeChats(c, d),
    chips: atajos(c, [...atajosDePeriodo(c), ...porAsesor]),
  };
}

// --- Informes, equipo, IA y cambios ---

/** El valor completo: la forma corta de la pantalla («$1 M») redondearía la cifra. */
function dinero(valor: number, currency: string): string {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency, maximumFractionDigits: currency === 'COP' ? 0 : 2 }).format(valor);
}

/** A un asesor Informes no le dice lo que resolvió la IA (llega vacío): aquí tampoco, en vez de mostrar un cero falso. */
const resueltosDeInformes = (ai: DatosDeInforme['ai']) => (ai ? [cifra('Resueltos por la IA', ai.resolvedWithoutHuman)] : []);
const cifraDeVentas = ({ value, count }: Kpis['wonValue'], currency: string) => cifra('Ventas', `${dinero(value, currency)} · ${cuantos(count, 'venta', 'ventas')}`);
const tiempo = (minutos: number | null) => (minutos === null ? '—' : `${minutos} min`);

export function respuestaDeInforme(c: Contexto, d: DatosDeInforme): RespuestaRedzy {
  const { inicio, periodLabel } = periodoDe(c);
  const { conversations, newContacts, firstResponseMinutes, wonValue } = d.kpis;
  // R1 · En el Básico, lo mismo que la pantalla de Informes de ese plan: sin ventas ni embudo.
  const resueltos = d.ai?.resolvedWithoutHuman ?? 0;
  const items: Lista['items'] = c.basico
    ? (d.signals ?? []).filter((s) => s.people).map((s) => ({ key: s.tagId, kind: 'stage' as const, title: s.name, detail: cuantos(s.people, 'persona', 'personas') }))
    : d.funnel.map((e) => ({ key: e.stageId, kind: 'stage' as const, title: e.name, detail: `${cuantos(e.count, 'oportunidad', 'oportunidades')} · ${dinero(e.value, d.currency)}` }));
  const propio = c.basico ? resueltos || items.length : wonValue.count || d.funnel.some((e) => e.count);
  const hayDatos = conversations.value || newContacts.value || firstResponseMinutes.value !== null || propio;
  const ultimos = (days: number): Atajo => ({ label: `Últimos ${days} días`, query: { ...c.query, period: { kind: 'LAST_N_DAYS', days } } });
  return {
    query: c.query,
    sentence: `${hayDatos ? 'Este es el informe' : 'No hay datos en el informe'} ${delPeriodo(inicio)}.`,
    periodLabel,
    figures: [cifra('Chats atendidos', conversations.value), cifra('Contactos nuevos', newContacts.value), cifra('Tiempo de respuesta', tiempo(firstResponseMinutes.value)), ...(c.basico ? resueltosDeInformes(d.ai) : [cifraDeVentas(wonValue, d.currency)])],
    ...(items.length ? { list: { title: c.basico ? 'Lo que detectó la IA' : 'Embudo', items, total: items.length } } : {}),
    ...enlaceAlInforme(c),
    chips: atajos(c, [{ label: 'Hoy', query: { ...c.query, period: HOY } }, ultimos(7), ultimos(30)]),
  };
}

/** Una página de una lista que llega entera; el cursor es desde dónde sigue. */
function pagina<T>(todos: T[], desde = 0): { items: T[]; more?: Lista['more'] } {
  const hasta = desde + POR_PAGINA;
  return { items: todos.slice(desde, hasta), ...(todos.length > hasta ? { more: { kind: 'page' as const, cursor: String(hasta) } } : {}) };
}

export function respuestaDeEquipo(c: Contexto, d: DatosDeEquipo): RespuestaRedzy {
  const { inicio, periodLabel } = periodoDe(c);
  const total = d.miembros.reduce((suma, m) => suma + m.conversations, 0);
  const sujeto = c.esAsesor ? '' : ` ${c.nombres?.asesor ?? 'el equipo'}`;
  const tuvo = c.esAsesor ? 'tuviste' : 'tuvo';
  let sentence = total ? `${inicio}${sujeto} ${tuvo} ${cuantos(total, 'conversación', 'conversaciones')}.` : `${inicio}${sujeto} no ${tuvo} conversaciones.`;
  // Las cifras del equipo solo traen asesores y gerentes: la persona filtrada puede no estar.
  if (!d.miembros.length) sentence = c.nombres?.asesor ? `${c.nombres.asesor} no aparece en las cifras del equipo.` : 'No hay asesores en tu equipo.';
  const { items, more } = pagina(d.miembros, d.desde);
  const filas: Lista['items'] = items.map((m) => ({
    key: m.userId,
    kind: 'member',
    title: m.name,
    detail: `${cuantos(m.conversations, 'conversación', 'conversaciones')} · tiempo de respuesta ${tiempo(m.firstResponseMinutes)}${c.basico ? '' : ` · ${cuantos(m.wonCount, 'venta', 'ventas')}`}`,
  }));
  return {
    query: c.query,
    sentence,
    periodLabel,
    figures: [],
    ...(filas.length ? { list: { title: 'Equipo', items: filas, total: d.miembros.length, ...(more ? { more } : {}) } } : {}),
    ...enlaceAlInforme(c),
    chips: atajos(c, atajosDePeriodo(c)),
  };
}

export function respuestaDeActividadDeIA(c: Contexto, d: DatosDeActividadDeIA): RespuestaRedzy {
  const { inicio, periodLabel } = periodoDe(c);
  const resueltos = d.ai?.resolvedWithoutHuman ?? 0;
  const pasados = d.ai?.handedOff ?? 0;
  const tareas = d.redzy?.tasksDone ?? 0;
  const sentence =
    resueltos || pasados || tareas
      ? `${inicio} la IA resolvió ${cuantos(resueltos, 'chat', 'chats')} y pasó ${pasados} a un asesor, y Redzy hizo ${cuantos(tareas, 'tarea', 'tareas')}.`
      : `${inicio} no hubo actividad de la IA ni de Redzy.`;
  return {
    query: c.query,
    sentence,
    periodLabel,
    figures: [cifra('Resueltos por la IA', resueltos), cifra('Pasados a un asesor', pasados), cifra('Tareas de Redzy', tareas)],
    ...enlaceAlInforme(c),
    chips: atajos(c, atajosDePeriodo(c)),
  };
}

/** Quién hizo un cambio, con lo mismo que dice la pantalla de auditoría: quién aprobó lo de Redzy o qué flujo fue. */
function quienLoHizo({ actor, source }: DatosDeActividadDelEquipo['items'][number]): string {
  if (actor.kind === 'REDZY') return actor.approvedBy ? `${actor.name} · lo aprobó ${actor.approvedBy}` : actor.name;
  return actor.kind !== 'USER' && source ? `${actor.name} · flujo «${source.name}»` : actor.name;
}

export function respuestaDeActividadDelEquipo(c: Contexto, d: DatosDeActividadDelEquipo): RespuestaRedzy {
  const { inicio, periodLabel } = periodoDe(c);
  // La auditoría también anota lo automático: sin una persona, los cambios no se le atribuyen a nadie.
  const persona = c.nombres?.asesor;
  const cambios = cuantos(d.total, 'cambio', 'cambios');
  const hecho = persona ? `${persona} hizo ${cambios}` : `hubo ${cambios}`;
  const nada = persona ? `${persona} no hizo cambios` : 'no hubo cambios';
  const items: Lista['items'] = d.items.map((x) => ({ key: x.id, kind: 'change', title: x.text, detail: `${quienLoHizo(x)} · ${fechaYHora(x.at, c.timezone, c.ahora)}` }));
  return {
    query: c.query,
    sentence: `${inicio} ${d.total ? hecho : nada}.`,
    periodLabel,
    figures: [],
    ...(items.length ? { list: { title: 'Cambios', items, total: d.total, ...(d.cursor ? { more: { kind: 'page' as const, cursor: d.cursor } } : {}) } } : {}),
    chips: atajos(c, atajosDePeriodo(c)),
  };
}

// --- Contactos y seguimientos ---

export function respuestaDeContactos(c: Contexto, d: DatosDeContactos): RespuestaRedzy {
  const { search, status } = c.query;
  const etiqueta = c.nombres?.etiqueta;
  const filtro = `${etiqueta ? ` con la etiqueta «${etiqueta}»` : ''}${status ? ` con estado «${NOMBRE_DE_ESTADO[status]}»` : ''}`;
  let sentence: string;
  if (search) sentence = d.total ? `Encontré ${d.total} con «${search}»${filtro}.` : `No encontré contactos con «${search}»${filtro}.`;
  else sentence = d.total ? `Tienes ${cuantos(d.total, 'contacto', 'contactos')}${filtro}.` : `No tienes contactos${filtro}.`;
  const items: Lista['items'] = d.contactos.map((p) => ({ key: p.id, kind: 'contact', title: p.name || [p.firstName, p.lastName].filter(Boolean).join(' ') || 'Sin nombre', href: `/contactos/${p.id}` }));
  const porEstado = (label: string, s: NonNullable<ConsultaResuelta['status']>): Atajo => ({ label, query: { ...c.query, status: s } });
  return {
    query: c.query,
    sentence,
    figures: [],
    ...(items.length ? { list: { title: 'Contactos', items, total: d.total, ...(d.cursor ? { more: { kind: 'page' as const, cursor: d.cursor } } : {}) } } : {}),
    chips: atajos(c, c.basico ? [] : [porEstado('Nuevos', 'NEW'), porEstado('Interesados', 'INTERESTED'), porEstado('Clientes', 'CUSTOMER')]),
  };
}

const TRAMOS = [
  { bucket: 'OVERDUE', clave: 'overdue', label: 'Vencidos', uno: 'vencido', varios: 'vencidos' },
  { bucket: 'TODAY', clave: 'today', label: 'De hoy', uno: 'de hoy', varios: 'de hoy' },
  { bucket: 'UPCOMING', clave: 'upcoming', label: 'Próximos', uno: 'próximo', varios: 'próximos' },
] as const;

export function respuestaDeSeguimientos(c: Contexto, d: DatosDeSeguimientos): RespuestaRedzy {
  const { bucket } = c.query;
  const pedidos = TRAMOS.filter((t) => !bucket || t.bucket === bucket);
  const total = pedidos.reduce((suma, t) => suma + d.conteos[t.clave], 0);
  const seguimientos = cuantos(total, 'seguimiento', 'seguimientos');
  let sentence: string;
  if (bucket) {
    const [t] = pedidos;
    sentence = total ? `Tienes ${seguimientos} ${total === 1 ? t.uno : t.varios}.` : `No tienes seguimientos ${t.varios}.`;
  } else {
    const [vencidos, deHoy, proximos] = pedidos.map((t) => cuantos(d.conteos[t.clave], t.uno, t.varios));
    sentence = total ? `Tienes ${seguimientos}: ${vencidos}, ${deHoy} y ${proximos}.` : 'No tienes seguimientos pendientes.';
  }
  // El más vencido primero; a la misma hora, por id, para que cada página corte igual.
  const items = [...d.tareas].sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime() || a.id.localeCompare(b.id)).slice(0, POR_PAGINA);
  const hasta = (d.desde ?? 0) + POR_PAGINA;
  const more: Lista['more'] = total > hasta ? { kind: 'page', cursor: String(hasta) } : undefined;
  const filas: Lista['items'] = items.map((t) => ({
    key: t.id,
    kind: 'followup',
    title: t.person?.name || t.title,
    detail: `${t.person?.name ? `${t.title} · ` : ''}${fechaYHora(t.dueAt, c.timezone, c.ahora)}`,
    ...(t.person ? { href: `/contactos/${t.person.id}` } : {}),
  }));
  return {
    query: c.query,
    sentence,
    figures: pedidos.map((t) => cifra(t.label, d.conteos[t.clave], t.bucket === 'OVERDUE')),
    ...(filas.length ? { list: { title: 'Seguimientos', items: filas, total, ...(more ? { more } : {}) } } : {}),
    chips: atajos(c, TRAMOS.map((t) => ({ label: t.label, query: { ...c.query, bucket: t.bucket } }))),
  };
}

// --- Resumen del día ---

export function respuestaDelDia(c: Contexto, d: DatosDelDia): RespuestaRedzy {
  const { inicio, periodLabel } = periodoDe(c);
  const note = notaDelHistorial(c, d.actividad);
  // El resumen trae seis cifras fijas: solo las dos primeras de la actividad.
  const [escribieron, sinRespuesta] = cifrasDeActividad(d.actividad);
  return {
    query: c.query,
    sentence: fraseDeActividad(c, inicio, d.actividad),
    ...(note ? { note } : {}),
    periodLabel,
    figures: [
      escribieron,
      sinRespuesta,
      ...(c.basico ? [] : [cifra('Seguimientos vencidos', d.seguimientos.overdue, true), cifra('Seguimientos de hoy', d.seguimientos.today)]),
      cifra('Contactos nuevos', d.kpis.newContacts.value),
      ...(c.basico ? resueltosDeInformes(d.ai) : [cifraDeVentas(d.kpis.wonValue, d.currency)]),
    ],
    chips: atajos(c, [
      { label: 'Sin responder', query: { type: 'CONVERSATIONS', state: 'UNANSWERED' } },
      ...(c.basico ? [] : [{ label: 'Seguimientos', query: { type: 'FOLLOWUPS' as const } }]),
      { label: 'Esta semana', query: { type: 'REPORT', period: { kind: 'THIS_WEEK' } } },
    ]),
  };
}
