import { AiBudgetExceededError, AiDailyCapExceededError, AiGatewayService, AiUnavailableError, startOfDayInZone } from './ai-gateway.service.js';
import { AiProviderError, type AiProvider } from './providers/ai-provider.js';
import { platformKeyStore } from './providers/platform-key-store.js';

vi.mock('../../config/env.js', () => ({ env: () => ({ AI_PLATFORM_DAILY_CAP: 3 }) }));

interface Paso {
  provider: string;
  model: string;
  apiKey?: string | null;
  role?: 'ATENCION' | 'INTERNO';
}

/** Los proveedores con llave de la plataforma de la cadena por defecto. */
const POR_DEFECTO = ['groq', 'gemini', 'openai', 'openrouter'];

function setup(opts: { steps?: Paso[]; fails?: string[]; budget?: number | null; spent?: number; platformUsedToday?: number; withoutPlatformKey?: string[]; internal?: boolean; planCap?: number | null; timezone?: string } = {}) {
  const usage: { provider: string; model: string; isFallback: boolean; success: boolean; usesPlatformKey: boolean; countsForCap: boolean }[] = [];
  const steps = opts.steps ?? [];
  const prisma = {
    aiAgentConfig: { upsert: vi.fn().mockResolvedValue({ accountId: 'acc', monthlyBudgetUsd: opts.budget ?? null }) },
    aiProviderStep: {
      // Como la base: solo devuelve los pasos del rol pedido (los que no dicen rol son de atención al cliente).
      findMany: vi.fn().mockImplementation(async ({ where }: { where: { role?: string } }) =>
        steps.map((s, i) => ({ id: `s${i}`, position: i, apiKey: null, enabled: true, role: 'ATENCION', ...s })).filter((r) => !where.role || r.role === where.role),
      ),
    },
    aiUsage: {
      aggregate: vi.fn().mockResolvedValue({ _sum: { costUsd: opts.spent ?? 0 } }),
      count: vi.fn().mockResolvedValue(opts.platformUsedToday ?? 0),
      create: vi.fn().mockImplementation(({ data }) => (usage.push(data), Promise.resolve(data))),
    },
    account: { findUnique: vi.fn().mockResolvedValue({ plan: 'Básico', timezone: opts.timezone ?? 'America/Bogota', internalTeam: opts.internal ?? false }) },
    planAiCap: { findUnique: vi.fn().mockResolvedValue(opts.planCap == null ? null : { plan: 'Básico', dailyCap: opts.planCap }) },
    aiModelPrice: { findFirst: vi.fn().mockResolvedValue({ inputPerMTok: 1, outputPerMTok: 1, cachedPerMTok: 0 }) },
  };
  const make = (name: string): AiProvider => ({
    name,
    hasPlatformKey: () => !(opts.withoutPlatformKey ?? []).includes(name),
    call: opts.fails?.includes(name)
      ? vi.fn().mockRejectedValue(new AiProviderError('caído', name))
      : vi.fn().mockResolvedValue({ text: `hola desde ${name}`, inputTokens: 100, outputTokens: 10, cachedTokens: 0 }),
  });
  const providers = ['groq', 'gemini', 'openrouter', 'openai', 'mock', 'p1', 'p2', 'p3'].map(make);
  const by = Object.fromEntries(providers.map((p) => [p.name, p]));
  const crypto = { decrypt: (s: string) => s };
  const gateway = new AiGatewayService(prisma as never, crypto as never, providers);
  return { gateway, usage, by, prisma };
}

const req = { system: 's', messages: [{ role: 'user' as const, content: 'hola' }], maxTokens: 100 };
const ctx = { accountId: 'acc', task: 'REPLY' as const };
const cadena3: Paso[] = [
  { provider: 'p1', model: 'm1' },
  { provider: 'p2', model: 'm2' },
  { provider: 'p3', model: 'm3' },
];

