import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { WhatsAppCloudAdapter } from './whatsapp-cloud.adapter.js';

describe('WhatsApp · «escribiendo…»', () => {
  beforeAll(() => {
    vi.stubEnv('DATABASE_URL', 'postgresql://x:x@localhost:5433/x');
    vi.stubEnv('JWT_ACCESS_SECRET', 'a'.repeat(32));
    vi.stubEnv('JWT_REFRESH_SECRET', 'b'.repeat(32));
    vi.stubEnv('ENCRYPTION_KEY', Buffer.alloc(32, 1).toString('base64'));
  });
  afterAll(() => vi.unstubAllEnvs());
  afterEach(() => vi.unstubAllGlobals());

  const canal = { externalId: '123', credentials: 'cifrado' } as never;
  const adapter = new WhatsAppCloudAdapter({ decrypt: () => JSON.stringify({ accessToken: 'token-secreto' }) } as never);

  it('marca visto el mensaje del cliente y pide el indicador', async () => {
    const llamada = vi.fn(async () => new Response('{"success":true}'));
    vi.stubGlobal('fetch', llamada);
    await adapter.typing(canal, 'wamid.1');
    const [url, opciones] = llamada.mock.calls[0] as unknown as [string, { body: string }];
    expect(url).toMatch(/\/123\/messages$/);
    expect(JSON.parse(opciones.body)).toEqual({ messaging_product: 'whatsapp', status: 'read', message_id: 'wamid.1', typing_indicator: { type: 'text' } });
  });

  it('si Meta no lo acepta lo dice, sin mostrar el token', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 400 })));
    await expect(adapter.typing(canal, 'wamid.1')).rejects.toThrow(/HTTP 400/);
    await expect(adapter.typing(canal, 'wamid.1')).rejects.not.toThrow(/token-secreto/);
  });

  it('sin token no llama a nadie', async () => {
    const llamada = vi.fn();
    vi.stubGlobal('fetch', llamada);
    await adapter.typing({ externalId: '123', credentials: null } as never, 'wamid.1');
    expect(llamada).not.toHaveBeenCalled();
  });
});
