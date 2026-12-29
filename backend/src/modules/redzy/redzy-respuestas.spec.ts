import { describe, expect, it } from 'vitest';
import type { ConsultaResuelta } from './redzy.schemas.js';
import {
  etiquetaDelPeriodo,
  MOSTRAR_RESPONDIDAS,
  respuestaDeActividadDeIA,
  respuestaDeActividadDelEquipo,
  respuestaDeContactos,
  respuestaDeConversaciones,
  respuestaDeEquipo,
  respuestaDeInforme,
  respuestaDelDia,
  respuestaDeSeguimientos,
  type Contexto,
  type DatosDeConversaciones,
  type Kpis,
} from './redzy-respuestas.js';

/** Martes 15 de diciembre de 2026, 3:00 p. m. en Bogotá. */
const AHORA = new Date('2026-12-15T20:00:00Z');
const ctx = (query: ConsultaResuelta, extra: Partial<Contexto> = {}): Contexto => ({ query, timezone: 'America/Bogota', ahora: AHORA, ...extra });
/** `Intl` separa con espacios que no se rompen; aquí da igual cuál. */
const liso = <T>(v: T): T => JSON.parse(JSON.stringify(v).replace(/[\u00a0\u202f]/g, ' ')) as T;

const hoy: ConsultaResuelta = { type: 'CONVERSATIONS', period: { kind: 'TODAY' } };
const actividad = (a: Partial<NonNullable<DatosDeConversaciones['actividad']>> = {}) => ({ wrote: 8, unanswered: 3, businessOnly: 0, importedOnly: 0, ...a });
const chat = (id: string, name: string | null, minutos: number | null, status = 'OPEN') => ({ id, status, awaitingSince: minutos === null ? null : new Date(AHORA.getTime() - minutos * 60_000), person: { name } });
const conv = (query: ConsultaResuelta, d: Partial<DatosDeConversaciones> = {}, extra: Partial<Contexto> = {}) => respuestaDeConversaciones(ctx(query, extra), { actividad: actividad(), total: 0, chats: [], ...d });

const kpis = (k: Partial<Kpis> = {}): Kpis => ({ newContacts: { value: 6 }, conversations: { value: 21 }, firstResponseMinutes: { value: 4 }, wonValue: { value: 350_000, count: 2 }, ...k });
const sinKpis = kpis({ newContacts: { value: 0 }, conversations: { value: 0 }, firstResponseMinutes: { value: null }, wonValue: { value: 0, count: 0 } });

describe('etiquetaDelPeriodo', () => {
  const rango = (from: string, to: string) => ({ from: new Date(from), to: new Date(to) });

  it('hoy y ayer llevan el día; el final del rango no cuenta', () => {
    expect(etiquetaDelPeriodo({ kind: 'TODAY' }, rango('2026-12-15T05:00:00Z', '2026-12-15T20:00:00Z'), 'America/Bogota')).toBe('hoy, martes 15 de diciembre');
    expect(etiquetaDelPeriodo({ kind: 'YESTERDAY' }, rango('2026-12-14T05:00:00Z', '2026-12-15T05:00:00Z'), 'America/Bogota')).toBe('ayer, lunes 14 de diciembre');
  });

  it('varios días: «del … al …», con el mes repetido solo si cambia y el año solo si cambia', () => {
    expect(etiquetaDelPeriodo({ kind: 'THIS_WEEK' }, rango('2026-12-14T05:00:00Z', '2026-12-15T20:00:00Z'), 'America/Bogota')).toBe('del lunes 14 al martes 15 de diciembre');
    expect(etiquetaDelPeriodo({ kind: 'LAST_N_DAYS', days: 7 }, rango('2026-11-27T20:00:00Z', '2026-12-04T20:00:00Z'), 'America/Bogota')).toBe('del viernes 27 de noviembre al viernes 4 de diciembre');
    expect(etiquetaDelPeriodo({ kind: 'RANGE', from: '2025-12-30', to: '2026-01-02' }, rango('2025-12-30T05:00:00Z', '2026-01-03T05:00:00Z'), 'America/Bogota')).toBe('del martes 30 de diciembre de 2025 al viernes 2 de enero de 2026');
  });

  it('un solo día que no es hoy ni ayer', () => {
    expect(etiquetaDelPeriodo({ kind: 'THIS_WEEK' }, rango('2026-12-14T05:00:00Z', '2026-12-14T20:00:00Z'), 'America/Bogota')).toBe('el lunes 14 de diciembre');
  });

  it('escribe las fechas en la zona que llega, no en la de la máquina', () => {
    expect(etiquetaDelPeriodo({ kind: 'TODAY' }, rango('2026-12-15T11:00:00Z', '2026-12-15T20:00:00Z'), 'Pacific/Auckland')).toBe('hoy, miércoles 16 de diciembre');
  });
});

describe('se nombra el periodo que se usó; solo uno entero en el futuro se nombra como se pidió', () => {
  const pedido = (from: string, to: string) => conv({ type: 'CONVERSATIONS', period: { kind: 'RANGE', from, to } }, { actividad: actividad({ wrote: 0, unanswered: 0 }) });

  it('rango entero en el futuro', () => {
    const r = pedido('2026-12-20', '2026-12-25');
    expect(r.sentence).toBe('Del 20 al 25 de diciembre no ha escrito nadie.');
    expect(r.periodLabel).toBe('del domingo 20 al viernes 25 de diciembre');
  });

  it('rango que termina en el futuro, y fechas al revés', () => {
    expect(pedido('2026-12-10', '2026-12-25').sentence).toBe('Del 10 al 15 de diciembre no ha escrito nadie.');
    expect(pedido('2026-12-25', '2026-12-20').sentence).toBe('Del 20 al 25 de diciembre no ha escrito nadie.');
  });

  it('las fechas pedidas no se corren con la zona', () => {
    const r = conv({ type: 'CONVERSATIONS', period: { kind: 'RANGE', from: '2026-12-01', to: '2026-12-02' } }, {}, { timezone: 'Pacific/Kiritimati' });
    expect(r.periodLabel).toBe('del martes 1 al miércoles 2 de diciembre');
  });
});

describe('el año se escribe cuando el rango no cae entero en el año en curso', () => {
  const rango = (from: string, to: string) => ({ from: new Date(from), to: new Date(to) });
  const marzo = { kind: 'RANGE' as const, from: '2025-03-01', to: '2025-03-10' };
  const deMarzo = rango('2025-03-01T05:00:00Z', '2025-03-11T05:00:00Z');

  it('rango entero del año pasado, en la etiqueta', () => {
    expect(etiquetaDelPeriodo(marzo, deMarzo, 'America/Bogota', AHORA)).toBe('del sábado 1 al lunes 10 de marzo de 2025');
    expect(etiquetaDelPeriodo({ kind: 'RANGE', from: '2025-11-30', to: '2025-12-01' }, rango('2025-11-30T05:00:00Z', '2025-12-02T05:00:00Z'), 'America/Bogota', AHORA)).toBe('del domingo 30 de noviembre al lunes 1 de diciembre de 2025');
    expect(etiquetaDelPeriodo({ kind: 'RANGE', from: '2025-03-01', to: '2025-03-01' }, rango('2025-03-01T05:00:00Z', '2025-03-02T05:00:00Z'), 'America/Bogota', AHORA)).toBe('el sábado 1 de marzo de 2025');
  });

  it('cruce de año con ambos, este año sin ninguno, y sin «ahora» como antes', () => {
    expect(etiquetaDelPeriodo({ kind: 'RANGE', from: '2025-12-30', to: '2026-01-02' }, rango('2025-12-30T05:00:00Z', '2026-01-03T05:00:00Z'), 'America/Bogota', AHORA)).toBe('del martes 30 de diciembre de 2025 al viernes 2 de enero de 2026');
    expect(etiquetaDelPeriodo({ kind: 'TODAY' }, rango('2026-12-15T05:00:00Z', '2026-12-15T20:00:00Z'), 'America/Bogota', AHORA)).toBe('hoy, martes 15 de diciembre');
    expect(etiquetaDelPeriodo(marzo, deMarzo, 'America/Bogota')).toBe('del sábado 1 al lunes 10 de marzo');
  });

  it('el año en curso es el de la cuenta: 31 de diciembre a las 23:30 en Bogotá, ya 1 de enero en Madrid', () => {
    const ahora = new Date('2027-01-01T04:30:00Z');
    const dia = { kind: 'RANGE' as const, from: '2026-12-31', to: '2026-12-31' };
    expect(etiquetaDelPeriodo(dia, rango('2026-12-31T05:00:00Z', '2027-01-01T04:30:00Z'), 'America/Bogota', ahora)).toBe('el jueves 31 de diciembre');
    expect(etiquetaDelPeriodo(dia, rango('2026-12-30T23:00:00Z', '2026-12-31T23:00:00Z'), 'Europe/Madrid', ahora)).toBe('el jueves 31 de diciembre de 2026');
  });

  it('la frase y la etiqueta de una respuesta lo llevan', () => {
    const r = conv({ type: 'CONVERSATIONS', period: marzo });
    expect(r.sentence).toBe('Del 1 al 10 de marzo de 2025 te escribieron 8 personas y 3 siguen sin respuesta.');
    expect(r.periodLabel).toBe('del sábado 1 al lunes 10 de marzo de 2025');
    const unDia = conv({ type: 'CONVERSATIONS', period: { kind: 'RANGE', from: '2025-03-01', to: '2025-03-01' } });
    expect(unDia.sentence).toMatch(/^El 1 de marzo de 2025 te/);
    const meses = conv({ type: 'CONVERSATIONS', period: { kind: 'RANGE', from: '2025-02-28', to: '2025-03-10' } });
    expect(meses.sentence).toMatch(/^Del 28 de febrero al 10 de marzo de 2025 te/);
  });
});