describe('AiGatewayService (cadena de proveedores)', () => {
  it('usa el primer paso y registra el consumo', async () => {
    const { gateway, usage, by } = setup({ steps: cadena3 });
    const r = await gateway.run({ ...ctx, conversationId: 'c1' }, req);
    expect(r).toMatchObject({ provider: 'p1', model: 'm1', isFallback: false, chainPosition: 0 });
    expect(by.p2.call).not.toHaveBeenCalled();
    expect(usage).toEqual([expect.objectContaining({ model: 'm1', isFallback: false, success: true })]);
  });

  it('si fallan el primero y el segundo, responde el tercero y se registran los fallos', async () => {
    const { gateway, usage } = setup({ steps: cadena3, fails: ['p1', 'p2'] });
    const r = await gateway.run(ctx, req);
    expect(r).toMatchObject({ provider: 'p3', isFallback: true, chainPosition: 2, text: 'hola desde p3' });
    expect(usage.map((u) => [u.model, u.success])).toEqual([
      ['m1', false],
      ['m2', false],
      ['m3', true],
    ]);
  });

  it('un paso que falló queda en pausa unos minutos aunque no sea el principal (se salta sin llamarlo)', async () => {
    const { gateway, by } = setup({ steps: cadena3, fails: ['p1', 'p2'] });
    await gateway.run(ctx, req);
    await gateway.run(ctx, req);
    expect(by.p1.call).toHaveBeenCalledTimes(1);
    expect(by.p2.call).toHaveBeenCalledTimes(1);
    expect(by.p3.call).toHaveBeenCalledTimes(2);
  });

  it('el último paso nunca se salta por pausa: es la última oportunidad', async () => {
    const { gateway, by } = setup({ steps: cadena3, fails: ['p1', 'p2', 'p3'], withoutPlatformKey: POR_DEFECTO });
    await expect(gateway.run(ctx, req)).rejects.toBeInstanceOf(AiUnavailableError);
    await expect(gateway.run(ctx, req)).rejects.toBeInstanceOf(AiUnavailableError);
    expect(by.p3.call).toHaveBeenCalledTimes(2);
  });

  it('la pausa es por cuenta: el fallo de una cuenta no frena a otra', async () => {
    const { gateway, by, prisma } = setup({ steps: cadena3, fails: ['p1'] });
    await gateway.run(ctx, req);
    prisma.aiAgentConfig.upsert.mockResolvedValue({ accountId: 'otra', monthlyBudgetUsd: null });
    await gateway.run({ accountId: 'otra', task: 'REPLY' }, req);
    expect(by.p1.call).toHaveBeenCalledTimes(2);
  });

  it('omite los pasos apagados y respeta el orden por posición', async () => {
    const { gateway, prisma, by } = setup({ steps: cadena3 });
    prisma.aiProviderStep.findMany.mockImplementation(async (q: { where: { enabled?: boolean } }) => {
      expect(q.where.enabled).toBe(true);
      return [{ id: 'x', position: 1, provider: 'p2', model: 'm2', apiKey: null, enabled: true }];
    });
    const r = await gateway.run(ctx, req);
    expect(r.provider).toBe('p2');
    expect(by.p1.call).not.toHaveBeenCalled();
  });

  it('una cuenta sin pasos usa la cadena gratuita por defecto: Groq, Gemini, OpenAI y OpenRouter', async () => {
    const { gateway, by } = setup({ fails: ['groq', 'gemini', 'openai'] });
    const r = await gateway.run(ctx, req);
    expect(r).toMatchObject({ provider: 'openrouter', chainPosition: 3 });
    for (const p of POR_DEFECTO.slice(0, 3)) expect(by[p].call).toHaveBeenCalledTimes(1);
  });

  it('en la cadena por defecto se omiten los proveedores sin llave de la plataforma', async () => {
    const { gateway, by } = setup({ withoutPlatformKey: ['groq'] });
    const r = await gateway.run(ctx, req);
    expect(r.provider).toBe('gemini');
    expect(by.groq.call).not.toHaveBeenCalled();
  });

  it('sin ninguna llave de la plataforma, una cuenta interna queda con el proveedor de prueba (desarrollo)', async () => {
    const { gateway } = setup({ withoutPlatformKey: POR_DEFECTO, internal: true });
    const r = await gateway.run(ctx, req);
    expect(r.provider).toBe('mock');
  });

  it('con llave propia en el paso no cuenta contra el tope de la plataforma, y se descifra', async () => {
    const { gateway, by, usage } = setup({ steps: [{ provider: 'p1', model: 'm1', apiKey: 'mi-llave' }], platformUsedToday: 999 });
    const r = await gateway.run(ctx, req);
    expect(r.provider).toBe('p1');
    expect((by.p1.call as ReturnType<typeof vi.fn>).mock.calls[0][0]).toMatchObject({ apiKey: 'mi-llave' });
    expect(usage[0].usesPlatformKey).toBe(false);
  });

  it('sin llave propia usa la de la plataforma y lo registra', async () => {
    const { gateway, usage } = setup({ steps: [{ provider: 'p1', model: 'm1' }] });
    await gateway.run(ctx, req);
    expect(usage[0].usesPlatformKey).toBe(true);
  });

  it('pasado el tope diario por cuenta, salta los pasos con llave de la plataforma y sigue con los de llave propia', async () => {
    const { gateway, by } = setup({
      steps: [
        { provider: 'p1', model: 'm1' },
        { provider: 'p2', model: 'm2', apiKey: 'propia' },
      ],
      platformUsedToday: 3,
    });
    const r = await gateway.run(ctx, req);
    expect(r.provider).toBe('p2');
    expect(by.p1.call).not.toHaveBeenCalled();
  });

  it('si todos los pasos están sobre el tope, avisa y no llama a nadie', async () => {
    const { gateway, by } = setup({ steps: cadena3, platformUsedToday: 3 });
    await expect(gateway.run(ctx, req)).rejects.toBeInstanceOf(AiUnavailableError);
    expect(by.p1.call).not.toHaveBeenCalled();
  });

  it('si todos los pasos se saltaron por el tope diario, lanza el error propio del tope (distinto de una caída)', async () => {
    const { gateway } = setup({ steps: cadena3, platformUsedToday: 3 });
    await expect(gateway.run(ctx, req)).rejects.toBeInstanceOf(AiDailyCapExceededError);
  });

  it('si un paso falló de verdad, no se confunde con el tope diario', async () => {
    const { gateway } = setup({ steps: cadena3, fails: ['p1', 'p2', 'p3'], platformUsedToday: 0, withoutPlatformKey: POR_DEFECTO });
    const err = await gateway.run(ctx, req).catch((e) => e);
    expect(err).toBeInstanceOf(AiUnavailableError);
    expect(err).not.toBeInstanceOf(AiDailyCapExceededError);
  });

  it('respeta el tope mensual de gasto', async () => {
    const { gateway } = setup({ steps: cadena3, budget: 10, spent: 10 });
    await expect(gateway.run(ctx, req)).rejects.toBeInstanceOf(AiBudgetExceededError);
  });

  it('si ningún modelo responde, avisa con el detalle de cada intento', async () => {
    const { gateway } = setup({ steps: cadena3, fails: ['p1', 'p2', 'p3'], withoutPlatformKey: POR_DEFECTO });
    await expect(gateway.run(ctx, req)).rejects.toThrow(/p1\/m1.*p2\/m2.*p3\/m3/);
  });

  describe('probar un proveedor', () => {
    it('responde ok con el tiempo y sin registrar consumo de la cuenta', async () => {
      const { gateway, prisma, by } = setup({ steps: cadena3 });
      const r = await gateway.probe('p1', 'm1', 'mi-llave');
      expect(r.ok).toBe(true);
      expect((by.p1.call as ReturnType<typeof vi.fn>).mock.calls[0][0]).toMatchObject({ model: 'm1', apiKey: 'mi-llave' });
      expect(prisma.aiUsage.create).not.toHaveBeenCalled();
    });

    it('si falla, devuelve el motivo en vez de lanzar', async () => {
      const { gateway } = setup({ fails: ['p1'] });
      expect(await gateway.probe('p1', 'm1', 'k')).toMatchObject({ ok: false, error: 'caído' });
    });

    it('sin llave propia ni de la plataforma, lo dice sin llamar al proveedor', async () => {
      const { gateway, by } = setup({ withoutPlatformKey: ['p1'] });
      const r = await gateway.probe('p1', 'm1');
      expect(r.ok).toBe(false);
      expect(r.error).toMatch(/llave/i);
      expect(by.p1.call).not.toHaveBeenCalled();
    });

    it('un proveedor desconocido no llama a nadie', async () => {
      const { gateway } = setup();
      expect(await gateway.probe('inventado', 'm')).toMatchObject({ ok: false });
    });
  });

  describe('tope diario, pausa y errores que no se arreglan reintentando', () => {
    afterEach(() => vi.useRealTimers());

    it('el tope se cuenta solo con las llamadas exitosas de ESA cuenta que usaron la llave de la plataforma, desde hoy a las 00:00', async () => {
      const { gateway, prisma } = setup({ steps: [{ provider: 'p1', model: 'm1' }] });
      await gateway.run(ctx, req);
      const where = prisma.aiUsage.count.mock.calls[0][0].where;
      expect(where).toMatchObject({ accountId: 'acc', usesPlatformKey: true, success: true });
      const desde: Date = where.createdAt.gte;
      expect([desde.getHours(), desde.getMinutes(), desde.getSeconds()]).toEqual([0, 0, 0]);
    });

    it('justo debajo del tope todavía se llama; en el tope ya no', async () => {
      const abajo = setup({ steps: [{ provider: 'p1', model: 'm1' }], platformUsedToday: 2 });
      await expect(abajo.gateway.run(ctx, req)).resolves.toMatchObject({ provider: 'p1' });
      const tope = setup({ steps: [{ provider: 'p1', model: 'm1' }], platformUsedToday: 3 });
      await expect(tope.gateway.run(ctx, req)).rejects.toBeInstanceOf(AiUnavailableError);
    });

    it('la pausa se acaba: pasados unos minutos el paso vuelve a intentarse', async () => {
      vi.useFakeTimers();
      const { gateway, by } = setup({ steps: cadena3, fails: ['p1'] });
      await gateway.run(ctx, req);
      await gateway.run(ctx, req);
      expect(by.p1.call).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(4 * 60_000);
      await gateway.run(ctx, req);
      expect(by.p1.call).toHaveBeenCalledTimes(2);
    });

    it('si probar con la llave de la plataforma falla, el fallo queda registrado; con llave propia no se registra', async () => {
      const a = setup({ steps: [], fails: ['p1'] });
      expect(await a.gateway.probe('p1', 'm1', undefined, 'acc')).toMatchObject({ ok: false });
      expect(a.usage).toEqual([expect.objectContaining({ provider: 'p1', usesPlatformKey: true, success: false })]);
      const b = setup({ steps: [], fails: ['p1'] });
      await b.gateway.probe('p1', 'm1', 'mi-llave', 'acc');
      expect(b.usage).toEqual([]);
    });

    it('probar con el proveedor de prueba (mock) no cuenta para el tope ni se registra', async () => {
      const m = setup({ steps: [], platformUsedToday: 3, internal: true });
      expect(await m.gateway.probe('mock', 'mock-small', undefined, 'acc')).toMatchObject({ ok: true });
      expect(m.usage).toEqual([]);
    });

    it('un error cualquiera (p. ej. de red, no AiProviderError) sí pausa el paso', async () => {
      const { gateway, by } = setup({ steps: cadena3 });
      (by.p1.call as ReturnType<typeof vi.fn>).mockRejectedValue(new TypeError('fetch failed'));
      await gateway.run(ctx, req);
      await gateway.run(ctx, req);
      expect(by.p1.call).toHaveBeenCalledTimes(1);
    });

    it('la pausa dura minutos: a 1 minuto sigue en pausa', async () => {
      vi.useFakeTimers();
      const { gateway, by } = setup({ steps: cadena3, fails: ['p1'] });
      await gateway.run(ctx, req);
      vi.advanceTimersByTime(60_000);
      await gateway.run(ctx, req);
      expect(by.p1.call).toHaveBeenCalledTimes(1);
    });

    it('probar con la llave de la plataforma cuenta para el tope diario y queda registrado; con el tope lleno no llama', async () => {
      const ok = setup({ steps: [] });
      expect(await ok.gateway.probe('p1', 'm1', undefined, 'acc')).toMatchObject({ ok: true });
      expect(ok.usage).toEqual([expect.objectContaining({ provider: 'p1', usesPlatformKey: true, success: true })]);
      const lleno = setup({ steps: [], platformUsedToday: 3 });
      expect(await lleno.gateway.probe('p1', 'm1', undefined, 'acc')).toMatchObject({ ok: false, error: expect.stringContaining('tope') });
      expect(lleno.by.p1.call).not.toHaveBeenCalled();
      // con llave propia no cuenta ni se bloquea
      expect(await lleno.gateway.probe('p1', 'm1', 'mi-llave', 'acc')).toMatchObject({ ok: true });
      expect(lleno.usage).toEqual([]);
    });

    it('un error que no se arregla reintentando no deja al paso fuera de juego', async () => {
      const { gateway, by } = setup({ steps: cadena3 });
      (by.p1.call as ReturnType<typeof vi.fn>).mockRejectedValue(new AiProviderError('petición inválida', 'p1', false));
      await gateway.run(ctx, req);
      await gateway.run(ctx, req);
      expect(by.p1.call).toHaveBeenCalledTimes(2);
    });
  });

  describe('dos roles: atención al cliente y trabajo interno', () => {
    const atencion: Paso[] = [{ provider: 'p1', model: 'm1', role: 'ATENCION' }];
    const interno: Paso[] = [{ provider: 'p2', model: 'm2', role: 'INTERNO' }];

    it('responder y sugerir usan la cadena de atención al cliente', async () => {
      for (const task of ['REPLY', 'SUGGEST'] as const) {
        const { gateway, by } = setup({ steps: [...atencion, ...interno] });
        await gateway.run({ accountId: 'acc', task }, req);
        expect(by.p1.call).toHaveBeenCalledTimes(1);
        expect(by.p2.call).not.toHaveBeenCalled();
      }
    });

    it('resumir, etiquetar, calificar y laboratorio usan la cadena de trabajo interno si la cuenta tiene una', async () => {
      for (const task of ['SUMMARIZE', 'TAG', 'QUALIFY', 'LAB'] as const) {
        const { gateway, by } = setup({ steps: [...atencion, ...interno] });
        await gateway.run({ accountId: 'acc', task }, req);
        expect(by.p2.call).toHaveBeenCalledTimes(1);
        expect(by.p1.call).not.toHaveBeenCalled();
      }
    });

    it('sin cadena propia, el trabajo interno usa la de atención al cliente', async () => {
      const { gateway, by } = setup({ steps: atencion });
      await gateway.run({ accountId: 'acc', task: 'SUMMARIZE' }, req);
      expect(by.p1.call).toHaveBeenCalledTimes(1);
    });

    it('sin pasos de ningún rol, cada tarea cae a la cadena gratuita por defecto', async () => {
      const { gateway, by } = setup({ steps: [] });
      await gateway.run({ accountId: 'acc', task: 'TAG' }, req);
      expect(by.groq.call).toHaveBeenCalledTimes(1);
    });

    it('la pausa es por rol: que falle un proveedor en las tareas internas no lo saca de juego en la atención al cliente', async () => {
      const { gateway, by } = setup({
        steps: [
          { provider: 'p1', model: 'm1', role: 'INTERNO' },
          { provider: 'p3', model: 'm3', role: 'INTERNO' },
          { provider: 'p1', model: 'm1', role: 'ATENCION' },
          { provider: 'p2', model: 'm2', role: 'ATENCION' },
        ],
        fails: ['p1'],
      });
      await gateway.run({ accountId: 'acc', task: 'SUMMARIZE' }, req); // p1 falla en lo interno y se pausa ahí
      await gateway.run({ accountId: 'acc', task: 'REPLY' }, req); // en atención p1 se intenta igual
      expect(by.p1.call).toHaveBeenCalledTimes(2);
    });
  });
});
describe('D5 · IA de arranque', () => {
  it('el tope sale de la fila del plan de la cuenta, no de la variable única', async () => {
    const dentro = setup({ steps: cadena3, planCap: 5, platformUsedToday: 4 });
    await expect(dentro.gateway.run(ctx, req)).resolves.toMatchObject({ provider: 'p1' });
    const lleno = setup({ steps: cadena3, planCap: 5, platformUsedToday: 5 });
    await expect(lleno.gateway.run(ctx, req)).rejects.toBeInstanceOf(AiDailyCapExceededError);
  });

  it('un plan sin fila usa AI_PLATFORM_DAILY_CAP', async () => {
    const lleno = setup({ steps: cadena3, planCap: null, platformUsedToday: 3 });
    await expect(lleno.gateway.run(ctx, req)).rejects.toBeInstanceOf(AiDailyCapExceededError);
  });

  it('el día se cuenta con la hora de la cuenta: medianoche de Bogotá = 05:00 UTC', () => {
    const ahora = new Date('2026-12-14T03:30:00Z'); // en Bogotá aún es 13 de diciembre, 22:30
    expect(startOfDayInZone('America/Bogota', ahora).toISOString()).toBe('2026-12-13T05:00:00.000Z');
    expect(startOfDayInZone('Zona/Inventada', ahora).toISOString()).toBe('2026-12-13T05:00:00.000Z');
  });

  it('una cuenta de cliente sin llaves en el servidor NO responde con la IA de prueba', async () => {
    const { gateway, by } = setup({ withoutPlatformKey: POR_DEFECTO, internal: false });
    await expect(gateway.run(ctx, req)).rejects.toBeInstanceOf(AiUnavailableError);
    expect(by.mock.call).not.toHaveBeenCalled();
  });

  it('una cuenta de cliente sin llaves recibe la cadena vacía, no la IA de prueba', async () => {
    const { gateway } = setup({ withoutPlatformKey: POR_DEFECTO, internal: false });
    expect(await gateway.resolveChain('acc')).toEqual([]);
  });

  it('probar la IA de prueba desde una cuenta de cliente se rechaza; desde una interna se permite', async () => {
    const cliente = setup({ steps: [], internal: false });
    expect(await cliente.gateway.probe('mock', 'mock-small', undefined, 'acc')).toMatchObject({ ok: false, error: expect.stringContaining('equipo interno') });
    const interna = setup({ steps: [], internal: true });
    expect(await interna.gateway.probe('mock', 'mock-small', undefined, 'acc')).toMatchObject({ ok: true });
  });

  it('una cuenta interna del equipo sin llaves sí usa la IA de prueba', async () => {
    const { gateway } = setup({ withoutPlatformKey: POR_DEFECTO, internal: true });
    await expect(gateway.run(ctx, req)).resolves.toMatchObject({ provider: 'mock' });
  });

  it('si fallan los pasos propios, responde la IA de arranque (marcada como respaldo)', async () => {
    const { gateway, by } = setup({ steps: [{ provider: 'p1', model: 'm1', apiKey: 'k' }], fails: ['p1'] });
    const r = await gateway.run(ctx, req);
    expect(r).toMatchObject({ provider: 'groq', isFallback: true });
    expect(by.groq.call).toHaveBeenCalled();
  });
});

