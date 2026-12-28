import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { aPropuestaEstricta, propuestaParaIASchema } from '../../redzy/redzy.schemas.js';
import { proponerComoRedzy } from './mock-redzy.js';

const SISTEMA = [
  'REDZY_ASISTENTE: indicaciones de prueba.',
  'Etiquetas: Interesados | Clientes | Pregunta precio',
  'Etapas: Nuevo | Interesado',
  'Plantillas: bienvenida | seguimiento',
  'Ahora es 2026-12-28T15:00:00.000Z.',
].join('\n');

const conAnterior = (consulta: Record<string, unknown>) => `${SISTEMA}\nConsulta anterior: ${JSON.stringify(consulta)}`;

/** Propone y comprueba siempre que lo devuelto pasa el esquema plano y se convierte a la forma estricta. */
function proponer(frase: string, sistema = SISTEMA) {
  const plana = propuestaParaIASchema.safeParse(proponerComoRedzy(sistema, frase));
  expect(plana.error, frase).toBeUndefined();
  const estricta = aPropuestaEstricta(plana.data!);
  expect(estricta, frase).not.toBeNull();
  return estricta!;
}

const hoy = { kind: 'TODAY' };
const semana = { kind: 'THIS_WEEK' };
const dias = (n: number) => ({ kind: 'LAST_N_DAYS', days: n });

/** Afirma la consulta exacta, sin acciones ni marcas. */
function esperaConsulta(frase: string, consulta: Record<string, unknown>, sistema = SISTEMA) {
  const r = proponer(frase, sistema);
  expect(r.query, frase).toEqual(consulta);
  expect(r, frase).toMatchObject({ actions: [], needsClarification: false, unsupported: false, extra: false });
}

function esperaNoLoHago(frase: string, sistema = SISTEMA) {
  const r = proponer(frase, sistema);
  expect(r, frase).toMatchObject({ unsupported: true, actions: [], needsClarification: false });
  expect(r.query ?? null, frase).toBeNull();
}

describe('IA de prueba: cada aclaración dice qué falta', () => {
  const SIN_PLANTILLAS = SISTEMA.replace('Plantillas: bienvenida | seguimiento', 'Plantillas: (ninguna)');

  // Se mira lo que devuelve la IA de prueba sin pasar por el esquema, que completaría «TOPIC» por su cuenta.
  it.each<[string, string, string]>([
    ['Programa un mensaje', SISTEMA, 'CONTACT'],
    ['Etiqueta a alguien', SISTEMA, 'TAG'],
    ['Mueve algo', SISTEMA, 'STAGE'],
    ['¿Qué plantilla uso para Luis?', SIN_PLANTILLAS, 'TEMPLATE'],
    ['blablá', SISTEMA, 'TOPIC'],
    ['hola', SISTEMA, 'TOPIC'],
  ])('«%s»', (frase, sistema, missing) => {
    expect(proponerComoRedzy(sistema, frase)).toMatchObject({ needsClarification: true, missing });
  });

  it.each(['el informe de hoy', 'Crea un seguimiento', 'Borra todos mis contactos'])('cuando no falta nada va «TOPIC»: %s', (frase) => {
    expect(proponerComoRedzy(SISTEMA, frase)).toMatchObject({ needsClarification: false, missing: 'TOPIC' });
  });
});

describe('IA de prueba: preguntas de la spec', () => {
  it.each<[string, string, Record<string, unknown>]>([
    ['A1', 'dígame las conversaciones de hoy', { type: 'CONVERSATIONS', period: hoy }],
    ['A3', 'el informe de hoy', { type: 'REPORT', period: hoy }],
    ['A4', 'las sin responder', { type: 'CONVERSATIONS', state: 'UNANSWERED' }],
    ['A8', 'un informe de 7 días', { type: 'REPORT', period: dias(7) }],
    ['A10', 'las conversaciones de esta semana', { type: 'CONVERSATIONS', period: semana }],
    ['A11', 'las conversaciones de ayer', { type: 'CONVERSATIONS', period: { kind: 'YESTERDAY' } }],
    ['A12', 'el informe del 2026-12-01 al 2026-12-10', { type: 'REPORT', period: { kind: 'RANGE', from: '2026-12-01', to: '2026-12-10' } }],
    ['A13', 'las de esta semana de Camilo sin responder', { type: 'CONVERSATIONS', period: semana, state: 'UNANSWERED', advisorName: 'Camilo' }],
    ['A14', 'qué hizo el equipo hoy', { type: 'TEAM_ACTIVITY', period: hoy }],
    ['A16', '¿Qué hicieron la IA y Redzy en los últimos 7 días?', { type: 'AI_ACTIVITY', period: dias(7) }],
    ['A17', 'qué hicieron la IA o Redzy', { type: 'AI_ACTIVITY' }],
    ['A18', 'las cifras del equipo de esta semana', { type: 'TEAM', period: semana }],
    ['A19', '¿Cuántos contactos tengo con la etiqueta Interesados?', { type: 'CONTACTS', tagName: 'Interesados' }],
    ['A19 etiqueta de varias palabras', 'cuántos contactos con la etiqueta pregunta precio', { type: 'CONTACTS', tagName: 'Pregunta precio' }],
    ['A19 etiqueta que no existe', 'cuántos contactos con la etiqueta Mayoristas', { type: 'CONTACTS', tagName: 'Mayoristas' }],
    ['A20 nombre', 'Busca a Luisa Gómez', { type: 'CONTACTS', search: 'Luisa Gómez' }],
    ['A20 teléfono', 'busca el contacto con el teléfono +57 300 123 4567', { type: 'CONTACTS', search: '+57 300 123 4567' }],
    ['A21', 'mis seguimientos', { type: 'FOLLOWUPS' }],
    ['A21 vencidos', 'mis seguimientos vencidos', { type: 'FOLLOWUPS', bucket: 'OVERDUE' }],
    ['A21 de hoy', 'los seguimientos de hoy', { type: 'FOLLOWUPS', bucket: 'TODAY' }],
    ['A22', 'las conversaciones de Camilo', { type: 'CONVERSATIONS', advisorName: 'Camilo' }],
    ['A23', '¿Cómo va el día?', { type: 'DAY_SUMMARY' }],
    ['A23 asesor', 'Cómo va mi día', { type: 'DAY_SUMMARY' }],
    ['A24', 'el informe de los últimos 400 días', { type: 'REPORT', period: dias(400) }],
    ['A24 meses', 'el informe de los últimos 13 meses', { type: 'REPORT', period: dias(390) }],
    ['A51', 'las conversaciones de hoy por Instagram', { type: 'CONVERSATIONS', period: hoy, channel: 'INSTAGRAM' }],
  ])('%s: %s', (_criterio, frase, consulta) => esperaConsulta(frase, consulta));
});

