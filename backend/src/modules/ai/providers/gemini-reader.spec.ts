import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiReader } from './gemini-reader.js';

const archivo = { kind: 'audio' as const, mimeType: 'audio/ogg', data: new TextEncoder().encode('hola'), model: 'gemini-3.6-flash', apiKey: 'k' };
const responde = (body: unknown, status = 200) => {
  const f = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', f);
  return f;
};

describe('Lector de Gemini', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('envía el archivo en base64 sin pedir que se guarde, y devuelve el texto y lo consumido', async () => {
    const f = responde({
      steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text: ' ¿Precio? ' }] }],
      usage: { total_input_tokens: 7, total_output_tokens: 3, total_thought_tokens: 2 },
    });
    expect(await new GeminiReader().read(archivo)).toEqual({ text: '¿Precio?', inputTokens: 7, outputTokens: 5, cachedTokens: 0 });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('k');
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ model: 'gemini-3.6-flash', store: false });
    expect(body.input[1]).toEqual({ type: 'audio', data: Buffer.from('hola').toString('base64'), mime_type: 'audio/ogg' });
  });

  it('para aprender pide todo el contenido, sin resumir, y admite una respuesta más larga', async () => {
    const f = responde({ steps: [{ type: 'model_output', content: [{ type: 'text', text: 'x' }] }] });
    await new GeminiReader().read({ ...archivo, kind: 'document', mimeType: 'application/pdf', completo: true });
    await new GeminiReader().read({ ...archivo, kind: 'document', mimeType: 'application/pdf' });
    const [todo, resumen] = (f.mock.calls as unknown as [string, RequestInit][]).map((c) => JSON.parse(c[1].body as string));
    expect(todo.input[0].text).toContain('sin resumir');
    expect(todo.generation_config.max_output_tokens).toBe(8000);
    expect(resumen.input[0].text).toContain('Resume');
    expect(resumen.generation_config.max_output_tokens).toBe(4000);
  });

  it.each([
    ['un error del servicio', { error: { message: 'detalle con datos' } }, 429, /respondió 429/],
    ['una respuesta vacía', { steps: [] }, 200, /vacío/],
  ])('falla ante %s sin copiar su contenido', async (_caso, body, status, mensaje) => {
    responde(body, status);
    await expect(new GeminiReader().read(archivo)).rejects.toThrow(mensaje);
  });
});
