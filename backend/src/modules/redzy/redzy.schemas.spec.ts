import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { Periodo } from '../analytics/period.js';
import {
  consultaPropuestaSchema,
  consultaResueltaSchema,
  aPropuestaEstricta,
  consultarSchema,
  pedirSchema,
  periodoSchema,
  propuestaParaIASchema,
  propuestaSchema,
  rolPermiteConsulta,
  ROLES_POR_CONSULTA,
} from './redzy.schemas.js';

const acepta = (esquema: z.ZodType, valor: unknown) => expect(esquema.safeParse(valor).success, JSON.stringify(valor)).toBe(true);
/** Rechaza `valor` y, de control, acepta `valido`: así un esquema que lo rechaza todo no pasa la prueba. */
const rechaza = (esquema: z.ZodType, valor: unknown, valido: unknown) => {
  acepta(esquema, valido);
  expect(esquema.safeParse(valor).success, JSON.stringify(valor)).toBe(false);
};

const HOY = { kind: 'TODAY' };

describe('periodoSchema', () => {
  it.each<Periodo>([
    { kind: 'TODAY' },
    { kind: 'YESTERDAY' },
    { kind: 'THIS_WEEK' },
    { kind: 'LAST_WEEK' },
    { kind: 'THIS_MONTH' },
    { kind: 'LAST_MONTH' },
    { kind: 'LAST_N_DAYS', days: 1 },
    { kind: 'LAST_N_DAYS', days: 500 },
    { kind: 'LAST_N_DAYS', days: 3660 },
    { kind: 'RANGE', from: '2027-01-01', to: '2027-01-31' },
    { kind: 'RANGE', from: '2028-02-29', to: '2028-02-29' },
  ])('acepta %j tal cual', (periodo) => {
    expect(periodoSchema.safeParse(periodo).data).toEqual(periodo);
  });

  it.each([0, -1, 3661, 1.5, '7', undefined])('rechaza days = %j', (days) => {
    rechaza(periodoSchema, { kind: 'LAST_N_DAYS', days }, { kind: 'LAST_N_DAYS', days: 7 });
  });

  it.each(['2027-02-31', '2027-02-29', '2027-13-01', '2027-00-10', '31-01-2027', '2027-1-5', '2027-01-05T10:00:00Z', 'ayer', ''])('rechaza la fecha %j en from y en to', (fecha) => {
    const bien = { kind: 'RANGE', from: '2027-01-01', to: '2027-01-31' };
    rechaza(periodoSchema, { ...bien, from: fecha }, bien);
    rechaza(periodoSchema, { ...bien, to: fecha }, bien);
  });

  it('rechaza otro kind, campos de más y un rango incompleto', () => {
    rechaza(periodoSchema, { kind: 'NEXT_WEEK' }, HOY);
    rechaza(periodoSchema, { kind: 'TODAY', days: 3 }, HOY);
    rechaza(periodoSchema, { kind: 'LAST_N_DAYS', days: 3, from: '2027-01-01' }, HOY);
    rechaza(periodoSchema, { kind: 'RANGE', from: '2027-01-01' }, HOY);
  });
});

const CONSULTAS = [
  { type: 'CONVERSATIONS' },
  { type: 'CONVERSATIONS', period: HOY, state: 'UNANSWERED', advisorName: 'Ana', tagName: 'Interesados', channel: 'WHATSAPP' },
  { type: 'CONVERSATIONS', state: 'UNREAD' },
  { type: 'CONVERSATIONS', state: 'OVERDUE' },
  { type: 'CONVERSATIONS', state: 'UNASSIGNED' },
  { type: 'CONVERSATIONS', state: 'HANDOFF' },
  ...['WEBCHAT', 'INSTAGRAM', 'MESSENGER', 'TELEGRAM', 'TIKTOK'].map((channel) => ({ type: 'CONVERSATIONS', channel })),
  { type: 'REPORT' },
  { type: 'REPORT', period: { kind: 'LAST_N_DAYS', days: 500 } },
  { type: 'TEAM' },
  { type: 'TEAM', period: HOY, advisorName: 'Ana' },
  { type: 'CONTACTS' },
  { type: 'CONTACTS', tagName: 'Interesados', status: 'NEW', search: 'ana' },
  { type: 'CONTACTS', status: 'INTERESTED' },
  { type: 'CONTACTS', status: 'CUSTOMER' },
  { type: 'CONTACTS', status: 'LOST' },
  { type: 'FOLLOWUPS' },
  { type: 'FOLLOWUPS', bucket: 'OVERDUE' },
  { type: 'FOLLOWUPS', bucket: 'TODAY' },
  { type: 'FOLLOWUPS', bucket: 'UPCOMING' },
  { type: 'AI_ACTIVITY' },
  { type: 'AI_ACTIVITY', period: HOY },
  { type: 'TEAM_ACTIVITY' },
  { type: 'TEAM_ACTIVITY', period: HOY, advisorName: 'Ana' },
  { type: 'DAY_SUMMARY' },
];