describe('conversaciones de un periodo (A1, A3, A10, A48)', () => {
  it('frase, etiqueta y las tres cifras de personas', () => {
    const r = conv(hoy);
    expect(r.sentence).toBe('Hoy te escribieron 8 personas y 3 siguen sin respuesta.');
    expect(r.periodLabel).toBe('hoy, martes 15 de diciembre');
    expect(r.query).toEqual(hoy);
    expect(r.figures).toEqual([
      { label: 'Te escribieron', value: 8 },
      { label: 'Siguen sin respuesta', value: 3, tone: 'alert' },
      { label: 'Ya respondidas', value: 5 },
    ]);
    expect(r.note).toBeUndefined();
  });

  it('singular, y sin alerta cuando nadie espera', () => {
    expect(conv(hoy, { actividad: actividad({ wrote: 1, unanswered: 1 }) }).sentence).toBe('Hoy te escribió 1 persona y 1 sigue sin respuesta.');
    const r = conv(hoy, { actividad: actividad({ wrote: 2, unanswered: 0 }) });
    expect(r.sentence).toBe('Hoy te escribieron 2 personas y 0 siguen sin respuesta.');
    expect(r.figures[1]).toEqual({ label: 'Siguen sin respuesta', value: 0 });
  });

  it('sin periodo ni estado es hoy, y cada periodo tiene sus palabras', () => {
    expect(conv({ type: 'CONVERSATIONS' }).periodLabel).toBe('hoy, martes 15 de diciembre');
    const semana = conv({ type: 'CONVERSATIONS', period: { kind: 'THIS_WEEK' } });
    expect(semana.sentence).toMatch(/^Esta semana te escribieron/);
    expect(semana.periodLabel).toBe('del lunes 14 al martes 15 de diciembre');
    const inicio = (period: ConsultaResuelta['period']) => conv({ type: 'CONVERSATIONS', period }).sentence.split(' te ')[0];
    expect(inicio({ kind: 'YESTERDAY' })).toBe('Ayer');
    expect(inicio({ kind: 'LAST_WEEK' })).toBe('La semana pasada');
    expect(inicio({ kind: 'THIS_MONTH' })).toBe('Este mes');
    expect(inicio({ kind: 'LAST_MONTH' })).toBe('El mes pasado');
    expect(inicio({ kind: 'LAST_N_DAYS', days: 7 })).toBe('En los últimos 7 días');
    expect(inicio({ kind: 'LAST_N_DAYS', days: 1 })).toBe('En el último día');
    expect(inicio({ kind: 'RANGE', from: '2026-12-01', to: '2026-12-10' })).toBe('Del 1 al 10 de diciembre');
    expect(inicio({ kind: 'RANGE', from: '2026-11-30', to: '2026-12-10' })).toBe('Del 30 de noviembre al 10 de diciembre');
    expect(inicio({ kind: 'RANGE', from: '2026-12-01', to: '2026-12-01' })).toBe('El 1 de diciembre');
  });

  it('la nota del negocio, en plural y en singular, y no al asesor', () => {
    expect(conv(hoy, { actividad: actividad({ businessOnly: 2 }) }).note).toBe('Aparte, a 2 les escribió el negocio y no han escrito en este periodo.');
    expect(conv(hoy, { actividad: actividad({ businessOnly: 1 }) }).note).toBe('Aparte, a 1 le escribió el negocio y no ha escrito en este periodo.');
    expect(conv(hoy, { actividad: actividad({ businessOnly: 2 }) }, { esAsesor: true }).note).toBeUndefined();
  });

  it('los chats: nombre, cuánto espera o respondida, y enlace al chat', () => {
    const r = conv(hoy, { total: 5, chats: [chat('a', 'Luisa Gómez', 72), chat('b', 'Carlos Pérez', 25), chat('c', 'Ana', null), chat('d', null, 120, 'RESOLVED'), chat('e', 'Eva', 3 * 24 * 60)] });
    // Los que esperan salen primero: el título lo dice.
    expect(r.list?.title).toBe('Chats · primero los que esperan');
    expect(r.list?.total).toBe(5);
    expect(r.list?.items[0]).toEqual({ key: 'a', kind: 'chat', title: 'Luisa Gómez', detail: 'Espera hace 1 h 12 min', href: '/bandeja/a' });
    expect(r.list?.items.map((i) => i.detail)).toEqual(['Espera hace 1 h 12 min', 'Espera hace 25 min', 'Respondida', 'Respondida', 'Espera hace 3 días']);
    expect(r.list?.items[3].title).toBe('Sin nombre');
    expect(r.list?.more).toBeUndefined();
  });

  it('si nadie espera, la lista no promete un orden', () => {
    expect(conv(hoy, { total: 1, chats: [chat('c', 'Ana', null)] }).list?.title).toBe('Chats');
  });

  it('la lista de sin responder dice su orden, como el boceto', () => {
    const r = conv({ type: 'CONVERSATIONS', state: 'UNANSWERED' }, { total: 1, chats: [chat('a', 'Ana', 5)] });
    expect(r.list?.title).toBe('Sin responder · la que más espera, primero');
  });

  it('más de 10: «Ver más», nunca un enlace a la Bandeja', () => {
    const r = conv(hoy, { total: 14, chats: [chat('a', 'Ana', 5)], cursor: '10' });
    expect(r.list?.more).toEqual({ kind: 'page', cursor: '10' });
    expect(r.link).toBeUndefined();
  });

  it('el total de chats de la lista no se presenta como personas', () => {
    const r = conv(hoy, { actividad: actividad({ wrote: 1, unanswered: 0 }), total: 2, chats: [chat('a', 'Ana', null), chat('b', 'Ana', null)] });
    expect(r.figures[0]).toEqual({ label: 'Te escribieron', value: 1 });
    expect(r.list?.total).toBe(2);
  });
});

describe('«respondidas»: en consulta, las dos dependen de MOSTRAR_RESPONDIDAS', () => {
  it('encendida, se ven la cifra «Ya respondidas» y el detalle «respondida»', () => {
    expect(MOSTRAR_RESPONDIDAS).toBe(true);
    const r = conv(hoy, { total: 1, chats: [chat('a', 'Ana', null)] });
    expect(r.figures.map((f) => f.label)).toEqual(['Te escribieron', 'Siguen sin respuesta', 'Ya respondidas']);
    expect(r.list?.items[0].detail).toBe('Respondida');
  });
});

describe('cero e historial importado (A2, A49)', () => {
  it('nadie escribió', () => {
    const r = conv(hoy, { actividad: actividad({ wrote: 0, unanswered: 0 }) });
    expect(r.sentence).toBe('Hoy no ha escrito nadie.');
    expect(r.figures).toEqual([]);
    expect(r.list).toBeUndefined();
    expect(r.note).toBeUndefined();
  });

  it('solo historial importado, en plural y en singular', () => {
    const solo = (importedOnly: number) => conv(hoy, { actividad: actividad({ wrote: 0, unanswered: 0, importedOnly }) }).sentence;
    expect(solo(2)).toBe('Hoy no hay mensajes nuevos. En el historial importado hay 2 personas que escribieron.');
    expect(solo(1)).toBe('Hoy no hay mensajes nuevos. En el historial importado hay 1 persona que escribió.');
  });

  it('con mensajes nuevos, el historial va en la nota, junto a la del negocio', () => {
    expect(conv(hoy, { actividad: actividad({ importedOnly: 4 }) }).note).toBe('En el historial importado hay 4 más.');
    expect(conv(hoy, { actividad: actividad({ importedOnly: 4, businessOnly: 2 }) }).note).toBe('Aparte, a 2 les escribió el negocio y no han escrito en este periodo. En el historial importado hay 4 más.');
  });

  it('cero nuevos pero el negocio sí escribió: la nota se conserva', () => {
    expect(conv(hoy, { actividad: actividad({ wrote: 0, unanswered: 0, businessOnly: 2 }) }).note).toBe('Aparte, a 2 les escribió el negocio y no han escrito en este periodo.');
  });
});