describe('D5 · etiquetar y resumir en chats atendidos por una persona no gastan tope', () => {
  it('con el tope agotado, etiquetar un chat atendido por una persona sigue funcionando y no cuenta para el tope', async () => {
    const { gateway, usage } = setup({ steps: cadena3, planCap: 5, platformUsedToday: 5 });
    const r = await gateway.run({ accountId: 'acc', task: 'TAG', humanAttended: true }, req);
    expect(r.provider).toBe('p1');
    expect(usage[0]).toMatchObject({ usesPlatformKey: true, countsForCap: false });
  });

  it('resumir un chat atendido por una persona tampoco gasta tope', async () => {
    const { gateway, usage } = setup({ steps: cadena3, planCap: 5, platformUsedToday: 5 });
    await gateway.run({ accountId: 'acc', task: 'SUMMARIZE', humanAttended: true }, req);
    expect(usage[0].countsForCap).toBe(false);
  });

  it('etiquetar un chat que atiende la IA sí gasta tope (y se bloquea al agotarse)', async () => {
    const { gateway } = setup({ steps: cadena3, planCap: 5, platformUsedToday: 5 });
    await expect(gateway.run({ accountId: 'acc', task: 'TAG', humanAttended: false }, req)).rejects.toBeInstanceOf(AiDailyCapExceededError);
  });

  it('responder y sugerir siguen gastando tope aunque atienda una persona', async () => {
    for (const task of ['REPLY', 'SUGGEST'] as const) {
      const { gateway } = setup({ steps: cadena3, planCap: 5, platformUsedToday: 5 });
      await expect(gateway.run({ accountId: 'acc', task, humanAttended: true }, req)).rejects.toBeInstanceOf(AiDailyCapExceededError);
    }
  });

  it('el conteo del día solo suma las llamadas que cuentan para el tope', async () => {
    const { gateway, prisma } = setup({ steps: cadena3, platformUsedToday: 0 });
    await gateway.run(ctx, req);
    expect(prisma.aiUsage.count).toHaveBeenCalledWith({ where: expect.objectContaining({ countsForCap: true, usesPlatformKey: true, success: true }) });
  });
});

