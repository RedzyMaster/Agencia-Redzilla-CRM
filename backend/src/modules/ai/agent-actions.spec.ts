import { aparece } from './ai-actions.service.js';
import { schemaDelTurno } from './agent.prompts.js';
import { activasDe, aInstante, describir, momentoDeAcciones, seccionDeAcciones } from './agent-actions.js';

const ctx = { activas: activasDe(['STAGE']), zona: 'America/Bogota', ahora: new Date('2027-01-05T15:00:00Z'), embudo: { opportunityId: 'o', actual: { id: '1', name: 'Nuevo' }, etapas: [{ id: '1', name: 'Nuevo' }, { id: '2', name: 'Cotizado' }] } };

describe('acciones del agente', () => {
  it('la fecha que da el modelo es la hora del negocio', () => {
    expect(aInstante('2027-01-06T09:00', 'America/Bogota')?.toISOString()).toBe('2027-01-06T14:00:00.000Z');
    expect(aInstante('2027-01-06T09:00', 'Europe/Madrid')?.toISOString()).toBe('2027-01-06T08:00:00.000Z');
    expect(aInstante('2027-01-06T09:00', 'Zona/Mala')?.toISOString()).toBe('2027-01-06T14:00:00.000Z');
    expect(aInstante('mañana', 'America/Bogota')).toBeNull();
    expect(aInstante('2027-13-06T09:00', 'America/Bogota')).toBeNull();
  });

  it('solo cuenta las acciones conocidas', () => {
    expect(activasDe(['DATA', 'COBRAR'])).toEqual(['DATA']);
    expect(activasDe(null)).toEqual([]);
  });

  it('las instrucciones solo nombran lo encendido', () => {
    const texto = seccionDeAcciones(ctx).join('\n');
    expect(texto).toContain('Nuevo · Cotizado');
    expect(texto).not.toContain('`reminder`');
    expect(seccionDeAcciones({ ...ctx, activas: [] })).toEqual([]);
    expect(momentoDeAcciones(ctx)).toEqual(['Fecha y hora del negocio: 2027-01-05T10:00', 'Etapa actual en el embudo: Nuevo']);
  });

  it('un dato cuenta solo si el cliente lo escribió entero', () => {
    expect(aparece('Cali', 'soy de cali.')).toBe(true);
    expect(aparece('Cali', 'quiero calidad')).toBe(false);
    expect(aparece('ana@x.co', 'Mi correo es ana@x.co. Gracias')).toBe(true);
    expect(aparece('ana@x.co', 'mariana@x.co')).toBe(false);
    expect(aparece('ana@x.co', 'ana@x.co.uk')).toBe(false);
  });

  it('un `actions` mal formado no tumba la respuesta', () => {
    const turno = { reply: 'Claro', handoff: false, handoffReason: null, summary: '', score: 0, qualification: [], tags: [], nextAction: null };
    for (const actions of [[], '', { reminder: {} }]) expect(schemaDelTurno(true).parse({ ...turno, actions })).toMatchObject({ reply: 'Claro', actions: null });
  });

  it('dice en palabras lo que hizo o haría', () => {
    expect(describir({ tipo: 'REMINDER', titulo: 'Llamar', cuando: '2027-01-06T14:00:00.000Z', zona: 'America/Bogota' }, false)).toBe('Crear un recordatorio para el 2027-01-06 a las 09:00: Llamar');
    expect(describir({ tipo: 'DATA', campo: 'city', valor: 'Cali' }, true)).toBe('Anotó la ciudad: Cali');
  });
});
