import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CHAIN } from '../ai-gateway.service.js';
import { TEST_MODEL } from '../platform-ai-keys.service.js';
import { SUGGESTED_MODELS } from './ai-provider.js';
import { GeminiProvider, GroqProvider, OpenRouterProvider } from './openai-compatible.provider.js';

const create = vi.hoisted(() => vi.fn());
vi.mock('openai', () => ({
  default: class {
    chat = { completions: { create } };
  },
}));

/** Modelos que el proveedor ya apagó: pedirlos da 404 y la cuenta se queda sin respuesta. */
const RETIRADOS = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'gemini-2.0-flash', 'gemini-2.5-flash'];

describe('modelos de la IA de arranque', () => {
  it('ni la cadena, ni el botón «Probar», ni las sugerencias piden un modelo retirado', () => {
    const usados = [...DEFAULT_CHAIN.map((d) => d.model), ...Object.values(TEST_MODEL), ...Object.values(SUGGESTED_MODELS).flat()];
    expect(usados.filter((m) => RETIRADOS.includes(m!))).toEqual([]);
  });

  it('responde con los reemplazos que indica cada proveedor', () => {
    expect(DEFAULT_CHAIN.slice(0, 2)).toEqual([
      { provider: 'groq', model: 'openai/gpt-oss-120b' },
      { provider: 'gemini', model: 'gemini-3.6-flash' },
    ]);
    expect(TEST_MODEL.groq).toBe('openai/gpt-oss-20b');
    expect(TEST_MODEL.gemini).toBe('gemini-3.6-flash');
  });
});

describe('modelos que razonan antes de responder', () => {
  const llamar = (p: GroqProvider | GeminiProvider | OpenRouterProvider, model: string) =>
    p.call({ model, apiKey: 'llave-de-prueba', system: 's', messages: [], maxTokens: 600, task: 'LAB' });

  beforeEach(() => {
    create.mockReset();
    create.mockResolvedValue({ choices: [{ message: { content: 'OK' } }] });
  });

  // Lo que el modelo «piensa» gasta del mismo tope de la respuesta: sin pedirle poco, puede llegar vacía.
  it.each([
    ['Groq', new GroqProvider(), 'openai/gpt-oss-120b'],
    ['Gemini', new GeminiProvider(), 'gemini-3.6-flash'],
  ])('%s: pide razonar poco', async (_n, proveedor, model) => {
    await llamar(proveedor, model);
    expect(create.mock.calls[0][0]).toMatchObject({ reasoning_effort: 'low', max_tokens: 600 });
  });

  it.each([
    ['Groq con otro modelo', new GroqProvider(), 'qwen/qwen3.8-27b'],
    ['OpenRouter', new OpenRouterProvider(), 'openai/gpt-oss-120b'],
  ])('%s: no manda ese parámetro', async (_n, proveedor, model) => {
    await llamar(proveedor, model);
    expect(create.mock.calls[0][0]).not.toHaveProperty('reasoning_effort');
  });
});

describe('respuesta vacía', () => {
  const pedir = (task: string) =>
    new GroqProvider().call({ model: 'openai/gpt-oss-120b', apiKey: 'llave-de-prueba', system: 's', messages: [], maxTokens: 600, task });

  beforeEach(() => {
    create.mockReset();
    create.mockResolvedValue({ choices: [{ message: { content: '' }, finish_reason: 'length' }] });
  });

  it('es un fallo: así responde el siguiente proveedor y no se guarda un texto en blanco', async () => {
    await expect(pedir('SUMMARY')).rejects.toThrow('respondió vacío');
  });

  it('en «Probar» no lo es: con 16 palabras de tope basta con que la llave y el modelo contesten', async () => {
    await expect(pedir('LAB')).resolves.toMatchObject({ text: '' });
  });
});