describe('consultaPropuestaSchema', () => {
  it.each(CONSULTAS)('acepta %j tal cual', (consulta) => {
    expect(consultaPropuestaSchema.safeParse(consulta).data).toEqual(consulta);
  });

  it('rechaza un tipo fuera de la lista', () => {
    rechaza(consultaPropuestaSchema, { type: 'SALES' }, { type: 'REPORT' });
    rechaza(consultaPropuestaSchema, {}, { type: 'REPORT' });
  });

  it.each([
    ['CONVERSATIONS', { status: 'NEW' }],
    ['CONVERSATIONS', { assigneeId: 'u1' }],
    ['REPORT', { channel: 'WHATSAPP' }],
    ['TEAM', { tagName: 'x' }],
    ['CONTACTS', { period: HOY }],
    ['FOLLOWUPS', { period: HOY }],
    ['AI_ACTIVITY', { advisorName: 'Ana' }],
    ['TEAM_ACTIVITY', { channel: 'WHATSAPP' }],
    ['DAY_SUMMARY', { period: HOY }],
  ])('%s rechaza el campo que no admite %j', (type, extra) => {
    rechaza(consultaPropuestaSchema, { type, ...extra }, { type });
  });

  it('rechaza valores fuera de las listas', () => {
    rechaza(consultaPropuestaSchema, { type: 'CONVERSATIONS', state: 'CLOSED' }, { type: 'CONVERSATIONS' });
    rechaza(consultaPropuestaSchema, { type: 'CONVERSATIONS', channel: 'SMS' }, { type: 'CONVERSATIONS' });
    rechaza(consultaPropuestaSchema, { type: 'CONTACTS', status: 'VIP' }, { type: 'CONTACTS' });
    rechaza(consultaPropuestaSchema, { type: 'FOLLOWUPS', bucket: 'DONE' }, { type: 'FOLLOWUPS' });
  });

  it('recorta los textos y les pone tope', () => {
    expect(consultaPropuestaSchema.safeParse({ type: 'CONTACTS', tagName: '  Interesados  ', search: ' ana ' }).data).toEqual({ type: 'CONTACTS', tagName: 'Interesados', search: 'ana' });
    for (const [type, campo, tope] of [['CONVERSATIONS', 'advisorName', 60], ['CONVERSATIONS', 'tagName', 60], ['TEAM', 'advisorName', 60], ['TEAM_ACTIVITY', 'advisorName', 60], ['CONTACTS', 'tagName', 60], ['CONTACTS', 'search', 80]] as const) {
      rechaza(consultaPropuestaSchema, { type, [campo]: 'a'.repeat(tope + 1) }, { type, [campo]: 'a'.repeat(tope) });
    }
    rechaza(consultaPropuestaSchema, { type: 'TEAM', advisorName: '   ' }, { type: 'TEAM' });
  });
});

