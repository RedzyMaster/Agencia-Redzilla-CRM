/*
 * IA de mentira, solo para pruebas y demostraciones: entiende las frases de la spec y de las pruebas con reglas cerradas.
 * Señales de encargo (`esEncargo`), temas (`temaNombrado`) y filtros (`filtrosDe`); «no lo hago» sale de `NO_LO_HACE`.
 * Fuera de eso no pretende entender español libre.
 * Límites conocidos: sin la lista de asesores, «el informe de camilo» (en minúscula) da el informe general; las órdenes en
 * «usted» («etiquete», «póngales») no son señal; una pregunta con «un seguimiento» propone crearlo (pide «sí» antes de
 * hacerlo); «configura el canal» pide más datos en vez de decir que no lo hace.
 */
type Tipo = 'CONVERSATIONS' | 'REPORT' | 'TEAM' | 'CONTACTS' | 'FOLLOWUPS' | 'AI_ACTIVITY' | 'TEAM_ACTIVITY' | 'DAY_SUMMARY';
type Filtros = Record<string, unknown>;
/** Lo que le falta para contestar o proponer: la pregunta la escribe la plataforma. */
type Falta = 'TOPIC' | 'CONTACT' | 'DATE_TIME' | 'TAG' | 'STAGE' | 'TEMPLATE' | 'MESSAGE_TEXT';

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

/** Saludos y muletillas del comienzo, que no cambian lo que se pide. */
const MULETILLAS = /^[^\p{L}\p{N}]*(?:(?:redzy|porfa|porfis|por favor|oye|hola|buenas)(?!\p{L})[^\p{L}\p{N}]*)*/u;
/*
 * Señales de que la frase encarga una tarea (lista cerrada, en cualquier parte). Sin ninguna, si nombra un tema es una
 * pregunta. Se leen sin tildes ni mayúsculas.
 */
// «Etiqueta» a secas se mira aparte, porque también es un nombre.
const VERBO_DE_ENCARGO = /\b(?!etiqueta\b)(etiqueta|etiquetar|marca|marcar|pon|poner|agrega|agregar|anade|anadir|arma|armar|mueve|mover|crea|crear|agenda|agendar|programa|programar|prepara|preparar|configura|resume|haz)(me|le|les|lo|la|los|las)?\b/;
/** «Pasa» solo encarga si es la orden de mover («¿qué pasa con…?» es una pregunta). */
const ORDEN_DE_PASAR = /(?<!\bque )\bpasar?(me|le|les|lo|la|los|las)?\b/;
/** «¿Quién me escribe?» pregunta; «escríbele» encarga. */
const ORDEN_DE_ESCRIBIR = /(?<!\b(me|nos|quien) )\bescribe(me|le|les|lo|la|los|las)?\b/;
const ORDEN_DE_RECORDAR = /\b(recuerda(s|me|le|les)?|recordar(me|le|les)?)\b/;
/** «Etiqueta» es verbo salvo que la palabra de antes la vuelva un nombre («con la etiqueta»). */
const ETIQUETA_COMO_VERBO = /(?<!\b(la|con|de|una|esa|esta|mi|su|sin|por|que|cada|tiene|tienen|alguna) )\betiqueta\b/;
/** Mandar o enviar solo encarga algo si dice qué. */
const VERBO_DE_ENVIO = /\b(manda|mandar|envia|enviar)(me|le|les|lo|la|los|las)?\b/;
const COSA_QUE_SE_ENVIA = /difusion|mensaje|resumen/;
// No hay temas de consulta sobre plantillas: nombrarlas va siempre por las acciones.
const NOMBRE_DE_ENCARGO = /plantilla|\b(una difusion|un (flujo|seguimiento))\b|\b(difusion|flujo)\b.* (a|para) |\bseguimiento (a|para|con)\b/;
const esEncargo = (f: string) => VERBO_DE_ENCARGO.test(f) || ETIQUETA_COMO_VERBO.test(f) || (VERBO_DE_ENVIO.test(f) && COSA_QUE_SE_ENVIA.test(f)) || NOMBRE_DE_ENCARGO.test(f) || ORDEN_DE_PASAR.test(f) || ORDEN_DE_ESCRIBIR.test(f) || ORDEN_DE_RECORDAR.test(f);
const NO_LO_HACE = /\b(borra|elimina|envia|manda|cobra|paga|exporta|descarga|grafica|configura|cambia|publica|(?<!se )llama|sube|imprime|factura)r?(le|les|me|lo|la|los|las)?\b|contrasena/;
/** Corta donde empieza otra pregunta. */
const OTRA_PREGUNTA = /[?;]+|\.\s+|\by\s+(?:adem[aá]s|tambi[eé]n)\s+|\by\s+(?=(?:c[oó]mo|cu[aá]nt[oa]s?|qu[eé]|qui[eé]n(?:es)?)(?!\p{L}))/iu;
/** Una coma, o «y» antes de artículo o posesivo: solo separan si los dos lados nombran un tema. */
const Y_OTRA_COSA = /(\s*,\s*|\s+y\s+(?=(?:el|la|los|las|mis|un)\s))/iu;