describe('AiGatewayService (llaves de la plataforma del panel, D6)', () => {
  afterEach(() => platformKeyStore.replaceAll([]));

  it('si la llave principal falla, responde la de respaldo del mismo proveedor y no pasa al siguiente', async () => {
    platformKeyStore.replaceAll([
      { provider: 'groq', slot: 'PRIMARY', key: 'llave-principal' },
      { provider: 'groq', slot: 'BACKUP', key: 'llave-respaldo' },
    ]);
    const { gateway, by } = setup();
    (by.groq.call as ReturnType<typeof vi.fn>).mockImplementation(async (i: { apiKey?: string }) => {
      if (i.apiKey === 'llave-principal') throw new AiProviderError('Llave de groq inválida', 'groq');
      return { text: 'ok', inputTokens: 1, outputTokens: 1, cachedTokens: 0 };
    });
    const r = await gateway.run(ctx, req);
    expect(r.provider).toBe('groq');
    expect(by.groq.call).toHaveBeenCalledTimes(2);
    expect(by.gemini.call).not.toHaveBeenCalled();
  });

  it('la pausa distingue llaves: la principal caída no deja en pausa a la de respaldo', async () => {
    platformKeyStore.replaceAll([
      { provider: 'groq', slot: 'PRIMARY', key: 'llave-principal' },
      { provider: 'groq', slot: 'BACKUP', key: 'llave-respaldo' },
    ]);
    const { gateway, by } = setup();
    (by.groq.call as ReturnType<typeof vi.fn>).mockImplementation(async (i: { apiKey?: string }) => {
      if (i.apiKey === 'llave-principal') throw new AiProviderError('caída', 'groq');
      return { text: 'ok', inputTokens: 1, outputTokens: 1, cachedTokens: 0 };
    });
    await gateway.run(ctx, req);
    (by.groq.call as ReturnType<typeof vi.fn>).mockClear();
    await gateway.run(ctx, req);
    // La segunda vez la principal sigue en pausa y solo se llama a la de respaldo.
    expect(by.groq.call).toHaveBeenCalledTimes(1);
    expect((by.groq.call as ReturnType<typeof vi.fn>).mock.calls[0][0].apiKey).toBe('llave-respaldo');
  });

  it('con las dos llaves del panel caídas se usa la del servidor al final', async () => {
    platformKeyStore.replaceAll([{ provider: 'groq', slot: 'PRIMARY', key: 'llave-principal' }]);
    const { gateway, by } = setup();
    (by.groq as { serverKey?: () => string }).serverKey = () => 'llave-servidor';
    (by.groq.call as ReturnType<typeof vi.fn>).mockImplementation(async (i: { apiKey?: string }) => {
      if (i.apiKey !== 'llave-servidor') throw new AiProviderError('caída', 'groq');
      return { text: 'ok', inputTokens: 1, outputTokens: 1, cachedTokens: 0 };
    });
    const r = await gateway.run(ctx, req);
    expect(r.provider).toBe('groq');
    expect(by.groq.call).toHaveBeenCalledTimes(2);
  });

  it('el mensaje de error nunca trae la llave', async () => {
    platformKeyStore.replaceAll([{ provider: 'groq', slot: 'PRIMARY', key: 'llave-secreta-9999' }]);
    const { gateway } = setup({ fails: ['groq', 'gemini', 'openrouter'] });
    const err = await gateway.run(ctx, req).catch((e: Error) => e);
    expect(String((err as Error).message)).not.toContain('llave-secreta-9999');
  });
});