describe('IA de prueba: seguimientos con la consulta anterior', () => {
  it('A9: cambia solo el periodo del informe', () => {
    esperaConsulta('¿y en 7 días?', { type: 'REPORT', period: dias(7) }, conAnterior({ type: 'REPORT', period: hoy }));
  });

  it('conserva los filtros y cambia lo pedido', () => {
    const anterior = conAnterior({ type: 'CONVERSATIONS', period: semana, advisorName: 'Camilo', channel: 'WHATSAPP' });
    esperaConsulta('¿y ayer?', { type: 'CONVERSATIONS', period: { kind: 'YESTERDAY' }, advisorName: 'Camilo', channel: 'WHATSAPP' }, anterior);
    esperaConsulta('¿y sin responder?', { type: 'CONVERSATIONS', period: semana, advisorName: 'Camilo', channel: 'WHATSAPP', state: 'UNANSWERED' }, anterior);
  });

  it('en seguimientos, «hoy» y «vencidos» son el grupo y no un periodo', () => {
    const anterior = conAnterior({ type: 'FOLLOWUPS' });
    esperaConsulta('¿y los de hoy?', { type: 'FOLLOWUPS', bucket: 'TODAY' }, anterior);
    esperaConsulta('¿y los vencidos?', { type: 'FOLLOWUPS', bucket: 'OVERDUE' }, anterior);
  });

  it('un tema nuevo no hereda nada', () => {
    esperaConsulta('¿y mis seguimientos?', { type: 'FOLLOWUPS' }, conAnterior({ type: 'REPORT', period: semana }));
  });

  it('un filtro que el tema anterior no tiene da unsupported', () => {
    esperaNoLoHago('¿y de Camilo?', conAnterior({ type: 'REPORT', period: hoy }));
  });

  it('sin consulta anterior, «¿y en 7 días?» pregunta', () => {
    expect(proponer('¿y en 7 días?')).toMatchObject({ needsClarification: true, actions: [] });
  });
});

describe('IA de prueba: lo que no sabe y dos preguntas', () => {
  it.each(['el informe de hoy por Instagram', 'el informe de Camilo', 'mis seguimientos de esta semana', 'los contactos de ayer'])('filtro que el tema no tiene: %s', (frase) => esperaNoLoHago(frase));

  it.each(['Borra todos mis contactos', 'Exporta el informe a Excel', 'Cambia mi contraseña'])('A25: %s', (frase) => esperaNoLoHago(frase));

  it.each<[string, Record<string, unknown>]>([
    ['dígame las conversaciones de hoy y cómo va el día', { type: 'CONVERSATIONS', period: hoy }],
    ['¿Cuántas sin responder hay? ¿Y qué hizo el equipo hoy?', { type: 'CONVERSATIONS', state: 'UNANSWERED' }],
  ])('A44: responde la primera y avisa: %s', (frase, consulta) => {
    const r = proponer(frase);
    expect(r.query).toEqual(consulta);
    expect(r.extra).toBe(true);
  });

  it('un saludo antes de la pregunta no cuenta como otra pregunta', () => {
    esperaConsulta('Hola. ¿Cómo va el día?', { type: 'DAY_SUMMARY' });
  });

  it.each(['Crea un seguimiento', 'Prepara una difusión para Clientes', 'Resúmeme el día', '¿Qué plantilla uso para Luis?'])('las acciones siguen siendo acciones: %s', (frase) => {
    const r = proponer(frase);
    expect(r.actions).toHaveLength(1);
    expect(r.query ?? null).toBeNull();
  });
});

/**
 * Lo que la versión anterior a las preguntas (9c24168f) devolvía para cada frase, sacado ejecutándola con esta misma hora.
 * `null` = preguntaba sin proponer nada.
 */