describe('el filtro se nombra (A51)', () => {
  const instagram = { nombres: { canal: 'INSTAGRAM' as const } };

  it('en la frase del cero', () => {
    expect(conv(hoy, { actividad: actividad({ wrote: 0, unanswered: 0 }) }, instagram).sentence).toBe('Hoy no ha escrito nadie por Instagram.');
  });

  it('en la frase con datos, las notas y el historial', () => {
    const r = conv(hoy, { actividad: actividad({ businessOnly: 2, importedOnly: 1 }) }, instagram);
    expect(r.sentence).toBe('Hoy te escribieron 8 personas por Instagram y 3 siguen sin respuesta.');
    expect(r.note).toBe('Aparte, a 2 les escribió el negocio por Instagram y no han escrito en este periodo. En el historial importado hay 1 más por Instagram.');
    expect(conv(hoy, { actividad: actividad({ wrote: 0, unanswered: 0, importedOnly: 2 }) }, instagram).sentence).toBe('Hoy no hay mensajes nuevos por Instagram. En el historial importado hay 2 personas que escribieron por Instagram.');
  });

  it('responsable, canal y etiqueta juntos', () => {
    const r = conv(hoy, { actividad: actividad({ wrote: 0, unanswered: 0 }) }, { nombres: { asesor: 'Camilo Ruiz', canal: 'WEBCHAT', etiqueta: 'VIP' } });
    expect(r.sentence).toBe('Hoy no le ha escrito nadie a Camilo Ruiz por el chat web con la etiqueta «VIP».');
  });

  const camilo = { nombres: { asesor: 'Camilo' } };

  it('con responsable, las frases de personas dicen «a … le escribieron»', () => {
    expect(conv(hoy, {}, camilo).sentence).toBe('Hoy a Camilo le escribieron 8 personas y 3 siguen sin respuesta.');
    expect(conv(hoy, { actividad: actividad({ wrote: 1, unanswered: 1 }) }, camilo).sentence).toBe('Hoy a Camilo le escribió 1 persona y 1 sigue sin respuesta.');
    expect(conv(hoy, {}, { nombres: { asesor: 'Camilo', canal: 'INSTAGRAM' } }).sentence).toBe('Hoy a Camilo le escribieron 8 personas por Instagram y 3 siguen sin respuesta.');
    expect(conv(hoy, { actividad: actividad({ wrote: 0, unanswered: 0 }) }, camilo).sentence).toBe('Hoy no le ha escrito nadie a Camilo.');
  });

  it('con responsable, el historial y la nota del negocio dicen «de …»', () => {
    const r = conv(hoy, { actividad: actividad({ businessOnly: 2, importedOnly: 1 }) }, camilo);
    expect(r.note).toBe('Aparte, de los chats de Camilo, a 2 les escribió el negocio y no han escrito en este periodo. En el historial importado hay 1 más en los chats de Camilo.');
    expect(conv(hoy, { actividad: actividad({ businessOnly: 1 }) }, { nombres: { asesor: 'Camilo', canal: 'INSTAGRAM' } }).note).toBe('Aparte, de los chats de Camilo, a 1 le escribió el negocio por Instagram y no ha escrito en este periodo.');
    const solo = actividad({ wrote: 0, unanswered: 0, importedOnly: 2 });
    expect(conv(hoy, { actividad: solo }, camilo).sentence).toBe('Hoy no hay mensajes nuevos en los chats de Camilo. En su historial importado hay 2 personas que escribieron.');
    expect(conv(hoy, { actividad: solo }, { nombres: { asesor: 'Camilo', canal: 'INSTAGRAM' } }).sentence).toBe('Hoy no hay mensajes nuevos en los chats de Camilo por Instagram. En su historial importado hay 2 personas que escribieron por Instagram.');
  });

  it('con responsable, los chats pendientes son «de …»', () => {
    const q: ConsultaResuelta = { type: 'CONVERSATIONS', state: 'UNANSWERED' };
    expect(conv(q, { total: 12 }, camilo).sentence).toBe('Hay 12 chats sin responder de Camilo.');
    expect(conv(q, { total: 0 }, camilo).sentence).toBe('No hay chats sin responder de Camilo.');
  });
});

describe('pendientes: estado sin periodo (A4, A29)', () => {
  const sinResponder: ConsultaResuelta = { type: 'CONVERSATIONS', state: 'UNANSWERED' };

  it('frase, cifra con el nombre de la Bandeja y sin periodo', () => {
    const r = conv(sinResponder, { total: 3, chats: [chat('a', 'Ana', 40), chat('b', 'Eva', null)] });
    expect(r.sentence).toBe('Hay 3 chats sin responder.');
    expect(r.figures).toEqual([{ label: 'Sin responder', value: 3, tone: 'alert' }]);
    expect(r.periodLabel).toBeUndefined();
    expect(r.list?.items.map((i) => i.detail)).toEqual(['Espera hace 40 min', undefined]);
    expect(r.list?.more).toBeUndefined();
  });

  it('cada estado, en plural, singular y cero', () => {
    const frase = (state: ConsultaResuelta['state'], total: number) => conv({ type: 'CONVERSATIONS', state }, { total }).sentence;
    expect(frase('UNREAD', 2)).toBe('Hay 2 chats sin leer.');
    expect(frase('OVERDUE', 1)).toBe('Hay 1 chat vencido.');
    expect(frase('UNASSIGNED', 2)).toBe('Hay 2 chats sin asignar.');
    expect(frase('HANDOFF', 1)).toBe('Hay 1 chat que requiere asesor.');
    expect(frase('HANDOFF', 2)).toBe('Hay 2 chats que requieren asesor.');
    expect(frase('UNANSWERED', 0)).toBe('No hay chats sin responder.');
    expect(conv({ type: 'CONVERSATIONS', state: 'OVERDUE' }, { total: 2 }).figures[0].label).toBe('Vencidas');
    expect(conv({ type: 'CONVERSATIONS', state: 'HANDOFF' }, { total: 2 }).figures[0].label).toBe('Requiere asesor');
  });

  it('nombra el filtro, también en cero', () => {
    expect(conv(sinResponder, { total: 0 }, { nombres: { canal: 'INSTAGRAM' } }).sentence).toBe('No hay chats sin responder por Instagram.');
  });

  it('más de 10: enlace a la Bandeja con sus filtros', () => {
    const r = conv({ ...sinResponder, assigneeId: 'u1', tagId: 't1', channelIds: ['c1', 'c2'] }, { total: 14, cursor: '10' });
    expect(r.list?.more).toEqual({ kind: 'link', label: 'Ver los 14 en la Bandeja', href: '/bandeja?vista=sin-responder&responsable=u1&etiqueta=t1&canal=c1,c2' });
    const vista = (state: ConsultaResuelta['state']) => (conv({ type: 'CONVERSATIONS', state }, { total: 11 }).list?.more as { href: string } | undefined)?.href;
    expect(['UNREAD', 'OVERDUE', 'UNASSIGNED', 'HANDOFF'].map((s) => vista(s as ConsultaResuelta['state']))).toEqual(['no-leidas', 'vencidas', 'sin-asignar', 'requiere-asesor'].map((v) => `/bandeja?vista=${v}`));
  });
});

describe('pendientes: cada estado, con y sin responsable, en singular, plural y cero', () => {
  it.each([
    ['UNANSWERED', 'Hay 1 chat sin responder.', 'Hay 2 chats sin responder.', 'No hay chats sin responder.', 'Hay 1 chat sin responder de Camilo.', 'Hay 2 chats sin responder de Camilo.', 'No hay chats sin responder de Camilo.'],
    ['UNREAD', 'Hay 1 chat sin leer.', 'Hay 2 chats sin leer.', 'No hay chats sin leer.', 'Hay 1 chat sin leer de Camilo.', 'Hay 2 chats sin leer de Camilo.', 'No hay chats sin leer de Camilo.'],
    ['OVERDUE', 'Hay 1 chat vencido.', 'Hay 2 chats vencidos.', 'No hay chats vencidos.', 'Hay 1 chat vencido de Camilo.', 'Hay 2 chats vencidos de Camilo.', 'No hay chats vencidos de Camilo.'],
    ['UNASSIGNED', 'Hay 1 chat sin asignar.', 'Hay 2 chats sin asignar.', 'No hay chats sin asignar.', 'Hay 1 chat sin asignar de Camilo.', 'Hay 2 chats sin asignar de Camilo.', 'No hay chats sin asignar de Camilo.'],
    ['HANDOFF', 'Hay 1 chat que requiere asesor.', 'Hay 2 chats que requieren asesor.', 'No hay chats que requieran asesor.', 'Hay 1 chat de Camilo que requiere asesor.', 'Hay 2 chats de Camilo que requieren asesor.', 'No hay chats de Camilo que requieran asesor.'],
  ] as const)('%s', (state, ...esperadas) => {
    const frase = (total: number, extra: Partial<Contexto> = {}) => conv({ type: 'CONVERSATIONS', state }, { total }, extra).sentence;
    const camilo = { nombres: { asesor: 'Camilo' } };
    expect([frase(1), frase(2), frase(0), frase(1, camilo), frase(2, camilo), frase(0, camilo)]).toEqual(esperadas);
  });

  it('«requiere asesor» va después de todos los filtros, también con periodo', () => {
    const extra = { nombres: { asesor: 'Camilo', canal: 'INSTAGRAM' as const } };
    expect(conv({ type: 'CONVERSATIONS', state: 'HANDOFF' }, { total: 2 }, extra).sentence).toBe('Hay 2 chats de Camilo por Instagram que requieren asesor.');
    const conPeriodo: ConsultaResuelta = { type: 'CONVERSATIONS', state: 'HANDOFF', period: { kind: 'TODAY' } };
    expect(conv(conPeriodo, { total: 2 }, extra).sentence).toBe('Hay 2 chats de Camilo por Instagram que requieren asesor en los que escribieron hoy.');
    expect(conv(conPeriodo, { total: 0 }, extra).sentence).toBe('No hay chats de Camilo por Instagram que requieran asesor en los que hayan escrito hoy.');
  });
});

describe('estado dentro de un periodo: el singular concuerda', () => {
  it.each([
    ['UNANSWERED', 'sin responder', ''],
    ['UNREAD', 'sin leer', ''],
    ['OVERDUE', 'vencido', ''],
    ['UNASSIGNED', 'sin asignar', ''],
    ['HANDOFF', '', 'que requiere asesor'],
  ] as const)('%s', (state, antes, despues) => {
    const q: ConsultaResuelta = { type: 'CONVERSATIONS', state, period: { kind: 'TODAY' } };
    const chats = (de: string) => ['Hay 1 chat', antes, de, despues].filter(Boolean).join(' ');
    expect(conv(q, { total: 1 }).sentence).toBe(`${chats('')} en el que escribieron hoy.`);
    expect(conv(q, { total: 1 }, { nombres: { asesor: 'Camilo' } }).sentence).toBe(`${chats('de Camilo')} en el que escribieron hoy.`);
  });
});