/** El tema que la frase nombra (sin contar el estado de un chat). */
function temaNombrado(f: string): Tipo | null {
  if (/como (va|vamos|esta) (el|mi) dia/.test(f)) return 'DAY_SUMMARY';
  if (/(hizo|hicieron|cambi).*equipo|equipo (hizo|cambio)|actividad del equipo|quien cambio/.test(f)) return 'TEAM_ACTIVITY';
  if (/\b(la ia|redzy)\b/.test(f) && /hizo|hicieron|hecho|actividad|resolvio/.test(f)) return 'AI_ACTIVITY';
  if (/seguimientos?\b/.test(f)) return 'FOLLOWUPS';
  if (/informe|\bventas\b|vendimos|embudo/.test(f)) return 'REPORT';
  if (/\bequipo\b|por asesor\b/.test(f)) return 'TEAM';
  if (/conversacion|\bchats?\b|escribieron|quien(es)? .*escrib/.test(f)) return 'CONVERSATIONS';
  if (/contactos?\b|\bclientes\b|\bbusca|\bencuentra/.test(f)) return 'CONTACTS';
  return null;
}

const UNIDADES: Record<string, number> = { d: 1, s: 7, m: 30, a: 365 };

function periodoDe(f: string): Filtros | null {
  const periodo = (kind: string, resto: Filtros = {}) => ({ kind, days: null, from: null, to: null, ...resto });
  const ultimos = (n: number, unidad: string) => periodo('LAST_N_DAYS', { days: Math.min(3660, Math.max(1, n * UNIDADES[unidad[0]])) });
  const fechas = /(\d{4}-\d{2}-\d{2}).*?(\d{4}-\d{2}-\d{2})/.exec(f);
  if (fechas) return periodo('RANGE', { from: fechas[1], to: fechas[2] });
  const cuantos = /\b(\d+) (dias?|semanas?|meses|mes|anos?)\b/.exec(f);
  if (cuantos) return ultimos(Number(cuantos[1]), cuantos[2]);
  const ultimo = /\bultim[oa] (dia|semana|mes|ano)\b/.exec(f);
  if (ultimo) return ultimos(1, ultimo[1]);
  if (/semana pasada/.test(f)) return periodo('LAST_WEEK');
  if (/mes pasado/.test(f)) return periodo('LAST_MONTH');
  if (/esta semana/.test(f)) return periodo('THIS_WEEK');
  if (/este mes/.test(f)) return periodo('THIS_MONTH');
  if (/\bayer\b/.test(f)) return periodo('YESTERDAY');
  if (/\bhoy\b/.test(f)) return periodo('TODAY');
  return null;
}

/** Una fecha que no existe («2026-02-31») no se puede consultar. */
const fechaImposible = (f: string) =>
  (f.match(/\d{4}-\d{2}-\d{2}/g) ?? []).some((dia) => {
    const fecha = new Date(`${dia}T00:00:00Z`);
    return Number.isNaN(fecha.getTime()) || !fecha.toISOString().startsWith(dia);
  });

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
  [/\bperdidos\b/, 'LOST'],
  [/\bclientes\b/, 'CUSTOMER'],
];
/** Palabras que pueden ir después de «de» y no son un asesor. */
const NO_ES_PERSONA =
  /^(whatsapp|instagram|messenger|telegram|tiktok|webchat|redzy|ia|hoy|ayer|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|el|la|los|las|este|esta|mi|mis|tu|su|quien|todos|todas|clientes?|contactos?|conversaciones|chats?|ventas?|seguimientos?|equipo|precio|respuesta|resultados|rendimiento|trabajo|soporte|primera)$/;
