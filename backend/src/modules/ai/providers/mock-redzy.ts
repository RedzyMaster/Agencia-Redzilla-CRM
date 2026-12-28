type Tipo = 'CONVERSATIONS' | 'REPORT' | 'TEAM' | 'CONTACTS' | 'FOLLOWUPS' | 'AI_ACTIVITY' | 'TEAM_ACTIVITY' | 'DAY_SUMMARY';
type Filtros = Record<string, unknown>;

/** Qué filtros tiene cada tema: pedir otro es «eso todavía no lo hago». */
const FILTROS_DE: Record<Tipo, string[]> = {
  CONVERSATIONS: ['period', 'state', 'advisorName', 'tagName', 'channel'],
  REPORT: ['period'],
  TEAM: ['period', 'advisorName'],
  CONTACTS: ['tagName', 'status', 'search'],
  FOLLOWUPS: ['bucket'],
  AI_ACTIVITY: ['period'],
  TEAM_ACTIVITY: ['period', 'advisorName'],
  DAY_SUMMARY: [],
};

/** La forma plana lleva todos los campos; lo que no aplica va en `null`. */
const SIN_FILTROS = { period: null, state: null, advisorName: null, tagName: null, channel: null, status: null, search: null, bucket: null };

const sinTildes = (txt: string) => txt.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const listaDe = (system: string, rotulo: string) => (new RegExp(`^${rotulo}: (.*)$`, 'm').exec(system)?.[1] ?? '').split(' | ').map((s) => s.trim()).filter((s) => s && !s.startsWith('('));

const PIDE_ACCION = /^(etiqueta|pasa|haz|resume)\b|\b(mueve|mover|etiquetar|crea|creame|crear|prepara|preparar|programa|programar|recuerdame|recordar|resumeme|resumen)\b|plantilla/;
const NO_LO_HACE = /\b(borra|elimina|envia|manda|cobra|paga|exporta|descarga|grafica|configura|cambia)(r|le|les|me|lo|la|los|las)?\b|contrasena/;
/** Corta donde empieza otra pregunta. */
const OTRA_PREGUNTA = /[?;]+|\.\s+|\by\s+(?:adem[aá]s|tambi[eé]n)\s+|\by\s+(?=(?:c[oó]mo|cu[aá]nt[oa]s?|qu[eé]|qui[eé]n(?:es)?)(?!\p{L}))/iu;

/** El tema que la frase nombra (sin contar el estado de un chat). */
function temaNombrado(f: string): Tipo | null {
  if (/como (va|vamos|esta) (el|mi) dia/.test(f)) return 'DAY_SUMMARY';
  if (/(hizo|hicieron|cambios).*equipo|equipo (hizo|cambio)|actividad del equipo|quien cambio/.test(f)) return 'TEAM_ACTIVITY';
  if (/\b(la ia|redzy)\b/.test(f) && /hizo|hicieron|hecho|actividad|resolvio/.test(f)) return 'AI_ACTIVITY';
  if (/seguimientos?\b/.test(f)) return 'FOLLOWUPS';
  if (/informe|\bventas\b|vendimos|embudo/.test(f)) return 'REPORT';
  if (/\bequipo\b|por asesor\b/.test(f)) return 'TEAM';
  if (/conversacion|\bchats?\b|escribieron|quien(es)? .*escrib/.test(f)) return 'CONVERSATIONS';
  if (/contactos?\b|\bclientes\b|\bbusca|\bencuentra/.test(f)) return 'CONTACTS';
  return null;
}

