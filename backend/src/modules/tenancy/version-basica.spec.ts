import { BadRequestException, ConflictException, ForbiddenException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantContext } from '../../common/context/tenant-context.js';
import { AutomationsEngine } from '../automations/automations.engine.js';
import { PrimerContactoService } from '../automations/primer-contacto.service.js';
import { ChannelsService } from '../channels/channels.service.js';
import { WebhooksOutProcessor } from '../events/webhooks-out.processor.js';
import { generateApiKey } from '../public-api/api-key.js';
import { ApiKeyGuard } from '../public-api/api-key.guard.js';
import { RemindersService } from '../reminders/reminders.service.js';
import { SequencesRunner } from '../sequences/sequences.runner.js';
import { SequencesService } from '../sequences/sequences.service.js';
import { WebchatController } from '../webhooks/webhooks.controller.js';
import { esVersionBasica } from './version-basica.js';

/** R1 · Lo que el plan Básico (y la prueba) no incluye: no envía ni recibe, aunque los datos sigan guardados. */

const cuentaDe = (plan: string) => ({
  findUnique: vi.fn(async () => ({ plan, planVenceEl: null })),
  findMany: vi.fn(async () => [{ id: 'a1', plan }]),
});
const comoDueno = <T>(basico: boolean, fn: () => Promise<T>) =>
  TenantContext.run({ userId: 'u1', accountId: 'a1', role: 'OWNER', isPlatformAdmin: false, basico }, fn);

describe('qué cuentas ven la versión recortada', () => {
  it('el Básico y la prueba sí, escritos como sea; cualquier otro plan no', () => {
    for (const plan of ['Básico', 'basico', ' BASICO ', 'Demo', 'demo']) expect(esVersionBasica(plan)).toBe(true);
    for (const plan of ['Profesional', 'Agencia', '', undefined]) expect(esVersionBasica(plan)).toBe(false);
  });
});

describe('flujos', () => {
  const motor = (plan: string) => {
    const prisma = { account: cuentaDe(plan), automation: { findFirst: vi.fn(async () => ({ id: 'f1', isActive: true, graph: { nodes: [], edges: [] } })), findMany: vi.fn(async () => []) } };
    return { prisma, engine: new AutomationsEngine(prisma as never, {} as never, {} as never, {} as never, {} as never, {} as never, {} as never, {} as never, {} as never) };
  };

  it('en el Básico quedan detenidos (también las esperas, que se vuelven a mirar luego) y no se lanzan a mano', async () => {
    const { engine, prisma } = motor('Básico');
    expect(await engine.bloqueada('a1')).toBe(true);
    expect(await engine.runManually('a1', 'f1', 'c1')).toEqual({ ok: false, reason: 'Los flujos no están incluidos en tu plan' });
    await engine.onTag({ accountId: 'a1', payload: { personId: 'p1', tag: 'x' } } as never);
    expect(prisma.automation.findMany).not.toHaveBeenCalled();
  });

  it('en otro plan siguen andando', async () => {
    expect(await motor('Profesional').engine.bloqueada('a1')).toBe(false);
  });

  it('no se ofrecen para escribirle primero a alguien', async () => {
    const service = new PrimerContactoService({} as never, {} as never, {} as never);
    await comoDueno(true, async () => expect(await service.flows('c1')).toEqual([]));
  });
});

describe('secuencias', () => {
  const reloj = (basica: boolean) => {
    const enrollment = { id: 'e1', accountId: 'a1', personId: 'p1', startedAt: new Date(), stepIndex: 0, sequence: { isActive: true, channelId: null, steps: [{ position: 0, waitDays: 0, text: 'Hola', templateName: 't', templateLanguage: null }] } };
    const prisma = { sequenceEnrollment: { updateMany: vi.fn(async () => ({ count: 1 })), findUniqueOrThrow: vi.fn(async () => enrollment) } };
    const inbox = { deliver: vi.fn(), sendTemplateForSystem: vi.fn(), chatForSequence: vi.fn(), lastInboundOfPerson: vi.fn() };
    const tenancy = { canSendAutomatically: vi.fn(async () => true), tieneVersionBasica: vi.fn(async () => basica) };
    return { inbox, prisma, runner: new SequencesRunner(prisma as never, {} as never, inbox as never, {} as never, {} as never, tenancy as never) };
  };

  it('en el Básico no envían y la persona se queda dentro, en pausa', async () => {
    const t = reloj(true);
    expect(await t.runner.processOne('e1')).toBe(false);
    expect(t.inbox.deliver).not.toHaveBeenCalled();
    expect(t.inbox.sendTemplateForSystem).not.toHaveBeenCalled();
    expect(t.prisma.sequenceEnrollment.updateMany).toHaveBeenLastCalledWith({ where: { id: 'e1', status: 'ACTIVE' }, data: { nextRunAt: expect.any(Date) } });
  });

  it('en el Básico no se inscribe a nadie', async () => {
    const prisma = { account: cuentaDe('Demo'), sequence: { findFirst: vi.fn() } };
    const service = new SequencesService(prisma as never, {} as never, {} as never, {} as never);
    await expect(service.enroll('a1', 's1', ['p1'], 'MANUAL')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.sequence.findFirst).not.toHaveBeenCalled();
  });
});