/** Lo que va tras «de»: nombre (y apellido) con mayúscula, o en minúscula si ahí termina o sigue un filtro. */
const TRAS_DE =
  /(?<!\p{L})(?:de la asesora|del asesor|asignad[oa]s? a|de)\s+(\p{Lu}\p{Ll}+(?:\s+\p{Lu}\p{Ll}+)?|\p{Ll}+(?:\s+(?!(?:sin|de|por|con|en|hoy|ayer|esta|este|y)(?!\p{L}))\p{Ll}+)?(?=\s*$|\s*[?!.,;]|\s+(?:sin|de|por|con|en|hoy|ayer|esta|este)(?!\p{L})))/gu;

const DICE_ETIQUETA = /(?:de\s+)?(?:la\s+)?etiqueta\s+|etiquetad[oa]s?\s+(?:como|con)\s+/iu;
/** Donde termina el nombre de una etiqueta que no está en la lista y vino sin comillas. */
const FIN_DE_ETIQUETA = /[?!.,;]|(?<!\p{L})(?:de|del|sin|por|con|en|y|tengo|hay|esta|este|hoy|ayer)(?!\p{L})/iu;

/** Separa la etiqueta nombrada del resto de la frase, para que su nombre no se lea como tema, estado ni asesor. */
function sacarEtiqueta(system: string, frase: string): { nombre?: string; resto: string } {
  const texto = frase.normalize('NFC');
  const dice = DICE_ETIQUETA.exec(texto);
  if (!dice) return { resto: texto };
  const despues = texto.slice(dice.index + dice[0].length);
  const entreComillas = /^[«"]([^»"]+)[»"]/.exec(despues);
  const conocida = listaDe(system, 'Etiquetas')
    .sort((a, b) => b.length - a.length)
    .find((t) => sinTildes(despues).startsWith(sinTildes(t)) && !/^[\p{L}\p{N}]/u.test(despues.slice(t.length)));
  const suelta = despues.split(FIN_DE_ETIQUETA)[0].trim();
  const nombre = (entreComillas?.[1] ?? conocida ?? suelta).slice(0, 60);
  const usado = entreComillas?.[0].length ?? conocida?.length ?? suelta.length;
  return { nombre: nombre || undefined, resto: `${texto.slice(0, dice.index)} ${despues.slice(usado)}` };
}

/** Lo que se busca en «busca a …»: un teléfono o un nombre; `undefined` si solo pide una lista. */
function buscado(texto: string): string | undefined {
  const busca = /(?:b[uú]sca(?:me|r)?|encuentra(?:me)?)\s+([^?!;]+)/iu.exec(texto)?.[1];
  if (!busca) return undefined;
  const telefono = /\+?\d[\d\s-]{5,}\d/.exec(busca)?.[0];
  const nombre = busca
    .replace(/^(?:(?:a|al|el|la|los)\s+)?(?:(?:contactos?|clientes?|n[uú]mero|tel[eé]fono)(?!\p{L})\s*(?:de\s+)?)?(?:que se llama\s+)?/iu, '')
    .replace(/[.\s]+$/, '');
  if (telefono) return telefono;
  return /^(de|con|sin|por|en|que|nuevos?|interesados|perdidos)?(?!\p{L})/iu.test(nombre) ? undefined : nombre.slice(0, 80);
}

/** Los filtros que la frase trae, leídos según el tema (también los que ese tema no tiene). */
function filtrosDe(system: string, tipo: Tipo, frase: string): Filtros {
  const { nombre: etiqueta, resto: texto } = sacarEtiqueta(system, frase);
  const f = sinTildes(texto);
  const filtros: Filtros = etiqueta ? { tagName: etiqueta } : {};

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
    // La palabra «clientes» sola ya pregunta por ese estado.
    const estado = ESTADOS_DE_CONTACTO.find(([r]) => r.test(f));
    if (estado) filtros.status = estado[1];
    const search = buscado(texto);
    if (search) {
      filtros.search = search;
      delete filtros.status;
    }
  }

  const canal = /\b(whatsapp|instagram|messenger|telegram|tiktok|webchat)\b/.exec(f)?.[1];
  if (canal) filtros.channel = canal.toUpperCase();
  const persona = [...texto.matchAll(TRAS_DE)].map((m) => m[1]).find((p) => !NO_ES_PERSONA.test(sinTildes(p.split(/\s+/)[0])));
  // En minúscula solo se cree donde el tema admite un asesor.
  const creible = persona && (/^\p{Lu}/u.test(persona) || FILTROS_DE[tipo].includes('advisorName'));
  if (creible && !filtros.search) filtros.advisorName = persona;
  return filtros;
}