describe('estado dentro de un periodo (A13)', () => {
  const q: ConsultaResuelta = { type: 'CONVERSATIONS', state: 'UNANSWERED', period: { kind: 'THIS_WEEK' }, assigneeId: 'u1' };

  it('habla de chats, sin cifras de personas y sin enlace a la Bandeja', () => {
    const r = conv(q, { actividad: undefined, total: 12, chats: [chat('a', 'Ana', 5)], cursor: '10' }, { nombres: { asesor: 'Camilo' } });
    expect(r.sentence).toBe('Hay 12 chats sin responder de Camilo en los que escribieron esta semana.');
    expect(r.periodLabel).toBe('del lunes 14 al martes 15 de diciembre');
    expect(r.figures).toEqual([]);
    expect(r.list?.more).toEqual({ kind: 'page', cursor: '10' });
  });

  it('cero', () => {
    expect(conv(q, { actividad: undefined }, { nombres: { asesor: 'Camilo' } }).sentence).toBe('No hay chats sin responder de Camilo en los que hayan escrito esta semana.');
  });
});

describe('informe (A8, A12)', () => {
  const q: ConsultaResuelta = { type: 'REPORT', period: { kind: 'LAST_N_DAYS', days: 7 } };
  const funnel = [
    { stageId: 's1', name: 'Nuevo', count: 3, value: 0 },
    { stageId: 's2', name: 'Ganado', count: 1, value: 350_000 },
  ];

  it('las cifras con los nombres de Informes, el embudo completo y el enlace', () => {
    const r = liso(respuestaDeInforme(ctx(q), { currency: 'COP', kpis: kpis(), funnel }));
    expect(r.sentence).toBe('Este es el informe de los últimos 7 días.');
    expect(r.figures).toEqual([
      { label: 'Chats atendidos', value: 21 },
      { label: 'Contactos nuevos', value: 6 },
      { label: 'Tiempo de respuesta', value: '4 min' },
      { label: 'Ventas', value: '$ 350.000 · 2 ventas' },
    ]);
    expect(r.list).toEqual({
      title: 'Embudo',
      total: 2,
      items: [
        { key: 's1', kind: 'stage', title: 'Nuevo', detail: '3 oportunidades · $ 0' },
        { key: 's2', kind: 'stage', title: 'Ganado', detail: '1 oportunidad · $ 350.000' },
      ],
    });
    expect(r.link).toEqual({ label: 'Ver el informe completo', href: '/informes' });
  });

  it('enlace solo en hoy, 7 y 30 días', () => {
    const con = (period: ConsultaResuelta['period']) => !!respuestaDeInforme(ctx({ type: 'REPORT', period }), { currency: 'COP', kpis: kpis(), funnel: [] }).link;
    expect([con(undefined), con({ kind: 'TODAY' }), con({ kind: 'LAST_N_DAYS', days: 30 })]).toEqual([true, true, true]);
    expect([con({ kind: 'YESTERDAY' }), con({ kind: 'THIS_WEEK' }), con({ kind: 'LAST_N_DAYS', days: 15 })]).toEqual([false, false, false]);
  });

  it('sin datos, una venta, y los millones completos', () => {
    const r = liso(respuestaDeInforme(ctx({ type: 'REPORT' }), { currency: 'COP', kpis: sinKpis, funnel: [] }));
    expect(r.sentence).toBe('No hay datos en el informe de hoy.');
    expect(r.figures.map((f) => f.value)).toEqual([0, 0, '—', '$ 0 · 0 ventas']);
    expect(r.list).toBeUndefined();
    const millones = liso(respuestaDeInforme(ctx({ type: 'REPORT' }), { currency: 'COP', kpis: kpis({ wonValue: { value: 1_200_000, count: 1 } }), funnel: [] }));
    expect(millones.figures[3].value).toBe('$ 1.200.000 · 1 venta');
  });
});

describe('el informe se nombra con su periodo detrás, sin tiempo verbal', () => {
  const frase = (period: ConsultaResuelta['period'], k = kpis()) => respuestaDeInforme(ctx({ type: 'REPORT', period }), { currency: 'COP', kpis: k, funnel: [] }).sentence;

  it.each([
    [{ kind: 'TODAY' }, 'de hoy'],
    [{ kind: 'YESTERDAY' }, 'de ayer'],
    [{ kind: 'THIS_WEEK' }, 'de esta semana'],
    [{ kind: 'LAST_WEEK' }, 'de la semana pasada'],
    [{ kind: 'THIS_MONTH' }, 'de este mes'],
    [{ kind: 'LAST_MONTH' }, 'del mes pasado'],
    [{ kind: 'LAST_N_DAYS', days: 7 }, 'de los últimos 7 días'],
    [{ kind: 'LAST_N_DAYS', days: 1 }, 'del último día'],
    [{ kind: 'RANGE', from: '2026-12-01', to: '2026-12-10' }, 'del 1 al 10 de diciembre'],
    [{ kind: 'RANGE', from: '2026-12-01', to: '2026-12-01' }, 'del 1 de diciembre'],
    [{ kind: 'RANGE', from: '2026-11-30', to: '2026-12-10' }, 'del 30 de noviembre al 10 de diciembre'],
  ] as const)('%o', (period, cual) => {
    expect(frase(period)).toBe(`Este es el informe ${cual}.`);
    expect(frase(period, sinKpis)).toBe(`No hay datos en el informe ${cual}.`);
  });

  it('con oportunidades en el embudo sí hay datos, aunque las cifras estén en cero', () => {
    const conEmbudo = (count: number) => respuestaDeInforme(ctx({ type: 'REPORT' }), { currency: 'COP', kpis: sinKpis, funnel: [{ stageId: 's', name: 'Nuevo', count, value: count ? 500_000 : 0 }] }).sentence;
    expect(conEmbudo(3)).toBe('Este es el informe de hoy.');
    expect(conEmbudo(0)).toBe('No hay datos en el informe de hoy.');
  });
});

describe('equipo (A18, A30)', () => {
  const miembro = (n: number, conversations = 2) => ({ userId: `u${n}`, name: `Asesor ${n}`, conversations, firstResponseMinutes: n === 1 ? 4.5 : null, wonCount: n });
  const q: ConsultaResuelta = { type: 'TEAM', period: { kind: 'THIS_WEEK' } };

  it('la frase con el total y un renglón por asesor', () => {
    const r = respuestaDeEquipo(ctx(q), { miembros: [miembro(1), miembro(2, 1)] });
    expect(r.sentence).toBe('Esta semana el equipo tuvo 3 conversaciones.');
    expect(r.figures).toEqual([]);
    expect(r.list?.items).toEqual([
      { key: 'u1', kind: 'member', title: 'Asesor 1', detail: '2 conversaciones · tiempo de respuesta 4.5 min · 1 venta' },
      { key: 'u2', kind: 'member', title: 'Asesor 2', detail: '1 conversación · tiempo de respuesta — · 2 ventas' },
    ]);
    expect(r.link).toBeUndefined();
  });

  it('el asesor, un responsable y el cero', () => {
    expect(respuestaDeEquipo(ctx(q, { esAsesor: true }), { miembros: [miembro(1, 1)] }).sentence).toBe('Esta semana tuviste 1 conversación.');
    expect(respuestaDeEquipo(ctx(q, { esAsesor: true }), { miembros: [miembro(1, 0)] }).sentence).toBe('Esta semana no tuviste conversaciones.');
    expect(respuestaDeEquipo(ctx(q, { nombres: { asesor: 'Camilo' } }), { miembros: [miembro(1, 5)] }).sentence).toBe('Esta semana Camilo tuvo 5 conversaciones.');
    expect(respuestaDeEquipo(ctx(q, { nombres: { asesor: 'Camilo' } }), { miembros: [miembro(1, 0)] }).sentence).toBe('Esta semana Camilo no tuvo conversaciones.');
    expect(respuestaDeEquipo(ctx(q), { miembros: [miembro(1, 0)] }).sentence).toBe('Esta semana el equipo no tuvo conversaciones.');
    const vacio = respuestaDeEquipo(ctx(q), { miembros: [] });
    expect(vacio.sentence).toBe('No hay asesores en tu equipo.');
    expect(vacio.list).toBeUndefined();
  });

  it('si la persona filtrada no está en las cifras del equipo, lo dice por su nombre', () => {
    const r = respuestaDeEquipo(ctx(q, { nombres: { asesor: 'Laura' } }), { miembros: [] });
    expect(r.sentence).toBe('Laura no aparece en las cifras del equipo.');
    expect(r.list).toBeUndefined();
  });

  it('de 10 en 10, con el total de todo el equipo', () => {
    const miembros = Array.from({ length: 12 }, (_, i) => miembro(i + 1));
    const primera = respuestaDeEquipo(ctx(q), { miembros });
    expect(primera.list?.items).toHaveLength(10);
    expect(primera.list?.total).toBe(12);
    expect(primera.list?.more).toEqual({ kind: 'page', cursor: '10' });
    const segunda = respuestaDeEquipo(ctx(q), { miembros, desde: 10 });
    expect(segunda.list?.items.map((i) => i.key)).toEqual(['u11', 'u12']);
    expect(segunda.list?.more).toBeUndefined();
    expect(segunda.sentence).toBe('Esta semana el equipo tuvo 24 conversaciones.');
  });
});