describe('flujos programados en un chat', () => {
  const montar = (plan: string) => {
    const findMany = vi.fn(async () => []);
    const prisma = {
      account: { findMany: vi.fn(async (a: { where: { planVenceEl?: unknown } }) => (a.where.planVenceEl ? [] : [{ id: 'a1', plan }])) },
      scheduledReminder: { findMany, groupBy: vi.fn(async () => [{ accountId: 'a1' }]) },
      automation: { findFirst: vi.fn(), findMany: vi.fn(async () => [{ id: 'f1' }]) },
    };
    const inbox = { get: vi.fn(async () => ({ id: 'c1' })) };
    return { findMany, prisma, service: new RemindersService(prisma as never, inbox as never, {} as never, {} as never) };
  };

  it('en el Básico el reloj no los toma: siguen pendientes', async () => {
    const t = montar('Básico');
    await t.service.runDue(new Date('2026-12-28T12:00:00Z'));
    expect(t.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: expect.objectContaining({ NOT: { kind: 'FLOW', accountId: { in: ['a1'] } } }) }));
  });

  it('en otro plan el reloj los toma como siempre', async () => {
    const t = montar('Profesional');
    await t.service.runDue(new Date('2026-12-28T12:00:00Z'));
    expect(t.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: expect.not.objectContaining({ NOT: expect.anything() }) }));
  });

  it('en el Básico no se pueden programar, listar para elegir ni ver en el chat', async () => {
    const t = montar('Básico');
    await comoDueno(true, async () => {
      await expect(t.service.create('c1', { kind: 'FLOW', automationId: 'f1', runAt: new Date(Date.now() + 3_600_000) } as never)).rejects.toBeInstanceOf(UnprocessableEntityException);
      await t.service.list('c1');
    });
    expect(t.prisma.automation.findFirst).not.toHaveBeenCalled();
    expect(t.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ kind: { not: 'FLOW' } }) }));
  });
});

describe('canales que no son WhatsApp', () => {
  const montar = (plan: string, tipo = 'WEBCHAT') => {
    const prisma = {
      channelConnection: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'c1', ...data, credentials: null, status: 'CONNECTED' })),
        findFirst: vi.fn(async () => ({ id: 'c1', accountId: 'a1', type: tipo, credentials: null, status: 'DISCONNECTED' })),
        update: vi.fn(async () => ({ id: 'c1', accountId: 'a1', type: tipo, credentials: null })),
      },
      account: cuentaDe(plan),
    };
    return { prisma, service: new ChannelsService(prisma as never, {} as never, { log: vi.fn() } as never, [] as never) };
  };

  it('en el Básico no se crean, pero el de WhatsApp de prueba sí', async () => {
    const { service, prisma } = montar('Básico');
    await comoDueno(true, async () => {
      for (const type of ['WEBCHAT', 'INSTAGRAM', 'MESSENGER', 'TELEGRAM', 'TIKTOK'] as const) {
        await expect(service.create({ type, name: 'x' })).rejects.toBeInstanceOf(BadRequestException);
      }
      await service.create({ type: 'WHATSAPP', name: 'Prueba', simulated: true });
    });
    expect(prisma.channelConnection.create).toHaveBeenCalledTimes(1);
  });

  it('en el Básico no se reconectan ni envían', async () => {
    const { service, prisma } = montar('Básico');
    await comoDueno(true, async () => expect(service.update('c1', { status: 'CONNECTED' })).rejects.toBeInstanceOf(BadRequestException));
    expect(prisma.channelConnection.update).not.toHaveBeenCalled();
    await expect(service.send({ accountId: 'a1', type: 'WEBCHAT', settings: {} } as never, {} as never, {} as never)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('en otro plan se crean como siempre', async () => {
    const { service, prisma } = montar('Profesional');
    await comoDueno(false, () => service.create({ type: 'WEBCHAT', name: 'Web' }));
    expect(prisma.channelConnection.create).toHaveBeenCalledTimes(1);
  });

  it('el chat web de una cuenta del Básico no recibe mensajes', async () => {
    const prisma = { account: cuentaDe('Básico'), channelConnection: { findFirst: vi.fn(async () => ({ id: 'c1', accountId: 'a1' })) } };
    const inbound = { add: vi.fn() };
    const chat = new WebchatController(inbound as never, prisma as never);
    await expect(chat.send('c1', { visitorId: 'visitante-1', text: 'hola' })).rejects.toBeInstanceOf(NotFoundException);
    expect(inbound.add).not.toHaveBeenCalled();
  });
});

describe('API y webhooks', () => {
  it('una llave de una cuenta del Básico responde 403', async () => {
    const generated = generateApiKey();
    const row = { id: 'k1', accountId: 'a1', keyHash: generated.hash, scopes: [], revokedAt: null, expiresAt: null, lastUsedAt: null, account: { status: 'ACTIVE', planVenceEl: null, plan: 'Básico' } };
    const prisma = { apiKey: { findUnique: vi.fn(async () => row), update: vi.fn(async () => row) } };
    const guard = new ApiKeyGuard(new Reflector(), prisma as never, { check: vi.fn(async () => null) } as never, { track: vi.fn() } as never);
    const ctx = {
      switchToHttp: () => ({ getRequest: () => ({ headers: { authorization: `Bearer ${generated.key}` } }), getResponse: () => ({ setHeader: vi.fn() }) }),
      getHandler: () => ({}),
      getClass: () => ({}),
    };
    await TenantContext.open(async () => expect(guard.canActivate(ctx as never)).rejects.toThrow('La API no está incluida en tu plan'));
  });

  it('no salen webhooks de una cuenta del Básico', async () => {
    const prisma = { account: cuentaDe('Básico'), webhookSubscription: { findFirst: vi.fn(async () => ({ id: 'w1' })) } };
    const delivery = { deliver: vi.fn() };
    const processor = new WebhooksOutProcessor(prisma as never, delivery as never, {} as never);
    await processor.process({ data: { eventId: 'e1', accountId: 'a1', type: 'contact.created', subscriptionId: 'w1', payload: {} } } as never);
    expect(delivery.deliver).not.toHaveBeenCalled();
  });
});