function anteriorDe(system: string): (Filtros & { type: Tipo }) | null {
  const linea = /^Consulta anterior: (\{.*\})\s*$/m.exec(system)?.[1];
  return linea ? (JSON.parse(linea) as Filtros & { type: Tipo }) : null;
}

const tieneEstado = (f: string) => ESTADOS_DE_CHAT.some(([r]) => r.test(f));

const nombraTema = (frase: string) => temaNombrado(sinTildes(frase)) !== null || tieneEstado(sinTildes(frase));

/** Las preguntas que trae el mensaje, en orden. */
function separar(frase: string): string[] {
  return frase.split(OTRA_PREGUNTA).flatMap((trozo) => {
    // Los separadores quedan en las posiciones impares, para volver a unir lo que no eran dos preguntas.
    const [primera, ...resto] = trozo.split(Y_OTRA_COSA);
    const partes = [primera];
    for (let i = 0; i < resto.length; i += 2) {
      const antes = partes[partes.length - 1];
      if (nombraTema(antes) && nombraTema(resto[i + 1])) partes.push(resto[i + 1]);
      else partes[partes.length - 1] = antes + resto[i] + resto[i + 1];
    }
    return partes;
  });
}

/** Una sola pregunta: la consulta que pide, «no lo hago», o `null` si no es una pregunta que entienda. */
function leerPregunta(system: string, frase: string): { query: Filtros } | { unsupported: true } | null {
  const f = sinTildes(frase).replace(MULETILLAS, '');
  // Sin el nombre de la etiqueta: «Por cobrar» no es pedir un cobro.
  const { nombre: etiqueta, resto } = sacarEtiqueta(system, frase);
  const sinEtiqueta = sinTildes(resto).replace(MULETILLAS, '');
  if (NO_LO_HACE.test(sinEtiqueta)) return { unsupported: true };
  const nombrado = temaNombrado(sinEtiqueta);
  const porEstado = tieneEstado(f);
  const anterior = anteriorDe(system);
  const conY = /^y\b/.test(f);
  // Sigue con la consulta anterior si no nombra otro tema («¿y ayer?», «¿y los vencidos?»).
  const sigue = !!anterior && (nombrado ? conY && nombrado === anterior.type : (conY || !porEstado) && Object.keys(filtrosDe(system, anterior.type, frase)).length > 0);
  // Sin tema: un estado habla de chats y una etiqueta sola, de contactos.
  const tipo = sigue ? anterior.type : (nombrado ?? (porEstado ? 'CONVERSATIONS' : etiqueta ? 'CONTACTS' : null));
  if (!tipo) return null;

  const filtros = filtrosDe(system, tipo, frase);
  if (fechaImposible(f) || Object.keys(filtros).some((k) => !FILTROS_DE[tipo].includes(k))) return { unsupported: true };
  const heredado: Filtros = sigue ? { ...anterior } : {};
  if (heredado.period) heredado.period = { days: null, from: null, to: null, ...(heredado.period as Filtros) };
  return { query: { ...SIN_FILTROS, ...heredado, ...filtros, type: tipo } };
}

/** Respuesta simulada de Redzy (D1): lee la frase y devuelve una propuesta en la forma plana que el servicio le pide a la IA. */
export function proponerComoRedzy(system: string, frase: string): { message: string; needsClarification: boolean; missing: Falta; actions: Record<string, unknown>[]; query: Filtros | null; unsupported: boolean; extra: boolean } {
  const nada = { missing: 'TOPIC' as Falta, query: null, unsupported: false, extra: false };
  const acciones = proponerAcciones(system, frase);
  const { nombre: etiqueta, resto } = sacarEtiqueta(system, frase);
  // Una tarea de antes solo se convierte en pregunta si la frase nombra algo que consultar.
  if (!esEncargo(sinTildes(frase)) && (!acciones.actions.length || etiqueta || nombraTema(resto))) {
    const preguntas = separar(frase).map((s) => leerPregunta(system, s)).filter((p) => p !== null);
    if (preguntas.length) {
      const [primera] = preguntas;
      const comun = { ...nada, needsClarification: false, actions: [], extra: preguntas.length > 1 };
      return 'query' in primera ? { ...comun, message: 'Lo consulto.', query: primera.query } : { ...comun, message: 'Eso todavía no lo hago.', unsupported: true };
    }
  }
  return { ...nada, ...acciones };
}