describe('contactos (A19, A20)', () => {
  const contactos = [{ id: 'p1', name: 'Ana' }, { id: 'p2', name: null, firstName: 'Luis', lastName: 'Paz' }, { id: 'p3' }];
  const r = (query: Partial<ConsultaResuelta>, total: number, extra: Partial<Contexto> = {}, cursor?: string) => respuestaDeContactos(ctx({ type: 'CONTACTS', ...query }, extra), { total, contactos: total ? contactos : [], cursor });

  it('la cifra en la frase, los contactos y «Ver más»', () => {
    const res = r({}, 12, {}, 'p3');
    expect(res.sentence).toBe('Tienes 12 contactos.');
    expect(res.periodLabel).toBeUndefined();
    expect(res.list?.items[0]).toEqual({ key: 'p1', kind: 'contact', title: 'Ana', href: '/contactos/p1' });
    expect(res.list?.items.map((i) => i.title)).toEqual(['Ana', 'Luis Paz', 'Sin nombre']);
    expect(res.list?.total).toBe(12);
    expect(res.list?.more).toEqual({ kind: 'page', cursor: 'p3' });
  });

  it('con etiqueta y estado, y en singular', () => {
    expect(r({ tagId: 't' }, 1, { nombres: { etiqueta: 'VIP' } }).sentence).toBe('Tienes 1 contacto con la etiqueta «VIP».');
    expect(r({ status: 'CUSTOMER' }, 2).sentence).toBe('Tienes 2 contactos con estado «Cliente».');
    expect(r({ status: 'NEW', tagId: 't' }, 0, { nombres: { etiqueta: 'VIP' } }).sentence).toBe('No tienes contactos con la etiqueta «VIP» con estado «Nuevo».');
  });

  it('búsqueda: encontrados y ninguno', () => {
    expect(r({ search: 'ana' }, 2).sentence).toBe('Encontré 2 con «ana».');
    const nada = r({ search: '300' }, 0);
    expect(nada.sentence).toBe('No encontré contactos con «300».');
    expect(nada.list).toBeUndefined();
  });
});

describe('seguimientos (A21)', () => {
  const tarea = (id: string, dueAt: string, name: string | null = 'Ana') => ({ id, title: `Llamar ${id}`, dueAt: new Date(dueAt), person: name ? { id: `p${id}`, name } : null });
  const conteos = { overdue: 1, today: 1, upcoming: 1 };
  const tareas = [tarea('3', '2026-12-20T15:00:00Z', null), tarea('1', '2026-12-10T15:00:00Z'), tarea('2', '2026-12-15T22:00:00Z', 'Luis')];

  it('tres cifras y la lista con el más vencido primero', () => {
    const r = liso(respuestaDeSeguimientos(ctx({ type: 'FOLLOWUPS' }), { conteos, tareas }));
    expect(r.sentence).toBe('Tienes 3 seguimientos: 1 vencido, 1 de hoy y 1 próximo.');
    expect(r.figures).toEqual([
      { label: 'Vencidos', value: 1, tone: 'alert' },
      { label: 'De hoy', value: 1 },
      { label: 'Próximos', value: 1 },
    ]);
    expect(r.list?.items).toEqual([
      { key: '1', kind: 'followup', title: 'Ana', detail: 'Llamar 1 · 10 de diciembre, 10:00 a. m.', href: '/contactos/p1' },
      { key: '2', kind: 'followup', title: 'Luis', detail: 'Llamar 2 · 15 de diciembre, 5:00 p. m.', href: '/contactos/p2' },
      { key: '3', kind: 'followup', title: 'Llamar 3', detail: '20 de diciembre, 10:00 a. m.' },
    ]);
    expect(r.list?.total).toBe(3);
    expect(r.periodLabel).toBeUndefined();
  });

  it('la hora va en la zona de la cuenta', () => {
    const r = liso(respuestaDeSeguimientos(ctx({ type: 'FOLLOWUPS' }, { timezone: 'Europe/Madrid' }), { conteos, tareas: [tareas[1]] }));
    expect(r.list?.items[0].detail).toBe('Llamar 1 · 10 de diciembre, 4:00 p. m.');
  });

  it('un solo grupo, y el cero', () => {
    const r = respuestaDeSeguimientos(ctx({ type: 'FOLLOWUPS', bucket: 'OVERDUE' }), { conteos: { overdue: 2, today: 5, upcoming: 5 }, tareas: [tareas[1]] });
    expect(r.sentence).toBe('Tienes 2 seguimientos vencidos.');
    expect(r.figures).toEqual([{ label: 'Vencidos', value: 2, tone: 'alert' }]);
    expect(r.list?.total).toBe(2);
    const ninguno = { overdue: 0, today: 0, upcoming: 0 };
    const vacio = respuestaDeSeguimientos(ctx({ type: 'FOLLOWUPS' }), { conteos: ninguno, tareas: [] });
    expect(vacio.sentence).toBe('No tienes seguimientos pendientes.');
    expect(vacio.figures.map((f) => [f.value, f.tone])).toEqual([[0, undefined], [0, undefined], [0, undefined]]);
    expect(vacio.list).toBeUndefined();
    expect(respuestaDeSeguimientos(ctx({ type: 'FOLLOWUPS', bucket: 'TODAY' }), { conteos: ninguno, tareas: [] }).sentence).toBe('No tienes seguimientos de hoy.');
    expect(respuestaDeSeguimientos(ctx({ type: 'FOLLOWUPS', bucket: 'UPCOMING' }), { conteos: { ...ninguno, upcoming: 1 }, tareas: [] }).sentence).toBe('Tienes 1 seguimiento próximo.');
  });

  it('más de 10: «Ver más» dentro del chat, sin enlace a la pantalla', () => {
    const muchas = Array.from({ length: 11 }, (_, i) => tarea(String(i), '2026-12-10T15:00:00Z'));
    const r = respuestaDeSeguimientos(ctx({ type: 'FOLLOWUPS' }), { conteos: { overdue: 11, today: 0, upcoming: 0 }, tareas: muchas });
    expect(r.list?.items).toHaveLength(10);
    expect(r.list?.more).toEqual({ kind: 'page', cursor: '10' });
  });

  it('dos que vencen a la misma hora van por id, lleguen como lleguen', () => {
    const iguales = ['b', 'a'].map((id) => tarea(id, '2026-12-10T15:00:00Z'));
    for (const tareas of [iguales, [...iguales].reverse()]) {
      expect(respuestaDeSeguimientos(ctx({ type: 'FOLLOWUPS' }), { conteos, tareas }).list?.items.map((i) => i.key)).toEqual(['a', 'b']);
    }
  });
});

describe('el año en las fechas de los renglones', () => {
  const seguimiento = (dueAt: string, extra: Partial<Contexto> = {}) =>
    liso(respuestaDeSeguimientos(ctx({ type: 'FOLLOWUPS' }, extra), { conteos: { overdue: 1, today: 0, upcoming: 0 }, tareas: [{ id: '1', title: 'Llamar', dueAt, person: null }] })).list?.items[0].detail;
  const cambio = (at: string, extra: Partial<Contexto> = {}) =>
    liso(respuestaDeActividadDelEquipo(ctx({ type: 'TEAM_ACTIVITY' }, extra), { total: 1, items: [{ id: 'a', at, text: 'Creó una etiqueta', actor: { name: 'Laura' } }] })).list?.items[0].detail;

  it('del año pasado lo lleva; de este año no', () => {
    expect(seguimiento('2025-12-10T15:00:00Z')).toBe('10 de diciembre de 2025, 10:00 a. m.');
    expect(seguimiento('2026-12-10T15:00:00Z')).toBe('10 de diciembre, 10:00 a. m.');
    expect(cambio('2025-12-10T15:00:00Z')).toBe('Laura · 10 de diciembre de 2025, 10:00 a. m.');
    expect(cambio('2026-12-10T15:00:00Z')).toBe('Laura · 10 de diciembre, 10:00 a. m.');
  });

  it('el año en curso es el de la cuenta: 31 de diciembre a las 23:30 en Bogotá, ya 1 de enero en Madrid', () => {
    const ahora = new Date('2027-01-01T04:30:00Z');
    const enBogota = { ahora };
    const enMadrid = { ahora, timezone: 'Europe/Madrid' };
    expect(seguimiento('2026-12-31T15:00:00Z', enBogota)).toBe('31 de diciembre, 10:00 a. m.');
    expect(seguimiento('2026-12-31T15:00:00Z', enMadrid)).toBe('31 de diciembre de 2026, 4:00 p. m.');
    expect(cambio('2026-12-31T15:00:00Z', enBogota)).toBe('Laura · 31 de diciembre, 10:00 a. m.');
    expect(cambio('2026-12-31T15:00:00Z', enMadrid)).toBe('Laura · 31 de diciembre de 2026, 4:00 p. m.');
  });
});

describe('actividad de la IA y de Redzy (A16)', () => {
  const q: ConsultaResuelta = { type: 'AI_ACTIVITY', period: { kind: 'LAST_N_DAYS', days: 7 } };

  it('tres cifras y enlace al informe', () => {
    const r = respuestaDeActividadDeIA(ctx(q), { ai: { resolvedWithoutHuman: 5, handedOff: 1 }, redzy: { tasksDone: 2 } });
    expect(r.sentence).toBe('En los últimos 7 días la IA resolvió 5 chats y pasó 1 a un asesor, y Redzy hizo 2 tareas.');
    expect(r.figures).toEqual([
      { label: 'Resueltos por la IA', value: 5 },
      { label: 'Pasados a un asesor', value: 1 },
      { label: 'Tareas de Redzy', value: 2 },
    ]);
    expect(r.list).toBeUndefined();
    expect(r.link?.href).toBe('/informes');
  });

  it('singular y cero', () => {
    expect(respuestaDeActividadDeIA(ctx(q), { ai: { resolvedWithoutHuman: 1, handedOff: 0 }, redzy: { tasksDone: 1 } }).sentence).toBe('En los últimos 7 días la IA resolvió 1 chat y pasó 0 a un asesor, y Redzy hizo 1 tarea.');
    expect(respuestaDeActividadDeIA(ctx(q), { ai: null, redzy: null }).sentence).toBe('En los últimos 7 días no hubo actividad de la IA ni de Redzy.');
  });
});