describe('propuestaSchema', () => {
  const hoy = { message: 'Muevo', needsClarification: false, actions: [{ type: 'MOVE_STAGE', fromStage: 'Nuevo', toStage: 'Interesado' }] };

  it('una propuesta de acciones sigue valiendo tal cual', () => {
    expect(propuestaSchema.safeParse(hoy).data).toEqual(hoy);
  });

  it('acepta la consulta, null, unsupported y extra', () => {
    const con = { message: '', needsClarification: false, actions: [], query: { type: 'REPORT', period: HOY }, unsupported: false, extra: true };
    expect(propuestaSchema.safeParse(con).data).toEqual(con);
    expect(propuestaSchema.safeParse({ ...hoy, query: null }).data).toEqual({ ...hoy, query: null });
  });

  it('rechaza una consulta fuera de la lista y marcas que no son sí o no', () => {
    rechaza(propuestaSchema, { ...hoy, query: { type: 'SALES' } }, hoy);
    rechaza(propuestaSchema, { ...hoy, query: { type: 'REPORT', channel: 'WHATSAPP' } }, hoy);
    rechaza(propuestaSchema, { ...hoy, unsupported: 'sí' }, hoy);
    rechaza(propuestaSchema, { ...hoy, extra: 1 }, hoy);
  });

  it('el estricto se convierte a JSON Schema, pero pasa de 24 opcionales y por eso no se le envía a la IA', () => {
    expect(medir(propuestaSchema).opcionales).toBeGreaterThan(24);
    expect(() => z.toJSONSchema(propuestaSchema)).not.toThrow();
    expect(() => zodOutputFormat(propuestaSchema)).not.toThrow();
    expect(JSON.stringify(z.toJSONSchema(propuestaSchema))).toContain('TEAM_ACTIVITY');
  });
});

const RESUELTA = { type: 'CONVERSATIONS', period: HOY, state: 'UNANSWERED', assigneeId: 'u1', tagId: 't1', channelIds: ['c1', 'c2'], status: 'NEW', search: 'ana', bucket: 'TODAY' };

describe('consultaResueltaSchema', () => {
  it('acepta todos sus campos y cada tipo', () => {
    expect(consultaResueltaSchema.safeParse(RESUELTA).data).toEqual(RESUELTA);
    for (const type of ['CONVERSATIONS', 'REPORT', 'TEAM', 'CONTACTS', 'FOLLOWUPS', 'AI_ACTIVITY', 'TEAM_ACTIVITY', 'DAY_SUMMARY']) acepta(consultaResueltaSchema, { type });
  });

  it.each([
    { type: 'SALES' },
    { advisorName: 'Ana' },
    { tagName: 'x' },
    { channel: 'WHATSAPP' },
    { accountId: 'otra' },
    { assigneeId: '' },
    { assigneeId: 'a'.repeat(65) },
    { tagId: 'a'.repeat(65) },
    { channelIds: [''] },
    { channelIds: ['a'.repeat(65)] },
    { channelIds: Array.from({ length: 21 }, (_, i) => `c${i}`) },
    { state: 'CLOSED' },
    { status: 'VIP' },
    { bucket: 'DONE' },
    { search: 'a'.repeat(81) },
    { period: { kind: 'RANGE', from: '2027-02-31', to: '2027-03-01' } },
  ])('rechaza %j', (cambio) => {
    rechaza(consultaResueltaSchema, { ...RESUELTA, ...cambio }, RESUELTA);
  });

  it('una búsqueda vacía no es un filtro: se rechaza aquí y en la consulta propuesta', () => {
    for (const search of ['', '   ']) {
      rechaza(consultaResueltaSchema, { type: 'CONTACTS', search }, { type: 'CONTACTS', search: 'a' });
      rechaza(consultaPropuestaSchema, { type: 'CONTACTS', search }, { type: 'CONTACTS', search: 'a' });
    }
  });

  it('una búsqueda de solo «@» no filtra nada: se rechaza', () => {
    for (const search of ['@', '@@', ' @ ', '@ @']) {
      rechaza(consultaResueltaSchema, { type: 'CONTACTS', search }, { type: 'CONTACTS', search: '@ana' });
      rechaza(consultaPropuestaSchema, { type: 'CONTACTS', search }, { type: 'CONTACTS', search: 'ana@correo.co' });
    }
  });

  it('acepta los topes justos', () => {
    acepta(consultaResueltaSchema, { type: 'CONTACTS', assigneeId: 'a'.repeat(64), channelIds: Array.from({ length: 20 }, (_, i) => `c${i}`) });
  });
});

describe('pedirSchema', () => {
  it('sin context acepta exactamente { text }', () => {
    expect(pedirSchema.safeParse({ text: 'hola redzy' }).data).toStrictEqual({ text: 'hola redzy' });
  });

  it('acepta la consulta anterior como context', () => {
    expect(pedirSchema.safeParse({ text: 'y ayer', context: RESUELTA }).data).toEqual({ text: 'y ayer', context: RESUELTA });
  });

  it('rechaza un context con campos de más', () => {
    rechaza(pedirSchema, { text: 'y ayer', context: { type: 'REPORT', advisorName: 'Ana' } }, { text: 'y ayer', context: { type: 'REPORT' } });
  });
});

