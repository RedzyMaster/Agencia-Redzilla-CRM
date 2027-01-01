import { describe, expect, it, vi } from 'vitest';
import { OpenAiProvider } from './openai-compatible.provider.js';

const pedido = async (model: string) => {
  const proveedor = new OpenAiProvider();
  const create = vi.fn().mockResolvedValue({ choices: [{ message: { content: 'hola' } }] });
  vi.spyOn(proveedor as unknown as { client: () => unknown }, 'client').mockReturnValue({ chat: { completions: { create } } });
  await proveedor.call({ model, system: 's', messages: [{ role: 'user', content: 'hola' }], maxTokens: 600 } as never);
  return create.mock.calls[0]![0] as Record<string, unknown>;
};

describe('Cómo se le pide la respuesta a OpenAI', () => {
  it('con el tope que admiten sus modelos nuevos', async () => {
    const p = await pedido('gpt-4o-mini');
    expect(p).toMatchObject({ max_completion_tokens: 600 });
    expect(p).not.toHaveProperty('max_tokens');
    expect(p).not.toHaveProperty('reasoning_effort');
  });

  it('a los que piensan antes de responder les pide pensar poco', async () => {
    expect(await pedido('gpt-6-luna')).toMatchObject({ reasoning_effort: 'low' });
  });
});