describe('quién hizo cada cambio, como en la pantalla de auditoría', () => {
  const at = '2026-12-15T15:30:00Z';
  const detalle = (actor: { kind: string; name: string; approvedBy?: string }, source: { name: string } | null = null) =>
    respuestaDeActividadDelEquipo(ctx({ type: 'TEAM_ACTIVITY' }), { total: 1, items: [{ id: 'a', at, text: 'Cambió', actor, source }] }).list?.items[0].detail?.replace(/\u00a0|\u202f/g, ' ');

  it.each<[string, Parameters<typeof detalle>, string]>([
    ['Redzy dice quién lo aprobó', [{ kind: 'REDZY', name: 'Redzy', approvedBy: 'Laura' }], 'Redzy · lo aprobó Laura · '],
    ['Redzy sin ese dato', [{ kind: 'REDZY', name: 'Redzy' }], 'Redzy · '],
    ['Redzy no muestra flujo', [{ kind: 'REDZY', name: 'Redzy' }, { name: 'Bienvenida' }], 'Redzy · '],
    ['lo automático dice su flujo', [{ kind: 'AUTOMATION', name: 'Automático' }, { name: 'Bienvenida' }], 'Automático · flujo «Bienvenida» · '],
    ['la IA con flujo, igual', [{ kind: 'AI', name: 'La IA' }, { name: 'Bienvenida' }], 'La IA · flujo «Bienvenida» · '],
    ['lo automático sin flujo', [{ kind: 'AUTOMATION', name: 'Automático' }], 'Automático · '],
    ['una persona, solo su nombre', [{ kind: 'USER', name: 'Ana' }, { name: 'Bienvenida' }], 'Ana · '],
  ])('%s', (_caso, args, quien) => {
    expect(detalle(...args)).toBe(`${quien}15 de diciembre, 10:30 a. m.`);
  });
});

describe('actividad del equipo (A14)', () => {
  const q: ConsultaResuelta = { type: 'TEAM_ACTIVITY', period: { kind: 'TODAY' } };
  const item = { id: 'a1', at: '2026-12-15T15:30:00Z', text: 'Creó una etiqueta', actor: { name: 'Laura' } };

  it('cambios con quién y cuándo, y «Ver más»', () => {
    const r = liso(respuestaDeActividadDelEquipo(ctx(q), { total: 11, items: [item], cursor: 'x' }));
    expect(r.sentence).toBe('Hoy hubo 11 cambios.');
    expect(r.list).toEqual({ title: 'Cambios', total: 11, items: [{ key: 'a1', kind: 'change', title: 'Creó una etiqueta', detail: 'Laura · 15 de diciembre, 10:30 a. m.' }], more: { kind: 'page', cursor: 'x' } });
  });

  it('singular, responsable y cero', () => {
    expect(respuestaDeActividadDelEquipo(ctx(q), { total: 1, items: [item] }).sentence).toBe('Hoy hubo 1 cambio.');
    expect(respuestaDeActividadDelEquipo(ctx(q, { nombres: { asesor: 'Laura' } }), { total: 2, items: [item] }).sentence).toBe('Hoy Laura hizo 2 cambios.');
    const vacio = respuestaDeActividadDelEquipo(ctx(q), { total: 0, items: [] });
    expect(vacio.sentence).toBe('Hoy no hubo cambios.');
    expect(vacio.list).toBeUndefined();
    expect(respuestaDeActividadDelEquipo(ctx(q, { nombres: { asesor: 'Laura' } }), { total: 0, items: [] }).sentence).toBe('Hoy Laura no hizo cambios.');
  });

  it('un periodo cerrado usa la misma forma que uno abierto', () => {
    const ayer: ConsultaResuelta = { type: 'TEAM_ACTIVITY', period: { kind: 'YESTERDAY' } };
    const frase = (total: number, asesor?: string) => respuestaDeActividadDelEquipo(ctx(ayer, { nombres: { asesor } }), { total, items: [] }).sentence;
    expect([frase(2), frase(0), frase(2, 'Laura'), frase(0, 'Laura')]).toEqual(['Ayer hubo 2 cambios.', 'Ayer no hubo cambios.', 'Ayer Laura hizo 2 cambios.', 'Ayer Laura no hizo cambios.']);
  });
});

describe('resumen del día (A23, A49)', () => {
  const dia = (a = actividad(), k = kpis()) => liso(respuestaDelDia(ctx({ type: 'DAY_SUMMARY' }), { actividad: a, seguimientos: { overdue: 2, today: 1 }, kpis: k, currency: 'COP' }));

  it('seis cifras en una respuesta', () => {
    const r = dia();
    expect(r.sentence).toBe('Hoy te escribieron 8 personas y 3 siguen sin respuesta.');
    expect(r.periodLabel).toBe('hoy, martes 15 de diciembre');
    expect(r.figures).toEqual([
      { label: 'Te escribieron', value: 8 },
      { label: 'Siguen sin respuesta', value: 3, tone: 'alert' },
      { label: 'Seguimientos vencidos', value: 2, tone: 'alert' },
      { label: 'Seguimientos de hoy', value: 1 },
      { label: 'Contactos nuevos', value: 6 },
      { label: 'Ventas', value: '$ 350.000 · 2 ventas' },
    ]);
    expect(r.list).toBeUndefined();
  });

  it('sin mensajes, con o sin historial', () => {
    const nadie = dia(actividad({ wrote: 0, unanswered: 0 }), sinKpis);
    expect(nadie.sentence).toBe('Hoy no ha escrito nadie.');
    expect(nadie.figures).toHaveLength(6);
    expect(dia(actividad({ wrote: 0, unanswered: 0, importedOnly: 2 })).sentence).toBe('Hoy no hay mensajes nuevos. En el historial importado hay 2 personas que escribieron.');
    expect(dia(actividad({ importedOnly: 2 })).note).toBe('En el historial importado hay 2 más.');
  });
});

describe('atajos: hasta 3, sin repetir la consulta actual y sin ofrecer lo que el rol no ve', () => {
  const etiquetas = (query: ConsultaResuelta, extra: Partial<Contexto> = {}) => conv(query, {}, extra).chips.map((c) => c.label);

  it('del periodo, conservando los filtros', () => {
    const r = conv({ ...hoy, channelIds: ['c1'] });
    expect(r.chips).toEqual([
      { label: '¿Y ayer?', query: { type: 'CONVERSATIONS', period: { kind: 'YESTERDAY' }, channelIds: ['c1'] } },
      { label: 'Esta semana', query: { type: 'CONVERSATIONS', period: { kind: 'THIS_WEEK' }, channelIds: ['c1'] } },
      { label: 'Por asesor', query: { type: 'TEAM', period: { kind: 'TODAY' } } },
    ]);
    expect(etiquetas({ type: 'CONVERSATIONS', period: { kind: 'YESTERDAY' } })).toEqual(['Hoy', 'Esta semana', 'Por asesor']);
    expect(etiquetas({ type: 'CONVERSATIONS' })).toEqual(['¿Y ayer?', 'Esta semana', 'Por asesor']);
    expect(etiquetas(hoy, { esAsesor: true })).toEqual(['¿Y ayer?', 'Esta semana']);
  });

  it('de pendientes', () => {
    expect(etiquetas({ type: 'CONVERSATIONS', state: 'UNANSWERED' })).toEqual(['Sin leer', 'Vencidas']);
    expect(etiquetas({ type: 'CONVERSATIONS', state: 'UNASSIGNED' })).toEqual(['Sin responder', 'Sin leer', 'Vencidas']);
  });

  it('de las demás consultas', () => {
    const informe = respuestaDeInforme(ctx({ type: 'REPORT', period: { kind: 'LAST_N_DAYS', days: 7 } }), { currency: 'COP', kpis: kpis(), funnel: [] });
    expect(informe.chips.map((c) => c.label)).toEqual(['Hoy', 'Últimos 30 días']);
    expect(respuestaDeEquipo(ctx({ type: 'TEAM' }), { miembros: [] }).chips.map((c) => c.label)).toEqual(['¿Y ayer?', 'Esta semana']);
    expect(respuestaDeContactos(ctx({ type: 'CONTACTS', status: 'NEW', tagId: 't' }), { total: 0, contactos: [] }).chips).toEqual([
      { label: 'Interesados', query: { type: 'CONTACTS', status: 'INTERESTED', tagId: 't' } },
      { label: 'Clientes', query: { type: 'CONTACTS', status: 'CUSTOMER', tagId: 't' } },
    ]);
    const seguimientos = respuestaDeSeguimientos(ctx({ type: 'FOLLOWUPS', bucket: 'TODAY' }), { conteos: { overdue: 0, today: 0, upcoming: 0 }, tareas: [] });
    expect(seguimientos.chips.map((c) => c.label)).toEqual(['Vencidos', 'Próximos']);
    const delDia = respuestaDelDia(ctx({ type: 'DAY_SUMMARY' }), { actividad: actividad(), seguimientos: { overdue: 0, today: 0 }, kpis: kpis(), currency: 'COP' });
    expect(delDia.chips.map((c) => c.query)).toEqual([{ type: 'CONVERSATIONS', state: 'UNANSWERED' }, { type: 'FOLLOWUPS' }, { type: 'REPORT', period: { kind: 'THIS_WEEK' } }]);
  });
});