describe('consultarSchema', () => {
  it('acepta la consulta con o sin cursor', () => {
    expect(consultarSchema.safeParse({ query: RESUELTA }).data).toEqual({ query: RESUELTA });
    acepta(consultarSchema, { query: RESUELTA, cursor: 'a'.repeat(200) });
  });

  it('rechaza un campo desconocido en query, un cursor largo y la falta de query', () => {
    const bien = { query: { type: 'REPORT' } };
    rechaza(consultarSchema, { query: { type: 'REPORT', otro: 1 } }, bien);
    rechaza(consultarSchema, { ...bien, cursor: 'a'.repeat(201) }, bien);
    rechaza(consultarSchema, {}, bien);
  });
});

describe('roles por consulta (tabla del plan)', () => {
  const ROLES = ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR', 'VIEWER'] as const;
  const s = true;
  const n = false;

  // [consulta, estado, filtra por otro asesor, OWNER, ADMIN, MANAGER, ADVISOR, VIEWER]
  it.each([
    ['CONVERSATIONS', undefined, n, s, s, s, s, n],
    ['CONVERSATIONS', 'UNANSWERED', n, s, s, s, s, n],
    ['CONVERSATIONS', 'UNREAD', n, s, s, s, s, n],
    ['CONVERSATIONS', 'OVERDUE', n, s, s, s, s, n],
    ['CONVERSATIONS', 'HANDOFF', n, s, s, s, s, n],
    ['CONVERSATIONS', 'UNASSIGNED', n, s, s, s, n, n],
    ['REPORT', undefined, n, s, s, s, s, n],
    ['CONTACTS', undefined, n, s, s, s, s, n],
    ['FOLLOWUPS', undefined, n, s, s, s, s, n],
    ['DAY_SUMMARY', undefined, n, s, s, s, s, n],
    ['TEAM', undefined, n, s, s, s, s, n],
    ['AI_ACTIVITY', undefined, n, s, s, s, n, n],
    ['TEAM_ACTIVITY', undefined, n, s, s, n, n, n],
    ['CONVERSATIONS', undefined, s, s, s, s, n, n],
    ['REPORT', undefined, s, s, s, s, n, n],
    ['CONTACTS', undefined, s, s, s, s, n, n],
    ['FOLLOWUPS', undefined, s, s, s, s, n, n],
    ['DAY_SUMMARY', undefined, s, s, s, s, n, n],
    ['TEAM', undefined, s, s, s, s, n, n],
    ['AI_ACTIVITY', undefined, s, s, s, s, n, n],
    ['TEAM_ACTIVITY', undefined, s, s, s, n, n, n],
  ] as const)('%s estado=%s otro asesor=%s', (type, state, filtraPorOtroAsesor, ...esperado) => {
    expect(ROLES.map((rol) => rolPermiteConsulta(rol, { type, state }, { filtraPorOtroAsesor }))).toEqual(esperado);
  });

  it('la lista por tipo coincide con la tabla', () => {
    const todos = ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'];
    expect(ROLES_POR_CONSULTA).toEqual({
      CONVERSATIONS: todos,
      REPORT: todos,
      TEAM: todos,
      CONTACTS: todos,
      FOLLOWUPS: todos,
      DAY_SUMMARY: todos,
      AI_ACTIVITY: ['OWNER', 'ADMIN', 'MANAGER'],
      TEAM_ACTIVITY: ['OWNER', 'ADMIN'],
    });
  });
});

/** Cuenta, sobre el formato que de verdad viaja, lo que Anthropic limita: campos opcionales y campos con unión. */
function medir(esquema: z.ZodType) {
  const total = { opcionales: 0, uniones: 0 };
  const recorrer = (nodo: unknown) => {
    if (!nodo || typeof nodo !== 'object') return;
    const { properties, required = [] } = nodo as { properties?: Record<string, unknown>; required?: string[] };
    for (const campo of Object.keys(properties ?? {})) if (!required.includes(campo)) total.opcionales++;
    const { anyOf, oneOf, type } = nodo as { anyOf?: unknown; oneOf?: unknown; type?: unknown };
    if (anyOf || oneOf || Array.isArray(type)) total.uniones++;
    Object.values(nodo).forEach(recorrer);
  };
  recorrer((zodOutputFormat(esquema) as { schema: unknown }).schema);
  return total;
}

