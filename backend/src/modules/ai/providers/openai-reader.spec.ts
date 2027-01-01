import { afterEach, describe, expect, it, vi } from 'vitest';
import { OpenAiReader } from './openai-reader.js';

const base = { data: new TextEncoder().encode('hola'), model: 'gpt-4o-mini', apiKey: 'k' };
const responde = (body: unknown, status = 200) => {
  const f = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', f);
  return f;
};
const chat = (content: string) => ({ choices: [{ message: { content } }], usage: { prompt_tokens: 7, completion_tokens: 3 } });
const pedido = async (f: ReturnType<typeof responde>) => {
  // La librería hace antes una llamada de comprobación al enviar archivos: la que cuenta es la última.
  const [url, init] = f.mock.calls.at(-1)!;
  return { url: String(url), body: init.body as unknown };
};

describe('Lector de OpenAI', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('una foto va como imagen, sin guardarse, y devuelve el texto y lo consumido', async () => {
    const f = responde(chat(' Un comprobante '));
    expect(await new OpenAiReader().read({ ...base, kind: 'image', mimeType: 'image/png' })).toEqual({ text: 'Un comprobante', model: 'gpt-4o-mini', inputTokens: 7, outputTokens: 3, cachedTokens: 0 });
    const { url, body } = await pedido(f);
    expect(url).toContain('/chat/completions');
    const b = JSON.parse(body as string);
    expect(b).toMatchObject({ model: 'gpt-4o-mini', store: false, max_completion_tokens: 4000 });
    expect(b.messages[0].content[1]).toEqual({ type: 'image_url', image_url: { url: `data:image/png;base64,${Buffer.from('hola').toString('base64')}` } });
  });

  it('un PDF va como archivo; para aprender pide todo el contenido', async () => {
    const f = responde(chat('x'));
    await new OpenAiReader().read({ ...base, kind: 'document', mimeType: 'application/pdf', completo: true });
    const b = JSON.parse((await pedido(f)).body as string);
    expect(b.messages[0].content[0].text).toContain('sin resumir');
    expect(b.messages[0].content[1]).toMatchObject({ type: 'file', file: { filename: 'documento.pdf' } });
    expect(b.max_completion_tokens).toBe(8000);
  });

  it('una nota de voz se transcribe con el modelo de audio', async () => {
    const f = responde({ text: '¿Precio?', usage: { input_tokens: 40, output_tokens: 4 } });
    expect(await new OpenAiReader().read({ ...base, kind: 'audio', mimeType: 'audio/ogg' })).toEqual({ text: '¿Precio?', model: 'gpt-4o-mini-transcribe', inputTokens: 40, outputTokens: 4, cachedTokens: 0 });
    const { url, body } = await pedido(f);
    expect(url).toContain('/audio/transcriptions');
    const archivo = (body as FormData).get('file') as File;
    expect(archivo.name).toBe('audio.ogg');
  });

  it.each([
    ['un video', { kind: 'video' as const, mimeType: 'video/mp4' }],
    ['un audio en un formato que no admite', { kind: 'audio' as const, mimeType: 'audio/aac' }],
  ])('no intenta %s', async (_caso, archivo) => {
    const f = responde(chat('x'));
    await expect(new OpenAiReader().read({ ...base, ...archivo })).rejects.toThrow(/no lee/);
    expect(f).not.toHaveBeenCalled();
  });

  it.each([
    ['un error del servicio', { error: { message: 'detalle con datos' } }, 400, /respondió 400/],
    ['una respuesta vacía', chat(''), 200, /vacío/],
  ])('falla ante %s sin copiar su contenido', async (_caso, body, status, mensaje) => {
    responde(body, status);
    const error = await new OpenAiReader().read({ ...base, kind: 'image', mimeType: 'image/png' }).catch((e: Error) => e);
    expect((error as Error).message).toMatch(mensaje);
    expect((error as Error).message).not.toContain('detalle con datos');
  });
});