function periodoDe(f: string): Filtros | null {
  const periodo = (kind: string, resto: Filtros = {}) => ({ kind, days: null, from: null, to: null, ...resto });
  const fechas = /(\d{4}-\d{2}-\d{2}).*?(\d{4}-\d{2}-\d{2})/.exec(f);
  if (fechas) return periodo('RANGE', { from: fechas[1], to: fechas[2] });
  const cuantos = /\b(\d+) (dias?|meses|mes|anos?)\b/.exec(f);
  if (cuantos) {
    const porUnidad = cuantos[2].startsWith('d') ? 1 : cuantos[2].startsWith('m') ? 30 : 365;
    return periodo('LAST_N_DAYS', { days: Math.min(3660, Math.max(1, Number(cuantos[1]) * porUnidad)) });
  }
  if (/semana pasada/.test(f)) return periodo('LAST_WEEK');
  if (/mes pasado/.test(f)) return periodo('LAST_MONTH');
  if (/esta semana/.test(f)) return periodo('THIS_WEEK');
  if (/este mes/.test(f)) return periodo('THIS_MONTH');
  if (/\bayer\b/.test(f)) return periodo('YESTERDAY');
  if (/\bhoy\b/.test(f)) return periodo('TODAY');
  return null;
}

const ESTADOS_DE_CHAT: [RegExp, string][] = [
  [/sin (responder|contestar)/, 'UNANSWERED'],
  [/sin leer|no leid/, 'UNREAD'],
  [/vencid/, 'OVERDUE'],
  [/sin asignar/, 'UNASSIGNED'],
  [/(requiere|requieren|piden|pidiendo) (un )?asesor/, 'HANDOFF'],
];
const ESTADOS_DE_CONTACTO: [RegExp, string][] = [
  [/\bnuevos?\b/, 'NEW'],
  [/\binteresados\b/, 'INTERESTED'],
  [/\bclientes\b/, 'CUSTOMER'],
  [/\bperdidos\b/, 'LOST'],
];
/** Palabras con mayúscula después de «de» que no son un asesor. */
const NO_ES_PERSONA = /^(whatsapp|instagram|messenger|telegram|tiktok|redzy|ia|hoy|ayer|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)$/;

/** Los filtros que la frase trae, leídos según el tema (también los que ese tema no tiene). */
function filtrosDe(system: string, tipo: Tipo, frase: string): Filtros {
  let texto = frase;
  let f = sinTildes(texto);
  const filtros: Filtros = {};

  const etiqueta = /(?:con la etiqueta|etiquetad[oa]s? (?:como|con))\s+[«"]?([^»"?!.,;]+)/iu.exec(texto);
  if (etiqueta) {
    const dicha = sinTildes(etiqueta[1]);
    const conocida = listaDe(system, 'Etiquetas').sort((a, b) => b.length - a.length).find((t) => dicha.startsWith(sinTildes(t)));
    filtros.tagName = conocida ?? etiqueta[1].trim().slice(0, 60);
    // Se quita de la frase para que la etiqueta «Interesados» no se lea además como estado.
    texto = texto.replace(etiqueta[0], ' ');
    f = sinTildes(texto);
  }

  const periodo = periodoDe(f);
  if (tipo === 'FOLLOWUPS') {
    const grupos = ([[/vencid/, 'OVERDUE'], [/\bhoy\b/, 'TODAY'], [/proxim/, 'UPCOMING']] as const).filter(([r]) => r.test(f));
    if (grupos.length === 1) filtros.bucket = grupos[0][1];
    if (periodo && periodo.kind !== 'TODAY') filtros.period = periodo;
  } else {
    // «El día de hoy» no es un filtro del resumen.
    if (periodo && !(tipo === 'DAY_SUMMARY' && periodo.kind === 'TODAY')) filtros.period = periodo;
    const estado = ESTADOS_DE_CHAT.find(([r]) => r.test(f));
    if (estado) filtros.state = estado[1];
  }

  if (tipo === 'CONTACTS') {
    const estado = ESTADOS_DE_CONTACTO.find(([r]) => r.test(f));
    // La palabra «clientes» sola ya pregunta por ese estado.
    if (estado) filtros.status = estado[1];
    const busca = /(?:busca(?:me|r)?|encuentra(?:me)?)\s+(?:(?:a|al|el|la)\s+)?(?:(?:contacto|cliente)\s+)?([^?!;]+)/iu.exec(texto);
    if (busca) {
      const telefono = /\+?\d[\d\s-]{5,}\d/.exec(busca[1])?.[0];
      filtros.search = (telefono ?? busca[1]).replace(/[.\s]+$/, '').slice(0, 80);
      delete filtros.status;
    }
  }

  const canal = /\b(whatsapp|instagram|messenger|telegram|tiktok|webchat)\b/.exec(f)?.[1];
  if (canal) filtros.channel = canal.toUpperCase();
  const persona = /(?<!\p{L})(?:de la asesora|del asesor|asignad[oa]s? a|de)\s+(\p{Lu}\p{Ll}+(?:\s+\p{Lu}\p{Ll}+)?)/u.exec(texto)?.[1];
  if (persona && !filtros.search && !NO_ES_PERSONA.test(sinTildes(persona.split(/\s+/)[0]))) filtros.advisorName = persona;
  return filtros;
}

