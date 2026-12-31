import { describe, expect, it } from 'vitest';
import { buscarPersona } from './buscar-persona.js';

const equipo = [
  { userId: 'f', name: 'Fernando Martínez Gómez' },
  { userId: 'l', name: 'Laura Martínez' },
  { userId: 'c', name: 'Camila Rojas' },
  { userId: 'a', name: 'Ana' },
  { userId: 'am', name: 'Ana María López' },
];

describe('A quién se refiere un nombre', () => {
  it.each([
    ['Fernando Martínez Gómez', 'f'],
    ['fer martines', 'f'],
    ['Fernando', 'f'],
    ['camila rojas', 'c'],
    ['Camil', 'c'],
    ['Ana', 'a'], // el nombre completo exacto gana
    ['ana maria', 'am'],
  ])('«%s» es una sola persona', (dicho, userId) => {
    expect(buscarPersona(dicho, equipo)?.userId).toBe(userId);
  });

  it.each(['Martínez', 'Pedro', 'Fernando Rojas', '', 'de', 'la asesora'])('«%s» no se adivina', (dicho) => {
    expect(buscarPersona(dicho, equipo)).toBeNull();
  });
});