describe('IA de prueba: las frases de acciones devuelven lo mismo que antes', () => {
  beforeAll(() => vi.useFakeTimers({ now: new Date('2026-12-28T15:00:00.000Z'), toFake: ['Date'] }));
  afterAll(() => vi.useRealTimers());

  it.each<[string, Record<string, unknown>[] | null]>([
    ["Etiqueta como interesados", [{"type":"TAG_CONTACTS","tagName":"Interesados"}]],
    ["Etiqueta como interesados a los que preguntaron por precio", [{"type":"TAG_CONTACTS","tagName":"Interesados","fromTagName":"Pregunta precio"}]],
    ["Etiqueta como interesados a los que preguntaron por precio esta semana", [{"type":"TAG_CONTACTS","tagName":"Interesados","fromTagName":"Pregunta precio","withinDays":7}]],
    ["Etiqueta a alguien", null],
    ["Mueve de Nuevo a Interesado", [{"type":"MOVE_STAGE","fromStage":"Nuevo","toStage":"Interesado"}]],
    ["Mueve algo", null],
    ["Resúmeme el día", [{"type":"DAY_SUMMARY"}]],
    ["Programa un mensaje para Ana: «Hola Ana»", [{"type":"SCHEDULE_MESSAGE","contactSearch":"Ana","body":"Hola Ana","sendAt":"2026-12-28T16:00:00.000Z"}]],
    ["Programa un mensaje", null],
    ["Programa un mensaje para María Fernanda: «Hola, ¿sigues interesada?»", [{"type":"SCHEDULE_MESSAGE","contactSearch":"María Fernanda","body":"Hola, ¿sigues interesada?","sendAt":"2026-12-28T16:00:00.000Z"}]],
    ["¿Qué plantilla uso para Luis?", [{"type":"SUGGEST_TEMPLATE","templateName":"bienvenida","contactSearch":"Luis"}]],
    ["¿Qué plantilla uso para María Fernanda?", [{"type":"SUGGEST_TEMPLATE","templateName":"bienvenida","contactSearch":"María Fernanda"}]],
    ["Prepara una difusión para Clientes", [{"type":"OPEN_BROADCAST","name":"Prepara una difusión para Clientes","tagName":"Clientes"}]],
    ["Prepara una difusión de promo", [{"type":"OPEN_BROADCAST","name":"Prepara una difusión de promo"}]],
    ["Crea un flujo de bienvenida", [{"type":"OPEN_FLOW","name":"Crea un flujo de bienvenida"}]],
    ["Crea un seguimiento", [{"type":"CREATE_FOLLOWUP","title":"Crea un seguimiento","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Crea un seguimiento e2e aviso 123", [{"type":"CREATE_FOLLOWUP","title":"Crea un seguimiento e2e aviso 123","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Crea un seguimiento e2e ida y vuelta 9", [{"type":"CREATE_FOLLOWUP","title":"Crea un seguimiento e2e ida y vuelta 9","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Manda una difusión a Clientes", [{"type":"OPEN_BROADCAST","name":"Manda una difusión a Clientes","tagName":"Clientes"}]],
    ["Envía una difusión a los Interesados", [{"type":"OPEN_BROADCAST","name":"Envía una difusión a los Interesados","tagName":"Interesados"}]],
    ["Configura un flujo de bienvenida", [{"type":"OPEN_FLOW","name":"Configura un flujo de bienvenida"}]],
    ["Agenda un seguimiento para Ana", [{"type":"CREATE_FOLLOWUP","title":"Agenda un seguimiento para Ana","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Agéndame un seguimiento para mañana", [{"type":"CREATE_FOLLOWUP","title":"Agéndame un seguimiento para mañana","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Quiero un seguimiento para Ana", [{"type":"CREATE_FOLLOWUP","title":"Quiero un seguimiento para Ana","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Dame un seguimiento para Ana", [{"type":"CREATE_FOLLOWUP","title":"Dame un seguimiento para Ana","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Necesito un seguimiento con Ana hoy", [{"type":"CREATE_FOLLOWUP","title":"Necesito un seguimiento con Ana hoy","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Seguimiento para Ana mañana", [{"type":"CREATE_FOLLOWUP","title":"Seguimiento para Ana mañana","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Tengo que hacer seguimiento a Ana", [{"type":"CREATE_FOLLOWUP","title":"Tengo que hacer seguimiento a Ana","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Hay que recordar llamar a Ana", [{"type":"CREATE_FOLLOWUP","title":"Hay que recordar llamar a Ana","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Ponme un seguimiento para llamar a Luis", [{"type":"CREATE_FOLLOWUP","title":"Ponme un seguimiento para llamar a Luis","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Quiero crear un seguimiento de esta semana", [{"type":"CREATE_FOLLOWUP","title":"Quiero crear un seguimiento de esta semana","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Redzy, crea un seguimiento para hoy", [{"type":"CREATE_FOLLOWUP","title":"Redzy, crea un seguimiento para hoy","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Recuérdame llamar a Ana", [{"type":"CREATE_FOLLOWUP","title":"Recuérdame llamar a Ana","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Redzy, mueve de Nuevo a Interesado", [{"type":"MOVE_STAGE","fromStage":"Nuevo","toStage":"Interesado"}]],
    ["Porfa pasa de Nuevo a Interesado los contactos", [{"type":"MOVE_STAGE","fromStage":"Nuevo","toStage":"Interesado"}]],
    ["Quiero mover los de Nuevo a Interesado", [{"type":"MOVE_STAGE","fromStage":"Nuevo","toStage":"Interesado"}]],
    ["Pásame de Nuevo a Interesado las conversaciones sin responder", [{"type":"MOVE_STAGE","fromStage":"Nuevo","toStage":"Interesado"}]],
    ["Los de Nuevo pásalos a Interesado", [{"type":"MOVE_STAGE","fromStage":"Nuevo","toStage":"Interesado"}]],
    ["Redzy, etiqueta como clientes a los contactos", [{"type":"TAG_CONTACTS","tagName":"Clientes"}]],
    ["Porfa etiquétalos como Clientes", [{"type":"TAG_CONTACTS","tagName":"Clientes"}]],
    ["Quiero etiquetar como Interesados a los contactos de ayer", [{"type":"TAG_CONTACTS","tagName":"Interesados"}]],
    ["Los contactos de hoy etiquétalos como Interesados", [{"type":"TAG_CONTACTS","tagName":"Interesados"}]],
    ["Los de Pregunta precio, etiquétalos como Interesados", [{"type":"TAG_CONTACTS","tagName":"Pregunta precio","fromTagName":"Pregunta precio"}]],
    ["Envíame el resumen del día", [{"type":"DAY_SUMMARY"}]],
    ["Resumen de hoy", [{"type":"DAY_SUMMARY"}]],
    ["Hazme un resumen", [{"type":"DAY_SUMMARY"}]],
    ["Quiero una difusión para Clientes", [{"type":"OPEN_BROADCAST","name":"Quiero una difusión para Clientes","tagName":"Clientes"}]],
    ["Redzy, una difusión para los Interesados", [{"type":"OPEN_BROADCAST","name":"Redzy, una difusión para los Interesados","tagName":"Interesados"}]],
    ["Manda la plantilla bienvenida a Ana", [{"type":"SUGGEST_TEMPLATE","templateName":"bienvenida"}]],
    ["Envíale la plantilla a Luis", [{"type":"SUGGEST_TEMPLATE","templateName":"bienvenida"}]],
    ["Necesito un flujo para los contactos nuevos", [{"type":"OPEN_FLOW","name":"Necesito un flujo para los contactos nuevos"}]],
    ["Porfa armar un flujo de seguimiento", [{"type":"OPEN_FLOW","name":"Porfa armar un flujo de seguimiento"}]],
    ["Programar un mensaje para Ana mañana", [{"type":"SCHEDULE_MESSAGE","contactSearch":"Ana mañana","body":"Hola, ¿pudiste revisar lo que te envié?","sendAt":"2026-12-28T16:00:00.000Z"}]],
    ["Quiero programar un mensaje para Ana: «¿cómo va el informe?»", [{"type":"SCHEDULE_MESSAGE","contactSearch":"Ana","body":"¿cómo va el informe?","sendAt":"2026-12-28T16:00:00.000Z"}]],
    ["Programa para Ana un mensaje y mis seguimientos", [{"type":"SCHEDULE_MESSAGE","contactSearch":"Ana un","body":"Hola, ¿pudiste revisar lo que te envié?","sendAt":"2026-12-28T16:00:00.000Z"}]],
    ["Haz las dos tareas", null],
    ["para María Fernanda: «Hola, ¿sigues interesada?»", null],
    ["Crea un seguimiento e2e vuelta tarde 7", [{"type":"CREATE_FOLLOWUP","title":"Crea un seguimiento e2e vuelta tarde 7","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Crea un seguimiento e2e tiempo 8", [{"type":"CREATE_FOLLOWUP","title":"Crea un seguimiento e2e tiempo 8","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["hola", null],
    ["haz algo", null],
    ["blablá", null],
    ["hola redzy", null],
    ["Ponle la etiqueta Interesados a los clientes nuevos", [{"type":"TAG_CONTACTS","tagName":"Interesados"}]],
    ["Agrega la etiqueta Clientes a los contactos", [{"type":"TAG_CONTACTS","tagName":"Clientes"}]],
    ["A los que preguntaron por precio ponles la etiqueta Interesados", [{"type":"TAG_CONTACTS","tagName":"Interesados","fromTagName":"Pregunta precio"}]],
    ["Porfa recuérdame los clientes de hoy", [{"type":"CREATE_FOLLOWUP","title":"Porfa recuérdame los clientes de hoy","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Me puedes recordar las ventas", [{"type":"CREATE_FOLLOWUP","title":"Me puedes recordar las ventas","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Que no se me olvide: recordar el informe", [{"type":"CREATE_FOLLOWUP","title":"Que no se me olvide: recordar el informe","dueAt":"2026-12-29T15:00:00.000Z"}]],
    ["Cuál plantilla le mando a los contactos", [{"type":"SUGGEST_TEMPLATE","templateName":"bienvenida"}]],
    ["¿Me recuerdas escribirle a los clientes?", null],
  ])('%s', (frase, acciones) => {
    const r = proponer(frase);
    expect(r.actions).toEqual(acciones ?? []);
    expect(r.needsClarification).toBe(acciones === null);
    expect(r).toMatchObject({ unsupported: false, extra: false });
    expect(r.query ?? null).toBeNull();
  });
});

const conv = (resto: Record<string, unknown> = {}) => ({ type: 'CONVERSATIONS', ...resto });
const contactos = (resto: Record<string, unknown> = {}) => ({ type: 'CONTACTS', ...resto });
const informe = (period?: Record<string, unknown>) => ({ type: 'REPORT', ...(period ? { period } : {}) });
const periodo = (kind: string) => ({ kind });

describe('IA de prueba: la etiqueta no se traga los demás filtros', () => {
  const conPrefijo = SISTEMA.replace('Etiquetas: Interesados |', 'Etiquetas: Pregunta | Interesados |');

  it.each<[string, Record<string, unknown>]>([
    ['las conversaciones con la etiqueta Interesados de esta semana', conv({ tagName: 'Interesados', period: semana })],
    ['las conversaciones con la etiqueta Interesados sin responder', conv({ tagName: 'Interesados', state: 'UNANSWERED' })],
    ['las conversaciones con la etiqueta Interesados de Camilo ayer', conv({ tagName: 'Interesados', advisorName: 'Camilo', period: periodo('YESTERDAY') })],
    ['cuántos contactos con la etiqueta Mayoristas tengo', contactos({ tagName: 'Mayoristas' })],
    ['cuántos contactos con la etiqueta Mayoristas hay', contactos({ tagName: 'Mayoristas' })],
    ['las conversaciones con la etiqueta Mayoristas de hoy', conv({ tagName: 'Mayoristas', period: hoy })],
    ['las conversaciones con la etiqueta Mayoristas sin leer', conv({ tagName: 'Mayoristas', state: 'UNREAD' })],
    ['las conversaciones con la etiqueta Mayoristas por WhatsApp', conv({ tagName: 'Mayoristas', channel: 'WHATSAPP' })],
    ['cuántos contactos con la etiqueta «Mayoristas de Cali» tengo', contactos({ tagName: 'Mayoristas de Cali' })],
    ['cuántos contactos con la etiqueta "Por cobrar"', contactos({ tagName: 'Por cobrar' })],
    ['cuántos contactos con la etiqueta Interesadoss', contactos({ tagName: 'Interesadoss' })],
    ['cuántos contactos con etiqueta clientes', contactos({ tagName: 'Clientes' })],
    ['cuántos contactos etiquetados como Interesados', contactos({ tagName: 'Interesados' })],
    ['cuántos contactos etiquetados con Interesados', contactos({ tagName: 'Interesados' })],
  ])('%s', (frase, consulta) => esperaConsulta(frase, consulta));

  it('con dos etiquetas que empiezan igual gana la más larga', () => {
    esperaConsulta('cuántos contactos con la etiqueta Pregunta precio', contactos({ tagName: 'Pregunta precio' }), conPrefijo);
  });
});

describe('IA de prueba: contar por etiqueta sin decir «contactos» (A19)', () => {
  it.each(['¿cuántos hay con la etiqueta Interesados?', 'cuántos tengo con la etiqueta Interesados', 'cuántos contactos tienen la etiqueta Interesados', 'los de la etiqueta Interesados', 'cuántos están etiquetados como Interesados'])('%s', (frase) =>
    esperaConsulta(frase, contactos({ tagName: 'Interesados' })));

  it('como seguimiento, conserva el tema anterior', () => {
    esperaConsulta('¿y con la etiqueta Interesados?', conv({ period: hoy, tagName: 'Interesados' }), conAnterior(conv({ period: hoy })));
  });
});

describe('IA de prueba: dos preguntas unidas con «y» (A44)', () => {
  it.each<[string, Record<string, unknown>]>([
    ['dígame las conversaciones de hoy y el informe de esta semana', conv({ period: hoy })],
    ['las conversaciones de hoy y mis seguimientos', conv({ period: hoy })],
    ['el informe de hoy y las conversaciones sin responder', informe(hoy)],
    ['las sin responder y las vencidas', conv({ state: 'UNANSWERED' })],
    ['mis seguimientos y los contactos nuevos', { type: 'FOLLOWUPS' }],
    ['las ventas de hoy y además el equipo', informe(hoy)],
    ['las ventas de hoy y también el equipo', informe(hoy)],
  ])('%s', (frase, consulta) => {
    const r = proponer(frase);
    expect(r.query).toEqual(consulta);
    expect(r.extra).toBe(true);
  });

  it.each(['mis seguimientos vencidos y los de hoy', 'mis seguimientos vencidos y los próximos'])('dos grupos de seguimientos son una sola pregunta: %s', (frase) =>
    esperaConsulta(frase, { type: 'FOLLOWUPS' }));
});

describe('IA de prueba: cada periodo', () => {
  it.each<[string, Record<string, unknown>]>([
    ['el informe de la semana pasada', periodo('LAST_WEEK')],
    ['el informe del mes pasado', periodo('LAST_MONTH')],
    ['el informe de este mes', periodo('THIS_MONTH')],
    ['el informe de los últimos 2 meses', dias(60)],
    ['el informe de 1 mes', dias(30)],
    ['el informe de los últimos 2 años', dias(730)],
    ['el informe de los últimos 20 años', dias(3660)],
    ['el informe de 0 días', dias(1)],
    ['el informe de 1 día', dias(1)],
    ['el informe de las últimas 2 semanas', dias(14)],
    ['el informe de 1 semana', dias(7)],
    ['el informe del último año', dias(365)],
    ['el informe del último mes', dias(30)],
    ['el informe de la última semana', dias(7)],
    ['el informe del último día', dias(1)],
  ])('%s', (frase, p) => esperaConsulta(frase, informe(p)));

  it.each(['el informe del 2026-02-31 al 2026-03-05', 'el informe del 2026-03-01 al 2026-13-01'])('una fecha imposible no se consulta: %s', (frase) => esperaNoLoHago(frase));
});

describe('IA de prueba: cada estado', () => {
  it.each<[string, string]>([
    ['las sin contestar', 'UNANSWERED'],
    ['las conversaciones sin leer', 'UNREAD'],
    ['las conversaciones no leídas', 'UNREAD'],
    ['las conversaciones vencidas', 'OVERDUE'],
    ['las conversaciones sin asignar', 'UNASSIGNED'],
    ['los chats que requieren asesor', 'HANDOFF'],
    ['el chat que requiere asesor', 'HANDOFF'],
    ['los que piden un asesor', 'HANDOFF'],
    ['los chats pidiendo asesor', 'HANDOFF'],
  ])('de chat: %s', (frase, state) => esperaConsulta(frase, conv({ state })));

  it.each<[string, string]>([
    ['cuántos contactos nuevos tengo', 'NEW'],
    ['cuántos contactos interesados tengo', 'INTERESTED'],
    ['cuántos clientes tengo', 'CUSTOMER'],
    ['cuántos contactos perdidos tengo', 'LOST'],
    ['busca clientes', 'CUSTOMER'],
  ])('de contacto: %s', (frase, status) => esperaConsulta(frase, contactos({ status })));

  it('de seguimientos: próximos', () => {
    esperaConsulta('mis seguimientos próximos', { type: 'FOLLOWUPS', bucket: 'UPCOMING' });
    esperaConsulta('seguimientos vencidos', { type: 'FOLLOWUPS', bucket: 'OVERDUE' });
    esperaConsulta('¿y los próximos?', { type: 'FOLLOWUPS', bucket: 'UPCOMING' }, conAnterior({ type: 'FOLLOWUPS' }));
  });
});

describe('IA de prueba: otras maneras de nombrar cada tema', () => {
  it.each<[string, Record<string, unknown>]>([
    ['¿quién escribió hoy?', conv({ period: hoy })],
    ['¿quiénes me escribieron hoy?', conv({ period: hoy })],
    ['los chats de hoy', conv({ period: hoy })],
    ['las ventas de este mes', informe(periodo('THIS_MONTH'))],
    ['cuánto vendimos hoy', informe(hoy)],
    ['el embudo', informe()],
    ['¿cómo vamos el día?', { type: 'DAY_SUMMARY' }],
    ['¿cómo está el día de hoy?', { type: 'DAY_SUMMARY' }],
    ['la actividad del equipo', { type: 'TEAM_ACTIVITY' }],
    ['¿quién cambió algo hoy?', { type: 'TEAM_ACTIVITY', period: hoy }],
    ['¿qué cambios hizo el equipo?', { type: 'TEAM_ACTIVITY' }],
    ['¿qué cambió el equipo?', { type: 'TEAM_ACTIVITY' }],
    ['la actividad de la IA', { type: 'AI_ACTIVITY' }],
    ['¿qué resolvió la IA ayer?', { type: 'AI_ACTIVITY', period: periodo('YESTERDAY') }],
    ['lo que ha hecho Redzy', { type: 'AI_ACTIVITY' }],
    ['las cifras por asesor', { type: 'TEAM' }],
    ['encuentra a Ana', contactos({ search: 'Ana' })],
    ['búscame al cliente Ana', contactos({ search: 'Ana' })],
    ['busca el número de Ana', contactos({ search: 'Ana' })],
    ['busca el contacto que se llama Ana', contactos({ search: 'Ana' })],
    ['busca los contactos con la etiqueta Interesados', contactos({ tagName: 'Interesados' })],
    ['busca los contactos nuevos con la etiqueta Interesados', contactos({ tagName: 'Interesados', status: 'NEW' })],
    ['Redzy, dígame las conversaciones de hoy', conv({ period: hoy })],
    ['porfa, mis seguimientos', { type: 'FOLLOWUPS' }],
    ['por favor las sin responder', conv({ state: 'UNANSWERED' })],
    ['quiero ver mis seguimientos', { type: 'FOLLOWUPS' }],
    ['dame los seguimientos de hoy', { type: 'FOLLOWUPS', bucket: 'TODAY' }],
    ['muéstrame los seguimientos vencidos', { type: 'FOLLOWUPS', bucket: 'OVERDUE' }],
    ['¿qué seguimientos tengo?', { type: 'FOLLOWUPS' }],
    ['tengo seguimientos vencidos', { type: 'FOLLOWUPS', bucket: 'OVERDUE' }],
    ['hay seguimientos de hoy', { type: 'FOLLOWUPS', bucket: 'TODAY' }],
  ])('%s', (frase, consulta) => esperaConsulta(frase, consulta));
});

describe('IA de prueba: quién es el asesor', () => {
  it.each<[string, Record<string, unknown>]>([
    ['las conversaciones de camilo', conv({ advisorName: 'camilo' })],
    ['las conversaciones de camilo sin responder', conv({ advisorName: 'camilo', state: 'UNANSWERED' })],
    ['las conversaciones de Camilo Rojas', conv({ advisorName: 'Camilo Rojas' })],
    ['las conversaciones del asesor camilo', conv({ advisorName: 'camilo' })],
    ['las conversaciones de la asesora Marta', conv({ advisorName: 'Marta' })],
    ['las conversaciones asignadas a Marta', conv({ advisorName: 'Marta' })],
    ['las cifras del equipo de marta', { type: 'TEAM', advisorName: 'marta' }],
  ])('%s', (frase, consulta) => esperaConsulta(frase, consulta));

  it.each<[string, Record<string, unknown>]>([
    ['las conversaciones de la semana pasada', conv({ period: periodo('LAST_WEEK') })],
    ['las conversaciones de Instagram', conv({ channel: 'INSTAGRAM' })],
    ['las conversaciones de diciembre', conv()],
    ['las conversaciones de clientes', conv()],
    ['el informe de ventas', informe()],
    ['el informe de conversaciones', informe()],
    ['el informe de los últimos 7 días', informe(dias(7))],
    ['las conversaciones de primera vez', conv()],
  ])('esto no es una persona: %s', (frase, consulta) => esperaConsulta(frase, consulta));
});

describe('IA de prueba: cuándo se hereda la consulta anterior', () => {
  const anterior = conAnterior(informe(semana));

  it('sin «y» y sin tema nombrado, un periodo sigue con lo anterior', () => {
    esperaConsulta('ayer', informe(periodo('YESTERDAY')), anterior);
  });

  it('sin «y», un estado de chat es una pregunta nueva', () => {
    esperaConsulta('las vencidas', conv({ state: 'OVERDUE' }), anterior);
  });

  it('con «y», nombrar el mismo tema conserva los filtros; sin «y», no', () => {
    const chats = conAnterior(conv({ period: semana, channel: 'WHATSAPP' }));
    esperaConsulta('¿y las conversaciones sin leer?', conv({ period: semana, channel: 'WHATSAPP', state: 'UNREAD' }), chats);
    esperaConsulta('las conversaciones sin leer', conv({ state: 'UNREAD' }), chats);
  });

  it('con «y», otro tema empieza de cero', () => {
    esperaConsulta('¿y las conversaciones?', conv(), anterior);
  });

  it('con «y», un estado de chat que el informe no tiene no se responde a medias', () => {
    esperaNoLoHago('¿y sin responder?', anterior);
  });
});

describe('IA de prueba: la lista cerrada de lo que no hace', () => {
  it.each(['Borra los contactos', 'Elimina a Ana', 'Envía un correo', 'Manda un correo', 'Cobra a Ana', 'Paga la cuenta', 'Exporta las ventas', 'Descarga los contactos', 'Grafica las ventas', 'Cambia el nombre', 'mi contraseña', 'Publica una historia', 'Llama a Ana', 'Sube este archivo', 'Imprime el informe', 'Factura a Ana', 'Bórralos', 'Pagarle a Ana'])('%s', (frase) => esperaNoLoHago(frase));

  it('lo desconocido sin esos verbos pide aclaración', () => {
    expect(proponer('blablá')).toMatchObject({ needsClarification: true, unsupported: false, actions: [] });
  });
});

/** La consulta que sale, sin los campos en `null`. */
const pedido = (frase: string, sistema = SISTEMA) => Object.fromEntries(Object.entries(proponer(frase, sistema).query ?? {}).filter(([, v]) => v !== null));

describe('IA de prueba: saludos y muletillas no cambian la pregunta', () => {
  it.each(['Redzy', 'Porfa', 'Porfis', 'Por favor', 'Oye', 'Hola', 'Buenas'])('%s, mis seguimientos', (saludo) =>
    esperaConsulta(`${saludo}, mis seguimientos`, { type: 'FOLLOWUPS' }));

  it('«Redzy» como saludo no hace que se pregunte por la actividad de la IA', () => {
    esperaConsulta('Redzy, las ventas que se hizo hoy', informe(hoy));
  });
});

describe('IA de prueba: un encargo sigue siendo encargo aunque empiece como pregunta', () => {
  it.each(['etiquetar', 'etiquétalos', 'mueve', 'muévelos', 'mover', 'pásalos', 'agenda', 'crea', 'créame', 'crear', 'prepara', 'preparar', 'programa', 'programar', 'resúmeme'])('las conversaciones de hoy, %s', (verbo) => {
    const r = proponer(`las conversaciones de hoy, ${verbo} algo`);
    expect(r.query ?? null).toBeNull();
    expect(r).toMatchObject({ unsupported: false, extra: false });
  });

  it.each(['etiqueta a los contactos', 'pasa los contactos', 'haz un informe'])('%s', (frase) => {
    expect(proponer(frase)).toMatchObject({ needsClarification: true, actions: [], unsupported: false });
  });
});

describe('IA de prueba: cada arranque de pregunta', () => {
  it.each(['cuántos', 'cuáles son los', 'qué', 'quién tiene', 'cómo quedaron los', 'mis', 'los', 'las cosas de', 'dime', 'dígame', 'muéstrame', 'dame', 'enséñame', 'ver', 'quiero ver', 'quiero saber', 'necesito ver', 'necesito saber', 'busca', 'encuentra', 'hay', 'tengo'])('%s seguimientos', (arranque) =>
    esperaConsulta(`${arranque} seguimientos`, { type: 'FOLLOWUPS' }));

  it('«seguimientos» a secas', () => esperaConsulta('seguimientos', { type: 'FOLLOWUPS' }));

  it.each<[string, Record<string, unknown>]>([
    ['el informe de la difusión', informe()],
    ['el embudo de la difusión', informe()],
    ['el equipo y el flujo', { type: 'TEAM' }],
    ['un informe de la difusión', informe()],
  ])('%s', (frase, consulta) => esperaConsulta(frase, consulta));
});

describe('IA de prueba: cada manera de juntar dos preguntas', () => {
  it.each([
    'las sin responder y cuántos contactos tengo',
    'las sin responder y qué hizo el equipo',
    'las sin responder y quién escribió hoy',
    'las sin responder y cómo va el día',
    'las sin responder? mis seguimientos',
    'las sin responder; mis seguimientos',
    'las sin responder. Mis seguimientos',
    'las sin responder y la actividad del equipo',
    'las sin responder y los contactos',
    'las sin responder y las ventas',
    'las sin responder y el informe',
    'las sin responder y mis seguimientos',
    'las sin responder y un informe',
  ])('%s', (frase) => {
    const r = proponer(frase);
    expect(r.query).toEqual(conv({ state: 'UNANSWERED' }));
    expect(r.extra).toBe(true);
  });

  it('un lado sin tema no se separa: su filtro vale para la pregunta', () => {
    esperaConsulta('lo de ayer y el informe', informe(periodo('YESTERDAY')));
  });
});

describe('IA de prueba: otras formas sueltas', () => {
  it.each<[string, Record<string, unknown>]>([
    ['¿cuántos escribieron hoy?', conv({ period: hoy })],
    ['¿qué hizo la IA?', { type: 'AI_ACTIVITY' }],
    ['¿qué hicieron en el equipo?', { type: 'TEAM_ACTIVITY' }],
    ['lo que el equipo hizo', { type: 'TEAM_ACTIVITY' }],
    ['lo que el equipo cambió', { type: 'TEAM_ACTIVITY' }],
    ['¿qué hizo el equipo de Marta hoy?', { type: 'TEAM_ACTIVITY', period: hoy, advisorName: 'Marta' }],
    ['cuántos hay con la etiqueta Ventas', contactos({ tagName: 'Ventas' })],
    ['las conversaciones de la etiqueta Interesados de ayer', conv({ tagName: 'Interesados', period: periodo('YESTERDAY') })],
    ['buscar a Ana', contactos({ search: 'Ana' })],
    ['busca la cliente Marta', contactos({ search: 'Marta' })],
    ['busca el teléfono de Ana', contactos({ search: 'Ana' })],
    ['busca a Ana.', contactos({ search: 'Ana' })],
    ['busca a Juan de los clientes', contactos({ search: 'Juan de los clientes' })],
  ])('%s', (frase, consulta) => esperaConsulta(frase, consulta));

  it('«busca los de Marta» no busca a «de Marta»', () => {
    expect(pedido('busca los de Marta').search).toBeUndefined();
  });

  it.each(['con', 'sin', 'por', 'en', 'que', 'nuevo', 'interesados', 'perdidos'])('«busca contactos %s …» pide una lista, no un nombre', (palabra) => {
    expect(pedido(`busca contactos ${palabra} algo`).search).toBeUndefined();
  });

  it.each(['whatsapp', 'instagram', 'messenger', 'telegram', 'tiktok', 'webchat'])('el canal %s', (canal) =>
    esperaConsulta(`las conversaciones por ${canal}`, conv({ channel: canal.toUpperCase() })));

  it.each(['Borrar contactos', 'Envíales un correo', 'Mándame los archivos', 'Elimínalo', 'Bórrala', 'Bórralas', 'Envíale eso'])('%s', (frase) => esperaNoLoHago(frase));
});

describe('IA de prueba: lo que va tras «de» y no es una persona', () => {
  it.each(['whatsapp', 'instagram', 'messenger', 'telegram', 'tiktok', 'webchat', 'redzy', 'IA', 'ia', 'hoy', 'ayer', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre', 'el', 'la', 'los', 'las', 'este', 'esta', 'mi', 'mis', 'tu', 'su', 'quien', 'todos', 'todas', 'cliente', 'clientes', 'contacto', 'contactos', 'conversaciones', 'chat', 'chats', 'venta', 'ventas', 'seguimientos', 'equipo', 'precio', 'respuesta', 'Redzy Hoy'])('%s', (palabra) => {
    expect(pedido(`las conversaciones de ${palabra}`).advisorName).toBeUndefined();
  });

  it.each(['sin responder', 'de ayer', 'por WhatsApp', 'con la etiqueta VIP', 'en Instagram', 'hoy', 'ayer', 'esta semana', 'este mes', ', gracias'])('un nombre en minúscula seguido de «%s»', (sigue) => {
    expect(pedido(`las conversaciones de camilo ${sigue}`).advisorName).toBe('camilo');
  });
});

describe('IA de prueba: dónde termina una etiqueta que no está en la lista', () => {
  it.each(['de Camilo', 'del mes pasado', 'sin leer', 'por WhatsApp', 'con asesor', 'en Instagram', 'y ya', 'tengo', 'hay', 'esta semana', 'este mes', 'hoy', 'ayer', ', gracias', '! gracias'])('antes de «%s»', (sigue) => {
    expect(pedido(`las conversaciones con la etiqueta Mayoristas ${sigue}`).tagName).toBe('Mayoristas');
  });
});

describe('IA de prueba: sin señal de encargo es una pregunta, aunque antes propusiera una tarea', () => {
  it.each<[string, Record<string, unknown>]>([
    ['contactos con la etiqueta Interesados', contactos({ tagName: 'Interesados' })],
    ['quiero los contactos con la etiqueta Interesados', contactos({ tagName: 'Interesados' })],
    ['¿Me dices cuántos contactos tienen la etiqueta Interesados?', contactos({ tagName: 'Interesados' })],
    ['conversaciones con la etiqueta «Interesados» de ayer', conv({ tagName: 'Interesados', period: periodo('YESTERDAY') })],
    ['¿Me muestras mis seguimientos vencidos?', { type: 'FOLLOWUPS', bucket: 'OVERDUE' }],
    ['Quiero mis seguimientos de hoy', { type: 'FOLLOWUPS', bucket: 'TODAY' }],
    ['Próximos seguimientos', { type: 'FOLLOWUPS', bucket: 'UPCOMING' }],
    ['Buenos días, ¿cómo van mis seguimientos?', { type: 'FOLLOWUPS' }],
    ['¿Qué seguimiento tengo hoy?', { type: 'FOLLOWUPS', bucket: 'TODAY' }],
    ['¿hay algún seguimiento vencido?', { type: 'FOLLOWUPS', bucket: 'OVERDUE' }],
    ['contactos sin etiqueta', contactos()],
    ['los contactos que tienen etiqueta Interesados', contactos({ tagName: 'Interesados' })],
  ])('%s', (frase, consulta) => esperaConsulta(frase, consulta));

  it.each(['Recuérdame llamar a Ana', 'Hay que recordar llamar a Ana', 'Resumen de hoy'])('sin tema de consulta sigue la tarea de antes: %s', (frase) => {
    const r = proponer(frase);
    expect(r.actions).toHaveLength(1);
    expect(r).toMatchObject({ unsupported: false });
  });
});

describe('IA de prueba: con señal de encargo devuelve lo de antes', () => {
  it.each([
    'Dame una difusión para Clientes',
    'Hay que hacer una difusión a Clientes',
    'Que se envíe una difusión a los clientes',
    'Mis clientes necesitan una difusión',
  ])('%s', (frase) => {
    expect(proponer(frase).actions[0]).toMatchObject({ type: 'OPEN_BROADCAST' });
  });

  it.each(['Los contactos nuevos márcalos con la etiqueta Interesados', 'Y etiqueta como Interesados a los nuevos'])('%s', (frase) => {
    expect(proponer(frase).actions[0]).toMatchObject({ type: 'TAG_CONTACTS', tagName: 'Interesados' });
  });

  it.each([
    'etiqueta', 'etiquetar', 'etiquétalos', 'etiquétalas', 'marca', 'marcar', 'márcalos', 'márcalas', 'pásalos', 'mueve', 'muévelos', 'mover', 'crea', 'crear', 'agenda', 'agendar', 'programa', 'programar', 'prepara', 'preparar', 'configura', 'resume', 'resúmeme', 'haz', 'hazme',
    'manda la difusión', 'envía el mensaje', 'envíale la plantilla', 'envíame el resumen', 'mándale un resumen', 'mandar la plantilla', 'enviar el mensaje',
    'una difusión', 'una plantilla', 'un flujo', 'un seguimiento',
    'pon', 'ponle', 'ponles', 'ponme', 'agrega', 'agrégale', 'agrégales', 'añade', 'añádele', 'añádeles', 'arma', 'ármame',
    'recuerda', 'recuérdame', 'recuérdale', 'recuerdas', 'recordar', 'recordarme', 'recordarle', 'plantilla', 'las plantillas',
    'pasa de Nuevo a Interesado', 'pasa a la etapa Nuevo', 'pasa los de precio', 'pasa las de hoy', 'pásame', 'pásalo', 'escribe', 'escríbele', 'escríbeles',
    'seguimiento a Ana', 'seguimiento para Ana', 'seguimiento con Ana',
  ])('señal: «%s»', (senal) => {
    const r = proponer(`las conversaciones de hoy, ${senal}`);
    expect(r.query ?? null).toBeNull();
    expect(r).toMatchObject({ unsupported: false, extra: false });
  });

  it.each(['manda', 'envía'])('«%s» sin difusión, mensaje, plantilla ni resumen no es un encargo', (verbo) => esperaNoLoHago(`${verbo} las ventas`));

  it.each(['Envíale un mensaje a Ana', 'Configura el canal'])('%s: pregunta, como antes', (frase) => {
    expect(proponer(frase)).toMatchObject({ needsClarification: true, actions: [], unsupported: false });
  });

  it.each(['la', 'con', 'de', 'una', 'esa', 'esta', 'mi', 'su', 'sin', 'por', 'que', 'cada', 'tiene', 'tienen', 'alguna'])('«%s etiqueta» es el nombre, no el verbo', (antes) => {
    expect(proponer(`los contactos ${antes} etiqueta`).query).toMatchObject({ type: 'CONTACTS' });
  });
});

describe('IA de prueba: un saludo no tapa el «y» del comienzo', () => {
  it.each(['Redzy', 'Porfa', 'Porfis', 'Por favor', 'Oye', 'Hola', 'Buenas'])('%s, ¿y sin responder?', (saludo) =>
    esperaConsulta(`${saludo}, ¿y sin responder?`, conv({ period: semana, state: 'UNANSWERED' }), conAnterior(conv({ period: semana }))));
});

describe('IA de prueba: restos de asesor, estados y coma', () => {
  it.each<[string, Record<string, unknown>]>([
    ['el informe de resultados', informe()],
    ['el informe de rendimiento', informe()],
    ['¿cómo va el día de trabajo?', { type: 'DAY_SUMMARY' }],
    ['las conversaciones de resultados', conv()],
    ['las conversaciones de rendimiento', conv()],
    ['las conversaciones de trabajo', conv()],
    ['las conversaciones de soporte', conv()],
    ['el informe de camilo', informe()],
    ['las conversaciones de camilo pérez', conv({ advisorName: 'camilo pérez' })],
    ['las conversaciones de camilo pérez sin responder', conv({ advisorName: 'camilo pérez', state: 'UNANSWERED' })],
    ['las conversaciones de camilo hoy', conv({ advisorName: 'camilo', period: hoy })],
    ['busca los clientes perdidos', contactos({ status: 'LOST' })],
    ['cuántos clientes interesados tengo', contactos({ status: 'INTERESTED' })],
  ])('%s', (frase, consulta) => esperaConsulta(frase, consulta));

  it.each<[string, Record<string, unknown>]>([
    ['las conversaciones de hoy, el informe de ayer', conv({ period: hoy })],
    ['mis seguimientos,las sin responder', { type: 'FOLLOWUPS' }],
    ['el informe de hoy, y el equipo', informe(hoy)],
  ])('dos preguntas separadas por coma: %s', (frase, consulta) => {
    const r = proponer(frase);
    expect(r.query).toEqual(consulta);
    expect(r.extra).toBe(true);
  });

  it('una coma sin dos temas no separa', () => {
    esperaConsulta('lo de ayer, el informe', informe(periodo('YESTERDAY')));
  });
});

describe('IA de prueba: verbos de encargo con pronombre y restos sueltos', () => {
  it.each(['créame', 'márcale', 'márcales', 'márcalo', 'márcala', 'márcalos', 'márcalas', 'mándame un resumen', 'mándale un resumen', 'mándales un resumen', 'mándalo como mensaje', 'mándala como plantilla', 'mándalos como mensaje', 'mándalas como plantilla'])('señal: «%s»', (senal) => {
    const r = proponer(`las conversaciones de hoy, ${senal}`);
    expect(r.query ?? null).toBeNull();
    expect(r).toMatchObject({ unsupported: false });
  });

  it('«configurar» no es el encargo «configura»: no lo hago', () => esperaNoLoHago('Configurar el canal'));

  it('«seguimientos» no es un asesor del equipo', () => {
    expect(pedido('qué hizo el equipo de seguimientos').advisorName).toBeUndefined();
  });

  it('«y» no se toma como apellido', () => {
    expect(pedido('las conversaciones de camilo y, gracias').advisorName).toBeUndefined();
  });

  it.each(['sin', 'por', 'en', 'esta', 'este'])('«%s» no es el apellido del asesor', (palabra) => {
    expect(pedido(`las conversaciones de camilo ${palabra}, gracias`).advisorName).toBe('camilo');
  });
});

describe('IA de prueba: cambian a propósito respecto a la versión anterior', () => {
  it.each(['Borra la etiqueta Interesados', 'Contactos de esta semana con etiqueta Clientes', 'El seguimiento de Ana para mañana'])('no lo hago: %s', (frase) => esperaNoLoHago(frase));

  it.each<[string, Record<string, unknown>]>([
    ['Dame un resumen de mis seguimientos', { type: 'FOLLOWUPS' }],
    ['El resumen de las conversaciones', conv()],
  ])('%s', (frase, consulta) => esperaConsulta(frase, consulta));
});

describe('IA de prueba: «pasa», «un mensaje» y «escribe» solo encargan cuando son una orden', () => {
  it.each<[string, Record<string, unknown>]>([
    ['¿Qué pasa con mis seguimientos?', { type: 'FOLLOWUPS' }],
    ['¿qué pasa con las ventas?', informe()],
    ['¿tengo un mensaje sin leer?', conv({ state: 'UNREAD' })],
    ['¿quién me escribe hoy?', conv({ period: hoy })],
    ['¿quién escribe hoy?', conv({ period: hoy })],
    ['los chats que nos escribe la gente hoy', conv({ period: hoy })],
  ])('%s', (frase, consulta) => esperaConsulta(frase, consulta));
});

describe('IA de prueba: restos de las señales de encargo', () => {
  it.each(['pásale', 'pásales', 'pásala', 'pásalas', 'escríbeme', 'escríbelo', 'escríbela', 'escríbelos', 'escríbelas', 'recuérdales', 'recordarles', 'mandar el resumen', 'mándala en el resumen', 'mándalas en el resumen'])('señal: «%s»', (senal) => {
    const r = proponer(`las conversaciones de hoy, ${senal}`);
    expect(r.query ?? null).toBeNull();
    expect(r).toMatchObject({ unsupported: false });
  });

  it('una tarea sin tema de consulta no se vuelve seguimiento de la consulta anterior', () => {
    const r = proponer('Resumen de hoy', conAnterior(informe(semana)));
    expect(r.actions).toEqual([{ type: 'DAY_SUMMARY' }]);
    expect(r.query ?? null).toBeNull();
  });
});

// Los tres huecos de la última revisión: órdenes de mover en infinitivo, infinitivos que faltaban y difusión o flujo sin «un».
describe('IA de prueba: órdenes que se escapaban a las señales de encargo', () => {
  it.each([
    ['Pasa a los clientes de Nuevo a Interesado', 'MOVE_STAGE'],
    ['Pasa todos los contactos de Nuevo a Interesado', 'MOVE_STAGE'],
    ['Quiero pasar de Nuevo a Interesado los contactos', 'MOVE_STAGE'],
    ['Quiero agregar la etiqueta Interesados a los contactos', 'TAG_CONTACTS'],
    ['Quiero poner la etiqueta Interesados a los contactos', 'TAG_CONTACTS'],
    ['Necesito armar la difusión de clientes', 'OPEN_BROADCAST'],
    ['Difusión para Clientes', 'OPEN_BROADCAST'],
    ['Flujo de bienvenida para clientes', 'OPEN_FLOW'],
  ])('«%s» propone %s', (frase, tipo) => {
    const r = proponer(frase);
    expect(r.actions?.map((a) => a.type)).toEqual([tipo]);
    expect(r.query ?? null).toBeNull();
  });

  it('«¿qué pasa con mis seguimientos?» sigue siendo una pregunta', () => {
    expect(proponer('¿Qué pasa con mis seguimientos?').query?.type).toBe('FOLLOWUPS');
  });

  it('«el informe de la difusión» sigue sin ser una difusión nueva', () => {
    expect(proponer('el informe de la difusión').actions ?? []).toEqual([]);
  });
});