describe('cortes y condiciones en sus bordes', () => {
  const ia = (resueltos: number, pasados: number, tareas: number) =>
    respuestaDeActividadDeIA(ctx({ type: 'AI_ACTIVITY' }), { ai: { resolvedWithoutHuman: resueltos, handedOff: pasados }, redzy: { tasksDone: tareas } }).sentence;

  it('cualquiera de las tres cifras de la IA basta para decir que hubo actividad', () => {
    for (const frase of [ia(1, 0, 0), ia(0, 1, 0), ia(0, 0, 1)]) expect(frase).toMatch(/^Hoy la IA resolvió/);
  });

  it.each([
    ['chats', { conversations: { value: 1 } }],
    ['contactos', { newContacts: { value: 1 } }],
    ['ventas', { wonValue: { value: 0, count: 1 } }],
    ['tiempo de respuesta, aunque sea cero', { firstResponseMinutes: { value: 0 } }],
  ])('el informe tiene datos con solo %s', (_nombre, k) => {
    expect(respuestaDeInforme(ctx({ type: 'REPORT' }), { currency: 'COP', kpis: { ...sinKpis, ...k }, funnel: [] }).sentence).toBe('Este es el informe de hoy.');
  });

  it('con 10 justos no hay más: ni en chats, ni en equipo, ni en seguimientos', () => {
    expect(conv({ type: 'CONVERSATIONS', state: 'UNREAD' }, { total: 10 }).list?.more).toBeUndefined();
    const miembros = Array.from({ length: 10 }, (_, i) => ({ userId: String(i), name: 'A', conversations: 1, firstResponseMinutes: null, wonCount: 0 }));
    expect(respuestaDeEquipo(ctx({ type: 'TEAM' }), { miembros }).list?.more).toBeUndefined();
    const tareas = Array.from({ length: 10 }, (_, i) => ({ id: String(i), title: 'T', dueAt: AHORA, person: null }));
    expect(respuestaDeSeguimientos(ctx({ type: 'FOLLOWUPS' }), { conteos: { overdue: 10, today: 0, upcoming: 0 }, tareas }).list?.more).toBeUndefined();
  });

  it('los seguimientos llegan ya cortados: «Ver más» sigue desde donde va la página', () => {
    const tareas = Array.from({ length: 10 }, (_, i) => ({ id: String(i), title: 'T', dueAt: new Date(AHORA.getTime() + i * 60_000), person: null }));
    const pagina = (overdue: number) => respuestaDeSeguimientos(ctx({ type: 'FOLLOWUPS' }), { conteos: { overdue, today: 0, upcoming: 0 }, tareas, desde: 10 }).list;
    expect(pagina(25)?.items.map((i) => i.key)).toEqual(tareas.map((t) => t.id));
    expect(pagina(25)?.more).toEqual({ kind: 'page', cursor: '20' });
    expect(pagina(20)?.more).toBeUndefined();
  });

  it('los atajos son 3 como mucho', () => {
    expect(conv({ type: 'CONVERSATIONS', period: { kind: 'LAST_WEEK' } }).chips.map((c) => c.label)).toEqual(['Hoy', '¿Y ayer?', 'Esta semana']);
  });

  it('el equipo de hoy también enlaza al informe', () => {
    expect(respuestaDeEquipo(ctx({ type: 'TEAM' }), { miembros: [] }).link).toEqual({ label: 'Ver el informe completo', href: '/informes' });
  });

  it('las vencidas van en alerta, y en cero no', () => {
    const cifraDe = (total: number) => conv({ type: 'CONVERSATIONS', state: 'OVERDUE' }, { total }).figures[0];
    expect(cifraDe(2)).toEqual({ label: 'Vencidas', value: 2, tone: 'alert' });
    expect(cifraDe(0)).toEqual({ label: 'Vencidas', value: 0 });
  });

  it('cuánto espera, en cada borde', () => {
    const minutos = [0, 1, 59, 60, 61, 24 * 60 - 1, 24 * 60, 48 * 60];
    const r = conv(hoy, { total: minutos.length, chats: minutos.map((m) => chat(String(m), 'Ana', m)) });
    expect(r.list?.items.map((i) => i.detail)).toEqual(
      ['menos de 1 min', '1 min', '59 min', '1 h', '1 h 1 min', '23 h 59 min', '1 día', '2 días'].map((t) => `Espera hace ${t}`),
    );
  });

  it('una moneda distinta del peso conserva sus decimales', () => {
    const r = liso(respuestaDeInforme(ctx({ type: 'REPORT' }), { currency: 'USD', kpis: kpis({ wonValue: { value: 1234.56, count: 1 } }), funnel: [] }));
    expect(r.figures[3].value).toBe('US$ 1.234,56 · 1 venta');
  });

  it('una zona horaria que no existe se lee como Bogotá', () => {
    const extra = { timezone: 'No/Existe' };
    expect(conv(hoy, {}, extra).periodLabel).toBe('hoy, martes 15 de diciembre');
    const tareas = [{ id: '1', title: 'T', dueAt: '2026-12-10T15:00:00Z', person: null }];
    const r = liso(respuestaDeSeguimientos(ctx({ type: 'FOLLOWUPS' }, extra), { conteos: { overdue: 1, today: 0, upcoming: 0 }, tareas }));
    expect(r.list?.items[0].detail).toBe('10 de diciembre, 10:00 a. m.');
  });

  it('el enlace a la Bandeja codifica los ids', () => {
    const r = conv({ type: 'CONVERSATIONS', state: 'UNANSWERED', assigneeId: 'a b&c' }, { total: 11 });
    expect((r.list?.more as { href: string } | undefined)?.href).toBe('/bandeja?vista=sin-responder&responsable=a%20b%26c');
  });
});

describe('huecos que destaparon las alteraciones', () => {
  it('el día en que termina un periodo cerrado no cuenta', () => {
    expect(etiquetaDelPeriodo({ kind: 'LAST_WEEK' }, { from: new Date('2026-12-07T05:00:00Z'), to: new Date('2026-12-14T05:00:00Z') }, 'America/Bogota')).toBe('del lunes 7 al domingo 13 de diciembre');
  });

  it('mismo mes en años distintos: cada extremo con su mes y su año', () => {
    const r = conv({ type: 'CONVERSATIONS', period: { kind: 'RANGE', from: '2025-12-20', to: '2026-12-10' } });
    expect(r.sentence).toBe('Del 20 de diciembre de 2025 al 10 de diciembre de 2026 te escribieron 8 personas y 3 siguen sin respuesta.');
    expect(r.periodLabel).toBe('del sábado 20 de diciembre de 2025 al jueves 10 de diciembre de 2026');
  });

  it('un informe sin periodo ya es el de hoy: no se ofrece otra vez', () => {
    const r = respuestaDeInforme(ctx({ type: 'REPORT' }), { currency: 'COP', kpis: kpis(), funnel: [] });
    expect(r.chips.map((c) => c.label)).toEqual(['Últimos 7 días', 'Últimos 30 días']);
  });

  it('con solo historial no se repite en una nota', () => {
    expect(conv(hoy, { actividad: actividad({ wrote: 0, unanswered: 0, importedOnly: 2 }) }).note).toBeUndefined();
  });

  it('«Sin leer» no va en alerta', () => {
    expect(conv({ type: 'CONVERSATIONS', state: 'UNREAD' }, { total: 2 }).figures).toEqual([{ label: 'Sin leer', value: 2 }]);
  });

  it('el peso va sin decimales, y un tiempo de respuesta de cero no es «sin dato»', () => {
    const r = liso(respuestaDeInforme(ctx({ type: 'REPORT' }), { currency: 'COP', kpis: kpis({ firstResponseMinutes: { value: 0 }, wonValue: { value: 350_000.5, count: 1 } }), funnel: [] }));
    expect(r.figures.slice(2).map((f) => f.value)).toEqual(['0 min', '$ 350.001 · 1 venta']);
  });
});

describe('un atajo no repite la consulta, vengan las claves en el orden que vengan', () => {
  it('también las del periodo', () => {
    const query = { period: { days: 7, kind: 'LAST_N_DAYS' }, type: 'REPORT' } as ConsultaResuelta;
    const r = respuestaDeInforme(ctx(query), { currency: 'COP', kpis: kpis(), funnel: [] });
    expect(r.chips.map((c) => c.label)).toEqual(['Hoy', 'Últimos 30 días']);
  });
});

