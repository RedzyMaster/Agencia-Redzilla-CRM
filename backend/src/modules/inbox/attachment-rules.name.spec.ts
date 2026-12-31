import { describe, expect, it } from 'vitest';
import { conExtension } from './attachment-rules.js';

describe('El nombre con el que sale un archivo del agente', () => {
  it.each([
    ['Lista de precios', 'application/pdf', 'Lista de precios.pdf'],
    ['Plan v2.0', 'image/png', 'Plan v2.0.png'],
    ['Catalogo.PDF', 'application/pdf', 'Catalogo.PDF'],
    ['foto.jpeg', 'image/jpeg', 'foto.jpeg'],
  ])('%s (%s) sale como %s', (nombre, tipo, sale) => {
    expect(conExtension(nombre, tipo)).toBe(sale);
  });
});
