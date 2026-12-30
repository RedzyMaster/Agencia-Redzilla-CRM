import { PlatformAiKeysService } from './platform-ai-keys.service.js';
import { AiGatewayService } from './ai-gateway.service.js';
import { platformKeyStore, platformModelStore } from './providers/platform-key-store.js';

const LLAVE = 'llave-secreta-de-gemini';

function montar(responde = true) {
  const prisma = {
    platformAiModel: { upsert: vi.fn(async () => ({})) },
    platformAiKeyChange: { create: vi.fn(async () => ({})) },
  };
  const gateway = { probe: vi.fn(async () => (responde ? { ok: true, ms: 1 } : { ok: false, ms: 1, error: `no existe (${LLAVE})` })) };
  const service = new PlatformAiKeysService(prisma as never, {} as never, gateway as never, [] as never);
  return { service, prisma, gateway };
}

describe('Modelo de la IA de arranque', () => {
  beforeEach(() => {
    platformKeyStore.replaceAll([{ provider: 'gemini', slot: 'PRIMARY', key: LLAVE }]);
    platformModelStore.clear();
  });
  afterAll(() => {
    platformKeyStore.replaceAll([]);
    platformModelStore.clear();
  });

  it('se prueba con la llave puesta antes de guardarlo', async () => {
    const { service, gateway } = montar();
    await service.setModel('gemini', 'gemini-3.8-flash', 'u1');
    expect(gateway.probe).toHaveBeenCalledWith('gemini', 'gemini-3.8-flash', LLAVE);
    expect(platformModelStore.get('gemini')).toBe('gemini-3.8-flash');
  });

  it('si no responde no se guarda y el error no lleva la llave', async () => {
    const { service, prisma } = montar(false);
    const error = (await service.setModel('gemini', 'gemini-3.8-flash', 'u1').catch((e: Error) => e)) as Error;
    expect(error.message).toContain('no se cambió');
    expect(error.message).not.toContain(LLAVE);
    expect(prisma.platformAiModel.upsert).not.toHaveBeenCalled();
    expect(platformModelStore.has('gemini')).toBe(false);
  });

  it('sin llave en el panel prueba con la del servidor, y sin ninguna guarda sin probar', async () => {
    platformKeyStore.replaceAll([]);
    const prisma = { platformAiModel: { upsert: vi.fn(async () => ({})) }, platformAiKeyChange: { create: vi.fn(async () => ({})) } };
    const gateway = { probe: vi.fn(async () => ({ ok: false, ms: 1, error: 'no existe' })) };
    const conServidor = new PlatformAiKeysService(prisma as never, {} as never, gateway as never, [{ name: 'gemini', serverKey: () => 'del-servidor' }] as never);
    await expect(conServidor.setModel('gemini', 'gemini-3.8-flash', 'u1')).rejects.toThrow('no se cambió');
    expect(prisma.platformAiModel.upsert).not.toHaveBeenCalled();
    const sinLlave = new PlatformAiKeysService(prisma as never, {} as never, gateway as never, [] as never);
    await sinLlave.setModel('gemini', 'gemini-3.8-flash', 'u1');
    expect(gateway.probe).toHaveBeenCalledTimes(1);
    expect(platformModelStore.get('gemini')).toBe('gemini-3.8-flash');
  });

  it('lo elegido se guarda también al cambiar de nuevo y vuelve tras reiniciar', async () => {
    const { service, prisma } = montar();
    await service.setModel('gemini', 'gemini-3.8-flash', 'u1');
    const data = { model: 'gemini-3.8-flash', updatedById: 'u1' };
    expect(prisma.platformAiModel.upsert).toHaveBeenCalledWith({ where: { provider: 'gemini' }, create: { provider: 'gemini', ...data }, update: data });
    expect(prisma.platformAiKeyChange.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: 'MODEL', slot: 'gemini-3.8-flash', userId: 'u1' }) });
    platformModelStore.clear();
    platformModelStore.set('groq', 'uno-viejo');
    const guardado = { platformAiKey: { findMany: async () => [] }, platformAiModel: { findMany: async () => [{ provider: 'gemini', model: 'gemini-3.8-flash' }] } };
    await new PlatformAiKeysService(guardado as never, {} as never, {} as never, [] as never).reload();
    expect([...platformModelStore]).toEqual([['gemini', 'gemini-3.8-flash']]);
  });

  it('«Probar» la llave usa el modelo elegido', async () => {
    platformModelStore.set('gemini', 'gemini-3.8-flash');
    const prisma = {
      platformAiKey: { findUnique: async () => ({ keyEnc: 'cifrada' }), update: async () => ({}) },
      platformAiKeyChange: { create: async () => ({}) },
    };
    const gateway = { probe: vi.fn(async () => ({ ok: true, ms: 1 })) };
    await new PlatformAiKeysService(prisma as never, { decrypt: () => LLAVE } as never, gateway as never, [] as never).testKey('gemini', 'PRIMARY', 'u1');
    expect(gateway.probe).toHaveBeenCalledWith('gemini', 'gemini-3.8-flash', LLAVE);
  });

  it('la cadena de arranque usa el elegido', async () => {
    platformModelStore.set('gemini', 'gemini-3.8-flash');
    const prisma = { aiProviderStep: { findMany: async () => [] } };
    const providers = new Map([['gemini', { hasPlatformKey: () => true }], ['groq', { hasPlatformKey: () => true }]]);
    const gateway = Object.assign(Object.create(AiGatewayService.prototype), { prisma, providers }) as AiGatewayService;
    expect((await gateway.resolveChain('a1')).map((s) => s.model)).toEqual(['openai/gpt-oss-120b', 'gemini-3.8-flash']);
  });
});
