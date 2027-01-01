import { describe, expect, it } from 'vitest';
import { buildAgentSystem, type PromptContext } from './agent.prompts.js';
import { asesorNombrado } from './buscar-persona.js';

const equipo = [{ userId: '1', name: 'Camilo Rojas' }, { userId: '2', name: 'Valentina Ruiz' }];
const ctx = (cambios: Partial<PromptContext> = {}): PromptContext => ({ config: { name: 'Redzy', instructions: '', tone: '', knowledgeBase: 'x', qualificationCriteria: [] }, accountName: 'Demo', tagCatalog: [], ...cambios });

describe('a quién nombró la respuesta', () => {
  it('con nombre completo, o el de pila después de «con»', () => {
    expect(asesorNombrado('Te voy a pasar con Camilo Rojas, que te ayuda.', equipo)?.userId).toBe('1');
    expect(asesorNombrado('Ya te comunico con valentina ☺️', equipo)?.userId).toBe('2');
  });

  it('también «el asesor Camilo»; con un solo nombre, un saludo no cuenta', () => {
    expect(asesorNombrado('Te atiende nuestro asesor Camilo.', equipo)?.userId).toBe('1');
    expect(asesorNombrado('Hola Camilo, ya te paso con un asesor.', [{ userId: '9', name: 'Camilo' }])).toBeNull();
    expect(asesorNombrado('Te paso con Camilo.', [{ userId: '9', name: 'Camilo' }])?.userId).toBe('9');
  });

  it('no adivina: ni un saludo al cliente, ni dos personas, ni dos con el mismo nombre', () => {
    expect(asesorNombrado('Hola Camilo, ya te paso con un asesor.', equipo)).toBeNull();
    expect(asesorNombrado('Te paso con Camilo Rojas o con Valentina Ruiz.', equipo)).toBeNull();
    expect(asesorNombrado('Te paso con Camilo.', [...equipo, { userId: '3', name: 'Camilo Díaz' }])).toBeNull();
    expect(asesorNombrado('Te paso con Camila.', equipo)).toBeNull();
  });
});

describe('las reglas fijas', () => {
  const sistema = buildAgentSystem(ctx({ sendables: [{ code: 'A1', kind: 'LOCATION', name: 'Oficina', whenToSend: 'dónde quedan' }], actions: { activas: ['STAGE', 'REMINDER', 'DATA', 'ASSIGN'], zona: 'America/Bogota', ahora: new Date(), embudo: { opportunityId: 'o', actual: null, etapas: [{ id: 'e', name: 'Propuesta' }] }, equipo } }));

  it('no afirmar lo que no está escrito, ni tomar unas gracias por una compra', () => {
    expect(sistema).toContain('no lo supongas');
    expect(sistema).toContain('las lecciones aprobadas');
    expect(sistema).toContain('Dar las gracias');
  });

  it('cada instrucción con su condición, el recordatorio sin pasar a un asesor y la ubicación aunque sepa la dirección', () => {
    expect(sistema).toContain('condición exacta');
    expect(sistema).toContain('va en esa misma respuesta');
    expect(sistema).toContain('aunque también puedas contestar con texto');
  });
});
