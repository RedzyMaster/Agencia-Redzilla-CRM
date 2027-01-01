import { Injectable } from '@nestjs/common';
import OpenAI, { toFile } from 'openai';
import { AiProviderError } from './ai-provider.js';
import { PEDIDO, PEDIDO_COMPLETO, SOLO_LEER, type ArchivoParaLeer } from './gemini-reader.js';

/** Las notas de voz se transcriben con un modelo de audio: los de chat no las reciben. */
const MODELO_DE_AUDIO = 'gpt-4o-mini-transcribe';
/** No todos los modelos que contestan admiten un PDF adjunto: los documentos van siempre con uno que sí. */
const MODELO_DE_PDF = 'gpt-4o-mini';
/** Con qué modelo lee OpenAI cada clase de archivo. */
export const modeloQueLee = (kind: ArchivoParaLeer['kind'], elegido: string) => (kind === 'audio' ? MODELO_DE_AUDIO : kind === 'document' ? MODELO_DE_PDF : elegido);
const EXTENSION: Record<string, string> = { 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/m4a': 'm4a' };

/** El video no lo admite, ni algunos formatos de audio (AAC). */
export const openaiLee = ({ kind, mimeType }: Pick<ArchivoParaLeer, 'kind' | 'mimeType'>) => kind !== 'video' && (kind !== 'audio' || !!EXTENSION[mimeType]);

/** Lee un audio, una imagen o un PDF con OpenAI. El video no lo admite: ese solo lo lee Gemini. */
@Injectable()
export class OpenAiReader {
  async read(input: ArchivoParaLeer & { model: string; apiKey?: string }) {
    if (!input.apiKey) throw new AiProviderError('No hay llave configurada para openai', 'openai', false);
    const { kind, mimeType, data } = input;
    if (!openaiLee(input)) throw new AiProviderError('openai no lee este formato', 'openai');
    const client = new OpenAI({ apiKey: input.apiKey, maxRetries: 0, timeout: 60_000 });
    try {
      if (kind === 'audio') {
        const file = await toFile(data, `audio.${EXTENSION[mimeType]}`, { type: mimeType });
        const res = await client.audio.transcriptions.create({ file, model: MODELO_DE_AUDIO, response_format: 'json' });
        const usage = res.usage as { input_tokens?: number; output_tokens?: number } | undefined;
        return this.leido(res.text, MODELO_DE_AUDIO, usage?.input_tokens, usage?.output_tokens);
      }
      const url = `data:${mimeType};base64,${Buffer.from(data).toString('base64')}`;
      const model = modeloQueLee(kind, input.model);
      const res = await client.chat.completions.create({
        model,
        store: false,
        max_completion_tokens: input.completo ? 8000 : 4000,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: `${(input.completo ? PEDIDO_COMPLETO : PEDIDO)[kind]} ${SOLO_LEER}` },
              kind === 'image' ? { type: 'image_url', image_url: { url } } : { type: 'file', file: { filename: 'documento.pdf', file_data: url } },
            ],
          },
        ],
      });
      return this.leido(res.choices[0]?.message?.content, model, res.usage?.prompt_tokens, res.usage?.completion_tokens);
    } catch (err) {
      if (err instanceof AiProviderError) throw err;
      // Sin el detalle: puede citar el contenido del archivo.
      throw new AiProviderError(err instanceof OpenAI.APIError && err.status ? `openai respondió ${err.status}` : 'openai no respondió', 'openai');
    }
  }

  private leido(texto: string | null | undefined, model: string, inputTokens = 0, outputTokens = 0) {
    const text = (texto ?? '').trim();
    if (!text) throw new AiProviderError('openai respondió vacío', 'openai');
    return { text, model, inputTokens, outputTokens, cachedTokens: 0 };
  }
}