/** Lo que las salidas estructuradas no admiten: objetos abiertos y ciertas palabras clave. */
function infracciones(esquema: unknown) {
  const halladas: string[] = [];
  const recorrer = (nodo: unknown) => {
    if (!nodo || typeof nodo !== 'object') return;
    const n = nodo as { type?: unknown; additionalProperties?: unknown };
    if (n.type === 'object' && n.additionalProperties !== false) halladas.push('objeto abierto');
    halladas.push(...['oneOf', 'not', 'minimum', 'maximum', 'maxItems', 'nullable'].filter((clave) => clave in nodo));
    Object.values(nodo).forEach(recorrer);
  };
  recorrer(esquema);
  return halladas;
}

const SIN_FILTROS = { period: null, state: null, advisorName: null, tagName: null, channel: null, status: null, search: null, bucket: null };
const SIN_DATOS = { days: null, from: null, to: null };
const plana = (query: Record<string, unknown> | null, actions: unknown[] = []) => ({ message: 'Vale', needsClarification: false, actions, query: query && { ...SIN_FILTROS, ...query }, unsupported: false, extra: false, missing: 'TOPIC' });
const estricta = (query?: Record<string, unknown>, actions: unknown[] = []) => ({ message: 'Vale', needsClarification: false, actions, ...(query && { query }), unsupported: false, extra: false });
const ACCION = { type: 'CREATE_FOLLOWUP', title: 'Llamar', dueAt: '2027-01-05T10:00:00-05:00' };

describe('esquema que se envía a la IA', () => {
  it('el medidor cuenta también las uniones que no cuelgan de un campo (en listas y en $defs)', () => {
    const union = z.discriminatedUnion('t', [z.object({ t: z.literal('a') }), z.object({ t: z.literal('b') })]);
    expect(medir(z.object({ lista: z.array(union) })).uniones).toBe(1);
  });

  it('el plano cabe con margen: como máximo 20 opcionales y 14 uniones', () => {
    const { opcionales, uniones } = medir(propuestaParaIASchema);
    expect(opcionales, `opcionales del plano: ${opcionales} (tope 20)`).toBeLessThanOrEqual(20);
    expect(uniones, `uniones del plano: ${uniones} (tope 14)`).toBeLessThanOrEqual(14);
    // Que de verdad se haya medido algo: la consulta entera viaja.
    expect(JSON.stringify(z.toJSONSchema(propuestaParaIASchema))).toContain('TEAM_ACTIVITY');
    // Alarma de las reglas de salidas estructuradas. El control demuestra que la alarma sí salta.
    expect(infracciones(z.toJSONSchema(z.looseObject({ n: z.number().min(1) })))).toEqual(['objeto abierto', 'minimum']);
    const enviado = (zodOutputFormat(propuestaParaIASchema) as { schema: { $defs?: Record<string, object> } }).schema;
    expect(infracciones(enviado)).toEqual([]);
    expect(Object.entries(enviado.$defs ?? {}).filter(([, definicion]) => Object.keys(definicion).length === 0)).toEqual([]);
  });

  it('a los compatibles con OpenAI también se les dice que ningún objeto admite campos de más', () => {
    // Es el texto que reciben: `z.toJSONSchema` del mismo esquema.
    expect(infracciones(z.toJSONSchema(propuestaParaIASchema)).filter((i) => i === 'objeto abierto')).toEqual([]);
  });

  it('el estricto no se envía: pasa de 24 opcionales', () => {
    const { opcionales } = medir(propuestaSchema);
    expect(opcionales, `opcionales del estricto: ${opcionales}`).toBeGreaterThan(24);
  });

  it('«missing» es una lista cerrada; sin valor, o con uno que no está en la lista, es TOPIC', () => {
    const FALTAS = ['TOPIC', 'CONTACT', 'DATE_TIME', 'TAG', 'STAGE', 'TEMPLATE', 'MESSAGE_TEXT'];
    const faltaDe = (cambio: object) => propuestaParaIASchema.safeParse({ message: '', needsClarification: true, actions: [], ...cambio }).data?.missing;
    for (const missing of FALTAS) expect(faltaDe({ missing })).toBe(missing);
    for (const cambio of [{}, { missing: null }, { missing: 'PRECIO' }, { missing: 'Ya borré todo' }, { missing: 3 }]) expect(faltaDe(cambio), JSON.stringify(cambio)).toBe('TOPIC');
    // A la IA le llega la lista entera.
    const enviado = (zodOutputFormat(propuestaParaIASchema) as { schema: { properties: { missing?: { enum?: string[] } } } }).schema;
    expect(enviado.properties.missing?.enum).toEqual(FALTAS);
  });

  it('completa query, unsupported, extra y missing cuando el proveedor los omite', () => {
    const vieja = { message: 'Vale', needsClarification: false, actions: [ACCION] };
    expect(propuestaParaIASchema.safeParse(vieja).data).toStrictEqual({ ...vieja, query: null, unsupported: false, extra: false, missing: 'TOPIC' });
    // Los tres campos de siempre sí se exigen.
    for (const falta of ['message', 'needsClarification', 'actions']) rechaza(propuestaParaIASchema, { ...vieja, [falta]: undefined }, plana(null));
  });

  it('dentro de la consulta y del periodo exige cada campo', () => {
    const completa = plana({ type: 'REPORT', period: { kind: 'TODAY', ...SIN_DATOS } });
    expect(propuestaParaIASchema.safeParse(completa).data).toEqual(completa);
    for (const falta of ['type', ...Object.keys(SIN_FILTROS)]) rechaza(propuestaParaIASchema, { ...completa, query: { ...completa.query, [falta]: undefined } }, completa);
    for (const falta of ['kind', ...Object.keys(SIN_DATOS)]) rechaza(propuestaParaIASchema, plana({ type: 'REPORT', period: { kind: 'TODAY', ...SIN_DATOS, [falta]: undefined } }), completa);
  });
});