describe('AiGatewayService.dailyUse (porcentaje del día)', () => {
  it('da las llamadas de hoy, el tope del plan y el porcentaje', async () => {
    const { gateway } = setup({ platformUsedToday: 1, planCap: 4 });
    expect(await gateway.dailyUse('acc')).toEqual({ callsToday: 1, dailyCap: 4, percent: 25, ownKeys: false });
  });

  it('sin fila de plan usa el tope de arranque del servidor', async () => {
    const { gateway } = setup({ platformUsedToday: 3 });
    expect(await gateway.dailyUse('acc')).toEqual({ callsToday: 3, dailyCap: 3, percent: 100, ownKeys: false });
  });

  it('nunca pasa de 100 % y un tope de 0 cuenta como agotado', async () => {
    expect((await setup({ platformUsedToday: 9, planCap: 4 }).gateway.dailyUse('acc')).percent).toBe(100);
    expect((await setup({ platformUsedToday: 0, planCap: 0 }).gateway.dailyUse('acc')).percent).toBe(100);
  });

  it('avisa si la cuenta tiene llave propia', async () => {
    const { gateway } = setup({ steps: [{ provider: 'gemini', model: 'm', apiKey: 'cifrada' }] });
    expect((await gateway.dailyUse('acc')).ownKeys).toBe(true);
  });

  it('no depende de dólares: con tope mensual vacío y gasto 0 igual da el porcentaje', async () => {
    const { gateway } = setup({ platformUsedToday: 2, planCap: 4, budget: null, spent: 0 });
    expect((await gateway.dailyUse('acc')).percent).toBe(50);
  });
});

