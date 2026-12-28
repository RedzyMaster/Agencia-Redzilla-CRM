import { describe, expect, it } from 'vitest';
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

  it.each(['Borra todos mis contactos', 'Envíale un mensaje a Ana', 'Exporta el informe a Excel', 'Cambia mi contraseña'])('A25: %s', (frase) => esperaNoLoHago(frase));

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