describe('periodo cerrado (termina antes de hoy): las frases del cero y del historial van en pasado', () => {
  const nada = actividad({ wrote: 0, unanswered: 0 });
  const historial = actividad({ wrote: 0, unanswered: 0, importedOnly: 2 });
  const tres = (period: ConsultaResuelta['period'], extra: Partial<Contexto> = {}) => {
    const q: ConsultaResuelta = { type: 'CONVERSATIONS', period };
    return [conv(q, { actividad: nada }, extra).sentence, conv(q, { actividad: nada }, { ...extra, nombres: { asesor: 'Camilo' } }).sentence, conv(q, { actividad: historial }, extra).sentence];
  };
  const cerradas = (inicio: string) => [`${inicio} no escribió nadie.`, `${inicio} no le escribió nadie a Camilo.`, `${inicio} no hubo mensajes nuevos. En el historial importado hay 2 personas que escribieron.`];
  const abiertas = (inicio: string) => [`${inicio} no ha escrito nadie.`, `${inicio} no le ha escrito nadie a Camilo.`, `${inicio} no hay mensajes nuevos. En el historial importado hay 2 personas que escribieron.`];

  it.each([
    [{ kind: 'YESTERDAY' }, 'Ayer'],
    [{ kind: 'LAST_WEEK' }, 'La semana pasada'],
    [{ kind: 'LAST_MONTH' }, 'El mes pasado'],
    [{ kind: 'RANGE', from: '2026-12-01', to: '2026-12-10' }, 'Del 1 al 10 de diciembre'],
    [{ kind: 'RANGE', from: '2026-12-14', to: '2026-12-14' }, 'El 14 de diciembre'],
  ] as const)('cerrado: %o', (period, inicio) => {
    expect(tres(period)).toEqual(cerradas(inicio));
  });

  it.each([
    [{ kind: 'TODAY' }, 'Hoy'],
    [{ kind: 'THIS_WEEK' }, 'Esta semana'],
    [{ kind: 'THIS_MONTH' }, 'Este mes'],
    [{ kind: 'LAST_N_DAYS', days: 7 }, 'En los últimos 7 días'],
    [{ kind: 'RANGE', from: '2026-12-01', to: '2026-12-15' }, 'Del 1 al 15 de diciembre'],
    [{ kind: 'RANGE', from: '2026-12-10', to: '2026-12-25' }, 'Del 10 al 15 de diciembre'],
    [{ kind: 'RANGE', from: '2026-12-15', to: '2026-12-01' }, 'Del 1 al 15 de diciembre'],
  ] as const)('abierto: %o', (period, inicio) => {
    expect(tres(period)).toEqual(abiertas(inicio));
  });

  it('«hoy» es el de la zona de la cuenta, no el de la máquina ni el de UTC', () => {
    const hasta = (to: string) => ({ kind: 'RANGE' as const, from: '2026-12-01', to });
    // En Auckland ya es 16: lo que acabó el 15 fue ayer.
    const auckland = { timezone: 'Pacific/Auckland' };
    expect(tres(hasta('2026-12-15'), auckland)).toEqual(cerradas('Del 1 al 15 de diciembre'));
    expect(tres(hasta('2026-12-16'), auckland)).toEqual(abiertas('Del 1 al 16 de diciembre'));
    // En UTC ya es 16, pero en Bogotá todavía es 15.
    const deNoche = { ahora: new Date('2026-12-16T03:00:00Z') };
    expect(tres(hasta('2026-12-15'), deNoche)).toEqual(abiertas('Del 1 al 15 de diciembre'));
    expect(tres(hasta('2026-12-14'), deNoche)).toEqual(cerradas('Del 1 al 14 de diciembre'));
  });

  it('con canal, etiqueta y responsable', () => {
    const q: ConsultaResuelta = { type: 'CONVERSATIONS', period: { kind: 'YESTERDAY' } };
    const nombres = { asesor: 'Camilo', canal: 'INSTAGRAM' as const, etiqueta: 'VIP' };
    expect(conv(q, { actividad: nada }, { nombres }).sentence).toBe('Ayer no le escribió nadie a Camilo por Instagram con la etiqueta «VIP».');
    expect(conv(q, { actividad: historial }, { nombres }).sentence).toBe('Ayer no hubo mensajes nuevos en los chats de Camilo por Instagram con la etiqueta «VIP». En su historial importado hay 2 personas que escribieron por Instagram con la etiqueta «VIP».');
    expect(conv(q, { actividad: nada }, { nombres: { canal: 'INSTAGRAM' } }).sentence).toBe('Ayer no escribió nadie por Instagram.');
  });

  it('con mensajes, la frase no cambia', () => {
    expect(conv({ type: 'CONVERSATIONS', period: { kind: 'YESTERDAY' } }).sentence).toBe('Ayer te escribieron 8 personas y 3 siguen sin respuesta.');
  });
});

describe('periodo cerrado en un mes y un día de una sola cifra', () => {
  it('lo que termina más adelante sigue abierto', () => {
    const marzo = { ahora: new Date('2026-03-05T17:00:00Z') };
    const frase = (to: string) => conv({ type: 'CONVERSATIONS', period: { kind: 'RANGE', from: '2026-03-01', to } }, { actividad: actividad({ wrote: 0, unanswered: 0 }) }, marzo).sentence;
    expect(frase('2026-03-20')).toBe('Del 1 al 5 de marzo no ha escrito nadie.');
    expect(frase('2026-03-04')).toBe('Del 1 al 4 de marzo no escribió nadie.');
  });
});

describe('un rango que termina en el futuro se nombra hasta hoy', () => {
  const rango = (from: string, to: string) => ({ kind: 'RANGE' as const, from, to });
  const pedir = (from: string, to: string, extra: Partial<Contexto> = {}) => conv({ type: 'CONVERSATIONS', period: rango(from, to) }, {}, extra);
  const nombre = (r: { sentence: string; periodLabel?: string }) => [r.sentence.split(' te ')[0], r.periodLabel];

  it('frase y etiqueta llegan hasta hoy', () => {
    const r = pedir('2026-12-10', '2026-12-25');
    expect(r.sentence).toBe('Del 10 al 15 de diciembre te escribieron 8 personas y 3 siguen sin respuesta.');
    expect(r.periodLabel).toBe('del jueves 10 al martes 15 de diciembre');
    expect(nombre(pedir('2026-12-25', '2026-12-10'))).toEqual(['Del 10 al 15 de diciembre', 'del jueves 10 al martes 15 de diciembre']);
  });

  it('también el informe sin datos', () => {
    const r = respuestaDeInforme(ctx({ type: 'REPORT', period: rango('2026-12-10', '2026-12-25') }), { currency: 'COP', kpis: sinKpis, funnel: [] });
    expect(r.sentence).toBe('No hay datos en el informe del 10 al 15 de diciembre.');
    expect(r.periodLabel).toBe('del jueves 10 al martes 15 de diciembre');
  });

  it('si empieza hoy, es un solo día', () => {
    expect(nombre(pedir('2026-12-15', '2026-12-25'))).toEqual(['El 15 de diciembre', 'el martes 15 de diciembre']);
  });

  it('«hoy» es el de la zona de la cuenta: en Auckland ya es 16', () => {
    const auckland = { timezone: 'Pacific/Auckland' };
    expect(nombre(pedir('2026-12-10', '2026-12-25', auckland))).toEqual(['Del 10 al 16 de diciembre', 'del jueves 10 al miércoles 16 de diciembre']);
    expect(nombre(pedir('2026-12-16', '2026-12-25', auckland))).toEqual(['El 16 de diciembre', 'el miércoles 16 de diciembre']);
  });

  it('entero en el futuro, como se pidió', () => {
    expect(nombre(pedir('2026-12-16', '2026-12-25'))).toEqual(['Del 16 al 25 de diciembre', 'del miércoles 16 al viernes 25 de diciembre']);
  });

  it('la etiqueta sale del rango recibido; sin «ahora», tal cual', () => {
    const datos = { from: new Date('2026-12-10T05:00:00Z'), to: new Date('2026-12-15T20:00:00Z') };
    expect(etiquetaDelPeriodo(rango('2026-12-10', '2026-12-25'), datos, 'America/Bogota')).toBe('del jueves 10 al martes 15 de diciembre');
    expect(etiquetaDelPeriodo(rango('2026-12-10', '2026-12-25'), datos, 'America/Bogota', AHORA)).toBe('del jueves 10 al martes 15 de diciembre');
  });

  it('más de 366 días (no debería llegar aquí) se nombra como se pidió, sin etiqueta', () => {
    const r = pedir('2024-01-01', '2026-12-10');
    expect(nombre(r)).toEqual(['Del 1 de enero de 2024 al 10 de diciembre de 2026', undefined]);
  });
});

describe('las fechas pedidas en el futuro no se corren con la zona', () => {
  it('en Kiritimati, 14 horas por delante de UTC', () => {
    const r = conv({ type: 'CONVERSATIONS', period: { kind: 'RANGE', from: '2026-12-20', to: '2026-12-25' } }, { actividad: actividad({ wrote: 0, unanswered: 0 }) }, { timezone: 'Pacific/Kiritimati' });
    expect(r.sentence).toBe('Del 20 al 25 de diciembre no ha escrito nadie.');
    expect(r.periodLabel).toBe('del domingo 20 al viernes 25 de diciembre');
  });
});

describe('justo a medianoche el rango que empieza hoy está vacío', () => {
  // La etiqueta de «hoy» solo mira el primer día; quien mira los dos extremos es la semana, el mes o el rango.
  it.each([
    ['la semana, un lunes', { kind: 'THIS_WEEK' }, 'America/Bogota', '2026-12-14T05:00:00Z', 'el lunes 14 de diciembre'],
    ['el mes, el día 1', { kind: 'THIS_MONTH' }, 'America/Bogota', '2026-12-01T05:00:00Z', 'el martes 1 de diciembre'],
    ['un rango que empieza hoy', { kind: 'RANGE', from: '2026-12-15', to: '2026-12-25' }, 'America/Bogota', '2026-12-15T05:00:00Z', 'el martes 15 de diciembre'],
    ['la semana, en otra zona', { kind: 'THIS_WEEK' }, 'Europe/Madrid', '2026-12-13T23:00:00Z', 'el lunes 14 de diciembre'],
  ] as const)('%s: se nombra con el día que empieza, no con el anterior', (_caso, period, timezone, medianoche, etiqueta) => {
    const ahora = new Date(medianoche);
    expect(etiquetaDelPeriodo(period, { from: ahora, to: ahora }, timezone, ahora)).toBe(etiqueta);
    expect(conv({ type: 'CONVERSATIONS', period }, {}, { ahora, timezone }).periodLabel).toBe(etiqueta);
  });
});
