import 'reflect-metadata';
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { UploadGate } from '../inbox/upload-gate.js';
import { AiController } from './ai.controller.js';

const archivo = () => Object.assign(Readable.from([Buffer.from('x')]), { headers: {} }) as never;

describe('AiController — archivos del chat de prueba', () => {
  it('una prueba que tarda no ocupa los turnos de subida de los chats reales', async () => {
    const subidas = new UploadGate(1);
    const colgada = { previewFile: () => new Promise(() => {}) };
    // El último argumento imita la bandeja: si la prueba usara su compuerta, el envío real de abajo fallaría.
    const args = [colgada, {}, {}, {}, {}, {}, {}, { subidas }] as unknown as ConstructorParameters<typeof AiController>;
    const controller = new AiController(...args);
    void controller.previewFile('a1', archivo(), 'image/png');
    await expect(subidas.limit(async () => 'enviado')).resolves.toBe('enviado');
  });
});