describe('Leer un archivo del cliente con Gemini', () => {
  const archivo = { kind: 'audio' as const, mimeType: 'audio/ogg', data: new Uint8Array([1]) };
  const lee = (opts: Parameters<typeof setup>[0] = {}) => {
    const s = setup(opts);
    const reader = { read: vi.fn().mockResolvedValue({ text: 'hola', inputTokens: 100, outputTokens: 10, cachedTokens: 0 }) };
    const by = s.by as Record<string, AiProvider & { serverKey?: () => string }>;
    by.gemini.serverKey = () => 'llave-servidor';
    const gateway = new AiGatewayService(s.prisma as never, { decrypt: (x: string) => `clara:${x}` } as never, Object.values(by), reader as never);
    return { ...s, reader, leer: () => gateway.readFile({ accountId: 'acc', conversationId: 'c1' }, archivo) };
  };

  it('usa Gemini aunque no sea el primero de la cadena y registra la lectura', async () => {
    const { leer, reader, usage } = lee();
    expect(await leer()).toBe('hola');
    expect(reader.read).toHaveBeenCalledWith(expect.objectContaining({ model: 'gemini-3.6-flash', apiKey: 'llave-servidor', mimeType: 'audio/ogg' }));
    expect(usage).toEqual([expect.objectContaining({ task: 'READ', provider: 'gemini', success: true, usesPlatformKey: true, countsForCap: true, conversationId: 'c1' })]);
  });

  it('prefiere la llave propia de la cuenta', async () => {
    const { leer, reader } = lee({ steps: [{ provider: 'gemini', model: 'gemini-3.8-flash', apiKey: 'mia' }] });
    await leer();
    expect(reader.read).toHaveBeenCalledWith(expect.objectContaining({ apiKey: 'clara:mia' }));
  });

  it('con el tope diario agotado no llama', async () => {
    const { leer, reader } = lee({ platformUsedToday: 3 });
    await expect(leer()).rejects.toBeInstanceOf(AiDailyCapExceededError);
    expect(reader.read).not.toHaveBeenCalled();
  });

  it('con el gasto del mes agotado no llama', async () => {
    const { leer, reader } = lee({ budget: 5, spent: 5 });
    await expect(leer()).rejects.toBeInstanceOf(AiBudgetExceededError);
    expect(reader.read).not.toHaveBeenCalled();
  });

  it('sin ninguna llave que lea lo dice', async () => {
    const { leer } = lee({ withoutPlatformKey: ['gemini', 'openai'] });
    await expect(leer()).rejects.toBeInstanceOf(AiUnavailableError);
  });
});

