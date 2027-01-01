import { buildAgentSystem } from './agent.prompts.js';
import { SECCION_NATURAL } from './conversacion-natural.js';

/** Los datos a averiguar son algo que interesa saber, no un guion que se pega en cada respuesta. */
describe('Preguntas al cliente sin guion', () => {
  const config = { name: 'Redzy', instructions: 'Vende', tone: null, knowledgeBase: 'Plan A', qualificationCriteria: [{ key: 'ciudad', question: '¿En qué ciudad estás?' }] };
  const texto = buildAgentSystem({ config, accountName: 'Tienda', tagCatalog: [] });

  it('siguen en las instrucciones, pero sin orden obligatorio y solo cuando vienen al caso', () => {
    expect(texto).toContain('[ciudad] ¿En qué ciudad estás?');
    expect(texto).not.toContain('en este orden');
    expect(texto).toContain('solo cuando');
    expect(texto).toContain('No la pegues al final de una respuesta que ya está completa');
  });

  it('el segundo mensaje no invita a añadir una pregunta', () => {
    expect(SECCION_NATURAL.join('\n')).not.toContain('luego preguntar');
  });
});