function anteriorDe(system: string): (Filtros & { type: Tipo }) | null {
  const linea = /^Consulta anterior: (\{.*\})\s*$/m.exec(system)?.[1];
  return linea ? (JSON.parse(linea) as Filtros & { type: Tipo }) : null;
}

/** Una sola pregunta: la consulta que pide, «no lo hago», o `null` si no es una pregunta que entienda. */
function leerPregunta(system: string, frase: string): { query: Filtros } | { unsupported: true } | null {
  const f = sinTildes(frase).replace(/^[^\p{L}\p{N}]+/u, '');
  if (NO_LO_HACE.test(f)) return { unsupported: true };
  const nombrado = temaNombrado(f);
  const porEstado = !nombrado && ESTADOS_DE_CHAT.some(([r]) => r.test(f));
  const anterior = anteriorDe(system);
  const conY = /^y\b/.test(f);
  // Sigue con la consulta anterior si no nombra otro tema («¿y ayer?», «¿y los vencidos?»).
  const sigue = !!anterior && (nombrado ? conY && nombrado === anterior.type : (conY || !porEstado) && Object.keys(filtrosDe(system, anterior.type, frase)).length > 0);
  const tipo = sigue ? anterior.type : (nombrado ?? (porEstado ? 'CONVERSATIONS' : null));
  if (!tipo) return null;

  const filtros = filtrosDe(system, tipo, frase);
  if (Object.keys(filtros).some((k) => !FILTROS_DE[tipo].includes(k))) return { unsupported: true };
  const heredado: Filtros = sigue ? { ...anterior } : {};
  if (heredado.period) heredado.period = { days: null, from: null, to: null, ...(heredado.period as Filtros) };
  return { query: { ...SIN_FILTROS, ...heredado, ...filtros, type: tipo } };
}

/** Respuesta simulada de Redzy (D1): lee la frase y devuelve una propuesta en el formato fijo, con reglas simples. Solo para pruebas y demos. */
export function proponerComoRedzy(system: string, frase: string): { message: string; needsClarification: boolean; actions: Record<string, unknown>[]; query: Filtros | null; unsupported: boolean; extra: boolean } {
  // La forma plana que el servicio le pide a la IA.
  const nada = { query: null, unsupported: false, extra: false };
  if (!PIDE_ACCION.test(sinTildes(frase).replace(/^[^\p{L}\p{N}]+/u, ''))) {
    const preguntas = frase.split(OTRA_PREGUNTA).map((s) => leerPregunta(system, s)).filter((p) => p !== null);
    if (preguntas.length) {
      const [primera] = preguntas;
      const comun = { ...nada, needsClarification: false, actions: [], extra: preguntas.length > 1 };
      return 'query' in primera ? { ...comun, message: 'Lo consulto.', query: primera.query } : { ...comun, message: 'Eso todavía no lo hago.', unsupported: true };
    }
  }
  return { ...proponerAcciones(system, frase), ...nada };
}