describe('Leer un archivo: cuenta bloqueada, llave propia y fallos', () => {
  const archivo = { kind: 'image' as const, mimeType: 'image/png', data: new Uint8Array([1]) };
  const montar = (opts: Parameters<typeof setup>[0], reader: { read: ReturnType<typeof vi.fn> }) => {
    const s = setup(opts);
    const gateway = new AiGatewayService(s.prisma as never, { decrypt: (x: string) => x } as never, Object.values(s.by), reader as never);
    return { ...s, gateway, leer: () => gateway.readFile({ accountId: 'acc', conversationId: 'c1' }, archivo) };
  };
  const ok = () => ({ read: vi.fn().mockResolvedValue({ text: 'x', inputTokens: 1, outputTokens: 1, cachedTokens: 0 }) });

  it('a una cuenta bloqueada no le lee nada', async () => {
    const reader = ok();
    const m = montar({}, reader);
    vi.spyOn(m.gateway, 'bloqueada').mockResolvedValue(true);
    await expect(m.leer()).rejects.toThrow(/bloqueada/);
    expect(reader.read).not.toHaveBeenCalled();
  });

  it('con llave propia no le aplica el tope de la compartida', async () => {
    const reader = ok();
    await montar({ steps: [{ provider: 'gemini', model: 'g', apiKey: 'mia' }], platformUsedToday: 3 }, reader).leer();
    expect(reader.read).toHaveBeenCalledOnce();
  });

  it('una lectura fallida queda registrada', async () => {
    const m = montar({ withoutPlatformKey: ['openai'] }, { read: vi.fn().mockRejectedValue(new AiProviderError('caído', 'gemini')) });
    await expect(m.leer()).rejects.toBeInstanceOf(AiUnavailableError);
    expect(m.usage).toEqual([expect.objectContaining({ task: 'READ', success: false })]);
  });
});

