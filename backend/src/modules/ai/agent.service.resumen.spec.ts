import { describe, expect, it } from 'vitest';
import { INSTRUCCION_DEL_RESUMEN } from './agent.service.js';

describe('instrucción del resumen', () => {
  it('pide los renglones que la ficha del chat sabe mostrar, en texto plano', () => {
    for (const titulo of ['Cliente:', 'Necesidad:', 'Datos:', 'Objeciones:', 'Siguiente paso:']) expect(INSTRUCCION_DEL_RESUMEN).toMatch(new RegExp(`^${titulo}`, 'm'));
    expect(INSTRUCCION_DEL_RESUMEN).toContain('sin asteriscos');
  });
});