function proponerAcciones(system: string, frase: string): { message: string; needsClarification: boolean; missing?: Falta; actions: Record<string, unknown>[] } {
  const lista = (rotulo: string) => (new RegExp(`^${rotulo}: (.*)$`, 'm').exec(system)?.[1] ?? '').split(' | ').map((s) => s.trim()).filter((s) => s && !s.startsWith('('));
  const en = (txt: string) => txt.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const f = en(frase);
  const hallar = (opciones: string[]) => opciones.filter((o) => f.includes(en(o))).sort((a, b) => f.indexOf(en(a)) - f.indexOf(en(b)));
  const pregunta = (missing: Falta, message: string) => ({ message, needsClarification: true, missing, actions: [] });

  if (/resum/.test(f)) return { message: 'Te resumo el día.', needsClarification: false, actions: [{ type: 'DAY_SUMMARY' }] };
  const para = /\bpara ([\p{L}][\p{L}]*(?: [\p{L}][\p{L}]*)?)/iu.exec(frase)?.[1];
  if (/plantilla/.test(f)) {
    const [t] = hallar(lista('Plantillas'));
    const nombre = t ?? lista('Plantillas')[0];
    if (!nombre) return pregunta('TEMPLATE', 'No tienes plantillas aprobadas todavía.');
    return { message: `Te sugiero la plantilla «${nombre}».`, needsClarification: false, actions: [{ type: 'SUGGEST_TEMPLATE', templateName: nombre, ...(para ? { contactSearch: para } : {}) }] };
  }
  if (/program/.test(f) && /mensaje/.test(f)) {
    if (!para) return pregunta('CONTACT', '¿Para quién es el mensaje? Dime el nombre del contacto.');
    const texto = /[«"]([^»"]+)[»"]/.exec(frase)?.[1] ?? 'Hola, ¿pudiste revisar lo que te envié?';
    return { message: `Dejo programado el mensaje para ${para}.`, needsClarification: false, actions: [{ type: 'SCHEDULE_MESSAGE', contactSearch: para, body: texto, sendAt: new Date(Date.now() + 3_600_000).toISOString() }] };
  }
  if (/difusion/.test(f)) return { message: 'Dejo la difusión lista para que la revises.', needsClarification: false, actions: [{ type: 'OPEN_BROADCAST', name: frase.slice(0, 60), ...(hallar(lista('Etiquetas'))[0] ? { tagName: hallar(lista('Etiquetas'))[0] } : {}) }] };
  if (/flujo/.test(f)) return { message: 'Abro la creación de un flujo con tu idea.', needsClarification: false, actions: [{ type: 'OPEN_FLOW', name: frase.slice(0, 60) }] };
  if (/etiquet/.test(f)) {
    const [tag] = hallar(lista('Etiquetas'));
    if (!tag) return pregunta('TAG', '¿Con qué etiqueta? No encontré ninguna de tu lista en la frase.');
    // «los que preguntaron por precio» = los que ya tienen la etiqueta de esa pregunta (no se busca en lo que dijeron).
    const origen = /precio|cuanto/.test(f) ? lista('Etiquetas').find((t) => /(pregunta|pide) precio/.test(en(t))) : undefined;
    const dias = /semana/.test(f) ? 7 : /mes/.test(f) ? 30 : undefined;
    return { message: `Etiqueto con «${tag}».`, needsClarification: false, actions: [{ type: 'TAG_CONTACTS', tagName: tag, ...(origen ? { fromTagName: origen } : {}), ...(dias ? { withinDays: dias } : {}) }] };
  }
  if (/mueve|mover|pasa/.test(f)) {
    const etapas = hallar(lista('Etapas'));
    if (etapas.length < 2) return pregunta('STAGE', '¿De qué etapa a cuál? Dime las dos, como aparecen en tu embudo.');
    return { message: `Muevo de «${etapas[0]}» a «${etapas[1]}».`, needsClarification: false, actions: [{ type: 'MOVE_STAGE', fromStage: etapas[0], toStage: etapas[1] }] };
  }
  if (/seguimiento|recordar|recuerdame/.test(f)) {
    const dueAt = new Date(Date.now() + 86_400_000).toISOString();
    return { message: 'Creo el seguimiento para mañana.', needsClarification: false, actions: [{ type: 'CREATE_FOLLOWUP', title: frase.slice(0, 120), dueAt }] };
  }
  return pregunta('TOPIC', 'No te entendí bien. ¿Quieres etiquetar, mover de etapa, crear un seguimiento, preparar una difusión o ver el resumen del día?');
}