describe('aPropuestaEstricta', () => {
  const rango = { kind: 'RANGE', days: null, from: '2027-01-01', to: '2027-01-31' };
  const hoyPlano = { kind: 'TODAY', ...SIN_DATOS };

  it.each([
    ['en query', { type: 'REPORT' }, { type: 'REPORT', minValue: 5 }],
    ['en query, aunque venga en null', { type: 'REPORT' }, { type: 'REPORT', minValue: null }],
    ['en period', { type: 'REPORT', period: hoyPlano }, { type: 'REPORT', period: { ...hoyPlano, minValue: 5 } }],
    ['en period, aunque venga en null', { type: 'REPORT', period: hoyPlano }, { type: 'REPORT', period: { ...hoyPlano, minValue: null } }],
  ])('un campo de más %s pasa el plano sin borrarse y lo rechaza la conversión', (_donde, valida, sobra) => {
    expect(aPropuestaEstricta(propuestaParaIASchema.parse(plana(valida)) as never)).not.toBeNull();
    const leida = propuestaParaIASchema.safeParse(plana(sobra));
    expect(leida.data).toStrictEqual(plana(sobra));
    expect(aPropuestaEstricta(leida.data as never)).toBeNull();
    for (const senal of [{ needsClarification: true }, { unsupported: true }]) {
      expect(aPropuestaEstricta(propuestaParaIASchema.parse({ ...plana(sobra, [ACCION]), ...senal }) as never)).toStrictEqual({ ...estricta(), ...senal });
    }
  });

  const malFormada = { type: 'REPORT', period: { kind: 'RANGE', ...SIN_DATOS } };

  it.each([
    ['una pregunta de vuelta', { needsClarification: true, message: '¿De qué fecha a qué fecha?' }, malFormada],
    ['un «eso no lo hago»', { unsupported: true }, { type: 'REPORT', channel: 'WHATSAPP' }],
    ['una pregunta de vuelta con un campo de más', { needsClarification: true }, { type: 'REPORT', minValue: 5 }],
  ])('no pierde %s por una consulta mal formada: la descarta junto con las acciones', (_caso, senal, query) => {
    expect(aPropuestaEstricta({ ...plana(query, [ACCION]), ...senal } as never)).toStrictEqual({ ...estricta(), ...senal });
  });

  it.each(['', '   '])('una búsqueda %j es lo mismo que no buscar', (search) => {
    expect(aPropuestaEstricta(plana({ type: 'CONTACTS', search }) as never)).toStrictEqual(estricta({ type: 'CONTACTS' }));
  });

  it.each([
    [{ type: 'CONVERSATIONS', period: { kind: 'TODAY', ...SIN_DATOS }, state: 'UNANSWERED', advisorName: 'Ana', tagName: 'Interesados', channel: 'WHATSAPP' }, { type: 'CONVERSATIONS', period: { kind: 'TODAY' }, state: 'UNANSWERED', advisorName: 'Ana', tagName: 'Interesados', channel: 'WHATSAPP' }],
    [{ type: 'REPORT', period: { ...SIN_DATOS, kind: 'LAST_N_DAYS', days: 500 } }, { type: 'REPORT', period: { kind: 'LAST_N_DAYS', days: 500 } }],
    [{ type: 'TEAM', period: rango, advisorName: 'Ana' }, { type: 'TEAM', period: { kind: 'RANGE', from: '2027-01-01', to: '2027-01-31' }, advisorName: 'Ana' }],
    [{ type: 'CONTACTS', tagName: 'Interesados', status: 'NEW', search: 'ana' }, { type: 'CONTACTS', tagName: 'Interesados', status: 'NEW', search: 'ana' }],
    [{ type: 'FOLLOWUPS', bucket: 'OVERDUE' }, { type: 'FOLLOWUPS', bucket: 'OVERDUE' }],
    [{ type: 'AI_ACTIVITY' }, { type: 'AI_ACTIVITY' }],
    [{ type: 'TEAM_ACTIVITY', advisorName: 'Ana' }, { type: 'TEAM_ACTIVITY', advisorName: 'Ana' }],
    [{ type: 'DAY_SUMMARY' }, { type: 'DAY_SUMMARY' }],
  ])('convierte %j', (query, esperada) => {
    expect(aPropuestaEstricta(propuestaParaIASchema.parse(plana(query)) as never)).toStrictEqual(estricta(esperada));
  });

  it('una propuesta solo con acciones queda como las de hoy', () => {
    expect(aPropuestaEstricta(propuestaParaIASchema.parse(plana(null, [ACCION])) as never)).toStrictEqual(estricta(undefined, [ACCION]));
  });

  it('si vienen consulta y acciones, manda la consulta', () => {
    expect(aPropuestaEstricta(propuestaParaIASchema.parse(plana({ type: 'REPORT' }, [ACCION])) as never)).toStrictEqual(estricta({ type: 'REPORT' }));
  });

  it('conserva unsupported y extra', () => {
    expect(aPropuestaEstricta({ ...plana(null), unsupported: true, extra: true } as never)).toMatchObject({ unsupported: true, extra: true });
  });

  it.each([
    ['un campo que ese tipo no admite', { type: 'REPORT' }, { type: 'REPORT', channel: 'WHATSAPP' }],
    ['RANGE sin fechas', { type: 'REPORT', period: rango }, { type: 'REPORT', period: { kind: 'RANGE', ...SIN_DATOS } }],
    ['RANGE sin fecha final', { type: 'REPORT', period: rango }, { type: 'REPORT', period: { ...rango, to: null } }],
    ['una fecha imposible', { type: 'REPORT', period: rango }, { type: 'REPORT', period: { ...rango, to: '2027-02-31' } }],
    ['LAST_N_DAYS sin days', { type: 'REPORT', period: { ...SIN_DATOS, kind: 'LAST_N_DAYS', days: 3 } }, { type: 'REPORT', period: { kind: 'LAST_N_DAYS', ...SIN_DATOS } }],
    ['days fuera de rango', { type: 'REPORT', period: { ...SIN_DATOS, kind: 'LAST_N_DAYS', days: 1 } }, { type: 'REPORT', period: { ...SIN_DATOS, kind: 'LAST_N_DAYS', days: 0 } }],
    ['TODAY con days', { type: 'REPORT', period: hoyPlano }, { type: 'REPORT', period: { ...hoyPlano, days: 3 } }],
    ['un nombre vacío', { type: 'TEAM', advisorName: 'Ana' }, { type: 'TEAM', advisorName: '' }],
  ])('devuelve null sin lanzar con %s', (_caso, valida, query) => {
    // Control: la misma consulta sin lo que sobra sí convierte.
    expect(aPropuestaEstricta(plana(valida) as never)).not.toBeNull();
    expect(aPropuestaEstricta(propuestaParaIASchema.parse(plana(query)) as never)).toBeNull();
  });
});