function proponerAcciones(system: string, frase: string): { message: string; needsClarification: boolean; actions: Record<string, unknown>[] } {
  const lista = (rotulo: string) => (new RegExp(`^${rotulo}: (.*)$`, 'm').exec(system)?.[1] ?? '').split(' | ').map((s) => s.trim()).filter((s) => s && !s.startsWith('('));
  const en = (txt: string) => txt.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const f = en(frase);
  const hallar = (opciones: string[]) => opciones.filter((o) => f.includes(en(o))).sort((a, b) => f.indexOf(en(a)) - f.indexOf(en(b)));
  const pregunta = (message: string) => ({ message, needsClarification: true, actions: [] });

  if (/resum/.test(f)) return { message: 'Te resumo el día.', needsClarification: false, actions: [{ type: 'DAY_SUMMARY' }] };
  const para = /\bpara ([\p{L}][\p{L}]*(?: [\p{L}][\p{L}]*)?)/iu.exec(frase)?.[1];
  if (/plantilla/.test(f)) {
    const [t] = hallar(lista('Plantillas'));
    const nombre = t ?? lista('Plantillas')[0];
    if (!nombre) return pregunta('No tienes plantillas aprobadas todavía.');
    return { message: `Te sugiero la plantilla «${nombre}».`, needsClarification: false, actions: [{ type: 'SUGGEST_TEMPLATE', templateName: nombre, ...(para ? { contactSearch: para } : {}) }] };
  }
  if (/program/.test(f) && /mensaje/.test(f)) {
    if (!para) return pregunta('¿Para quién es el mensaje? Dime el nombre del contacto.');
    const texto = /[«"]([^»"]+)[»"]/.exec(frase)?.[1] ?? 'Hola, ¿pudiste revisar lo que te envié?';
    return { message: `Dejo programado el mensaje para ${para}.`, needsClarification: false, actions: [{ type: 'SCHEDULE_MESSAGE', contactSearch: para, body: texto, sendAt: new Date(Date.now() + 3_600_000).toISOString() }] };
  }
  if (/difusion/.test(f)) return { message: 'Dejo la difusión lista para que la revises.', needsClarification: false, actions: [{ type: 'OPEN_BROADCAST', name: frase.slice(0, 60), ...(hallar(lista('Etiquetas'))[0] ? { tagName: hallar(lista('Etiquetas'))[0] } : {}) }] };
  if (/flujo/.test(f)) return { message: 'Abro la creación de un flujo con tu idea.', needsClarification: false, actions: [{ type: 'OPEN_FLOW', name: frase.slice(0, 60) }] };
  if (/etiquet/.test(f)) {
    const [tag] = hallar(lista('Etiquetas'));
    if (!tag) return pregunta('¿Con qué etiqueta? No encontré ninguna de tu lista en la frase.');
    // «los que preguntaron por precio» = los que ya tienen la etiqueta de esa pregunta (no se busca en lo que dijeron).
    const origen = /precio|cuanto/.test(f) ? lista('Etiquetas').find((t) => /(pregunta|pide) precio/.test(en(t))) : undefined;
    const dias = /semana/.test(f) ? 7 : /mes/.test(f) ? 30 : undefined;
    return { message: `Etiqueto con «${tag}».`, needsClarification: false, actions: [{ type: 'TAG_CONTACTS', tagName: tag, ...(origen ? { fromTagName: origen } : {}), ...(dias ? { withinDays: dias } : {}) }] };
  }
  if (/mueve|mover|pasa/.test(f)) {
    const etapas = hallar(lista('Etapas'));
    if (etapas.length < 2) return pregunta('¿De qué etapa a cuál? Dime las dos, como aparecen en tu embudo.');
    return { message: `Muevo de «${etapas[0]}» a «${etapas[1]}».`, needsClarification: false, actions: [{ type: 'MOVE_STAGE', fromStage: etapas[0], toStage: etapas[1] }] };
  }
  if (/seguimiento|recordar|recuerdame/.test(f)) {
    const dueAt = new Date(Date.now() + 86_400_000).toISOString();
    return { message: 'Creo el seguimiento para mañana.', needsClarification: false, actions: [{ type: 'CREATE_FOLLOWUP', title: frase.slice(0, 120), dueAt }] };
  }
  return pregunta('No te entendí bien. ¿Quieres etiquetar, mover de etapa, crear un seguimiento, preparar una difusión o ver el resumen del día?');
}