describe('Leer un archivo con OpenAI', () => {
  const leido = (model: string) => ({ text: model, model, inputTokens: 1, outputTokens: 1, cachedTokens: 0 });
  const montar = (opts: Parameters<typeof setup>[0], clase: 'audio' | 'video' = 'audio', gemini = vi.fn().mockResolvedValue(leido('g'))) => {
    const s = setup(opts);
    const by = s.by as Record<string, AiProvider & { serverKey?: () => string }>;
    by.gemini.serverKey = () => 'llave-gemini';
    by.openai.serverKey = () => 'llave-openai';
    const openai = vi.fn().mockResolvedValue(leido('gpt-4o-mini-transcribe'));
    const gateway = new AiGatewayService(s.prisma as never, { decrypt: (x: string) => x } as never, Object.values(by), { read: gemini } as never, { read: openai } as never);
    const clip = { kind: clase, mimeType: clase === 'audio' ? 'audio/ogg' : 'video/mp4', data: new Uint8Array([1]) };
    return { ...s, clip, gemini, openai, leer: () => gateway.readFile({ accountId: 'acc' }, clip) };
  };

  it('sin llave de Gemini lee OpenAI aunque ninguna respuesta vaya por él, y queda anotado con el modelo que leyó', async () => {
    const m = montar({ withoutPlatformKey: ['gemini'] });
    expect(await m.leer()).toBe('gpt-4o-mini-transcribe');
    expect(m.openai).toHaveBeenCalledWith(expect.objectContaining({ model: 'gpt-4o-mini', apiKey: 'llave-openai' }));
    expect(m.usage).toEqual([expect.objectContaining({ task: 'READ', provider: 'openai', model: 'gpt-4o-mini-transcribe', success: true })]);
  });

  it('si Gemini falla, lee OpenAI', async () => {
    const m = montar({}, 'audio', vi.fn().mockRejectedValue(new AiProviderError('sin saldo', 'gemini')));
    expect(await m.leer()).toBe('gpt-4o-mini-transcribe');
    expect(m.usage.map((u) => [u.provider, u.success])).toEqual([['gemini', false], ['openai', true]]);
  });

  it('lee primero el que esté antes en la cadena de la cuenta', async () => {
    const m = montar({ steps: [{ provider: 'openai', model: 'gpt-6-luna', apiKey: 'mia' }] });
    await m.leer();
    expect(m.openai).toHaveBeenCalledWith(expect.objectContaining({ model: 'gpt-6-luna', apiKey: 'mia' }));
    expect(m.gemini).not.toHaveBeenCalled();
  });

  it('un audio en un formato que no admite no se le pide a OpenAI', async () => {
    const m = montar({ withoutPlatformKey: ['gemini'] });
    m.clip.mimeType = 'audio/aac';
    await expect(m.leer()).rejects.toBeInstanceOf(AiUnavailableError);
    expect(m.openai).not.toHaveBeenCalled();
    expect(m.usage).toEqual([]);
  });

  it('un audio que falla queda anotado con el modelo de audio', async () => {
    const m = montar({ withoutPlatformKey: ['gemini'] });
    m.openai.mockRejectedValue(new AiProviderError('caído', 'openai'));
    await expect(m.leer()).rejects.toBeInstanceOf(AiUnavailableError);
    expect(m.usage).toEqual([expect.objectContaining({ model: 'gpt-4o-mini-transcribe', success: false })]);
  });

  it('un video no se le pide a OpenAI', async () => {
    const m = montar({ withoutPlatformKey: ['gemini'] }, 'video');
    await expect(m.leer()).rejects.toBeInstanceOf(AiUnavailableError);
    expect(m.openai).not.toHaveBeenCalled();
  });
});

describe('La llave de OpenAI de la plataforma también contesta', () => {
  it('detrás de Groq y Gemini y antes de los modelos gratuitos de OpenRouter', async () => {
    const { gateway } = setup({ fails: ['groq', 'gemini'] });
    expect(await gateway.run(ctx, req)).toMatchObject({ provider: 'openai', model: 'gpt-4o-mini', chainPosition: 2 });
  });

  it('no aparece en la cadena que el cliente ve y guarda', async () => {
    const { gateway } = setup();
    expect((await gateway.resolveChain('acc')).map((s) => s.provider)).toEqual(['groq', 'gemini', 'openrouter']);
  });

  it('con la «IA incluida» guardada por la cuenta también va antes de OpenRouter', async () => {
    const guardada = [{ provider: 'groq', model: 'g' }, { provider: 'gemini', model: 'm' }, { provider: 'openrouter', model: 'o' }];
    const { gateway } = setup({ steps: guardada, fails: ['groq', 'gemini'] });
    expect(await gateway.run(ctx, req)).toMatchObject({ provider: 'openai', chainPosition: 2 });
  });

  it('el trabajo interno que no cuenta contra el tope no gasta la llave de pago', async () => {
    const { gateway, by } = setup({ fails: ['groq', 'gemini'] });
    await gateway.run({ accountId: 'acc', task: 'TAG', humanAttended: true }, req);
    expect(by.openai.call).not.toHaveBeenCalled();
  });

  it('con solo la llave de OpenAI contesta ella, no la IA de prueba', async () => {
    const { gateway } = setup({ withoutPlatformKey: ['groq', 'gemini', 'openrouter'], internal: true });
    expect(await gateway.run(ctx, req)).toMatchObject({ provider: 'openai' });
  });

  it('sin llave de OpenAI la cadena queda como antes', async () => {
    const { gateway } = setup({ fails: ['groq', 'gemini'], withoutPlatformKey: ['openai'] });
    expect(await gateway.run(ctx, req)).toMatchObject({ provider: 'openrouter', chainPosition: 2 });
  });
});