describe('aPropuestaEstricta · respuestas naturales que la forma estricta rechazaría', () => {
  const hoy = { kind: 'TODAY', ...SIN_DATOS };
  const convierte = (query: Record<string, unknown>) => aPropuestaEstricta(propuestaParaIASchema.parse(plana(query)) as never);

  it('el resumen del día con el periodo de hoy es el resumen del día', () => {
    expect(convierte({ type: 'DAY_SUMMARY', period: hoy })).toStrictEqual(estricta({ type: 'DAY_SUMMARY' }));
  });

  it.each([
    [null, 'TODAY'],
    ['TODAY', 'TODAY'],
    ['OVERDUE', 'OVERDUE'],
    ['UPCOMING', 'UPCOMING'],
  ])('en seguimientos el periodo de hoy es el grupo de hoy; si ya dijo un grupo, manda ese (%s)', (bucket, esperado) => {
    expect(convierte({ type: 'FOLLOWUPS', period: hoy, bucket })).toStrictEqual(estricta({ type: 'FOLLOWUPS', bucket: esperado }));
  });

  it.each(['DAY_SUMMARY', 'FOLLOWUPS'])('%s con otro periodo es «no lo hago», no una respuesta mala', (type) => {
    for (const period of [{ ...hoy, kind: 'YESTERDAY' }, { ...hoy, kind: 'THIS_WEEK' }, { ...hoy, kind: 'LAST_N_DAYS', days: 5000 }]) {
      expect(convierte({ type, period }), JSON.stringify(period)).toStrictEqual({ ...estricta(), unsupported: true });
    }
    // Lo mismo si venía con una tarea: no se hace nada a medias.
    const conTarea = aPropuestaEstricta(propuestaParaIASchema.parse(plana({ type, period: { ...hoy, kind: 'YESTERDAY' } }, [ACCION])) as never);
    expect(conTarea).toStrictEqual({ ...estricta(), unsupported: true });
  });

  it('contactos de un momento es «no lo hago», también «de hoy»: el tema no tiene periodo', () => {
    for (const kind of ['TODAY', 'YESTERDAY', 'THIS_WEEK']) {
      expect(convierte({ type: 'CONTACTS', period: { ...hoy, kind } }), kind).toStrictEqual({ ...estricta(), unsupported: true });
    }
  });

  it('el texto de la IA no se muestra: que venga larguísimo no tumba una respuesta buena', () => {
    const dicha = propuestaParaIASchema.parse({ ...plana({ type: 'CONTACTS' }, []), message: 'x'.repeat(900) });
    expect(aPropuestaEstricta(dicha as never)).toMatchObject({ query: { type: 'CONTACTS' } });
  });

  it.each(['DAY_SUMMARY', 'FOLLOWUPS'])('%s con un periodo mal formado sigue sin valer', (type) => {
    for (const period of [{ ...hoy, days: 3 }, { ...hoy, minValue: 1 }, { ...hoy, kind: 'RANGE' }]) {
      expect(convierte({ type, period }), JSON.stringify(period)).toBeNull();
    }
  });

  it('donde el periodo sí se admite, «hoy» se queda', () => {
    expect(convierte({ type: 'REPORT', period: hoy })).toStrictEqual(estricta({ type: 'REPORT', period: { kind: 'TODAY' } }));
  });

  it.each([3660, 3661, 5000, 1e9])('LAST_N_DAYS con %d días queda en el máximo que admite la forma, para que se avise el tope', (days) => {
    const period = { ...SIN_DATOS, kind: 'LAST_N_DAYS', days };
    expect(convierte({ type: 'REPORT', period })).toStrictEqual(estricta({ type: 'REPORT', period: { kind: 'LAST_N_DAYS', days: 3660 } }));
  });
});
