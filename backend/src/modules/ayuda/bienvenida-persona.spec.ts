import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { PERSONA_PROPIA } from '../../common/decorators/auth.decorators.js';
import { AyudaController } from './ayuda.controller.js';

/** X3 · La bienvenida y el tour las llama también el shell del administrador: su token no debe recibir 403 ahí. */
describe('rutas de la persona en Ayuda', () => {
  it('bienvenida/vista y tour/visto están marcadas como de la persona', () => {
    expect(Reflect.getMetadata(PERSONA_PROPIA, AyudaController.prototype.bienvenidaVista)).toBe(true);
    expect(Reflect.getMetadata(PERSONA_PROPIA, AyudaController.prototype.tourVisto)).toBe(true);
  });
});
