import { describe, expect, it, vi } from 'vitest';
import { InboxService } from './inbox.service.js';
import type { InboundMessage } from '../channels/channel-adapter.js';

// A52: el cliente queda «sin responder» cuando la IA no le va a contestar, aunque nadie tenga el chat.
const LLEGA = '2026-12-02T10:00:00.000Z';
const mensaje: InboundMessage = {
  accountId: 'acc-1',
  channelId: 'ch-1',
  from: { identifiers: [{ type: 'PHONE', value: '57300' }] },
  type: 'TEXT',
  body: 'Hola',
  timestamp: LLEGA,
};

const DE_LA_IA = { id: 'c1', status: 'BOT', aiEnabled: true, aiState: 'ATTENDING', assigneeId: null as string | null, awaitingSince: null as Date | null, referral: null };
type Ajustes = { enabled: boolean; autoReply: boolean; trainingMode: boolean } | null;
const IA_CONTESTA: Ajustes = { enabled: true, autoReply: true, trainingMode: false };

async function esperaTrasEntrar(chat: Partial<typeof DE_LA_IA>, ajustes: Ajustes = IA_CONTESTA, opciones: { esLlamada?: boolean; bloqueada?: boolean; vencida?: boolean } = {}) {
  const conversacion = { ...DE_LA_IA, ...chat };
  const update = vi.fn().mockResolvedValue({ ...conversacion });
  const prisma = {
    person: { findUnique: vi.fn().mockResolvedValue({ blockedAt: opciones.bloqueada ? new Date(LLEGA) : null }) },
    conversation: { findFirst: vi.fn().mockResolvedValue(conversacion), update },
    message: { create: vi.fn().mockResolvedValue({ id: 'm1' }), findMany: vi.fn().mockResolvedValue([]) },
    aiAgentChannel: { findFirst: async () => null, createMany: async () => ({ count: 0 }) }, aiAgent: { count: async () => 0, findFirst: async () => null, findMany: async () => [] }, aiAgentConfig: { findUnique: vi.fn().mockResolvedValue(ajustes) },
    account: { findUnique: vi.fn().mockResolvedValue({ planVenceEl: opciones.vencida ? new Date('2020-01-01T00:00:00Z') : null }) },
  };
  const service = new InboxService(prisma as never, { toAccount: vi.fn() } as never, { publish: vi.fn() } as never, { touch: vi.fn() } as never, {} as never, {} as never);
  await service.ingestInbound(mensaje, 'p1', { esLlamada: opciones.esLlamada });
  return update.mock.calls[0][0].data.awaitingSince as Date | null;
}

const DESDE = new Date(LLEGA);

/** Un servicio cuyo último mensaje que cuenta (del cliente, o respuesta de una persona o de la IA) es el dado. */
function conUltimo(ultimo: { direction: 'INBOUND' | 'OUTBOUND'; createdAt: Date } | null) {
  const update = vi.fn().mockResolvedValue({});
  const updateMany = vi.fn().mockResolvedValue({ count: 1 });
  const findFirst = vi.fn().mockResolvedValue(ultimo);
  const prisma = { conversation: { update, updateMany }, message: { findFirst } };
  const service = new InboxService(prisma as never, { toAccount: vi.fn() } as never, { publish: vi.fn() } as never, {} as never, {} as never, {} as never);
  (service as unknown as { emitConversation: unknown }).emitConversation = vi.fn();
  return { service, update, updateMany, findFirst };
}

describe('Sin responder: quién queda esperando al entrar un mensaje', () => {
  it('no cuenta el chat que la IA está atendiendo', async () => {
    expect(await esperaTrasEntrar({})).toBeNull();
    // Sin ajustes guardados valen los de fábrica: la IA contesta.
    expect(await esperaTrasEntrar({}, null)).toBeNull();
  });

  it.each([
    ['la IA pausada en el chat', { aiState: 'PAUSED' }, IA_CONTESTA],
    ['la IA desactivada en el chat', { aiEnabled: false }, IA_CONTESTA],
    ['la IA apagada en la cuenta', {}, { enabled: false, autoReply: true, trainingMode: false }],
    ['la IA que no responde sola', {}, { enabled: true, autoReply: false, trainingMode: false }],
    ['la IA en entrenamiento, que solo propone', {}, { enabled: true, autoReply: true, trainingMode: true }],
    ['un chat de persona sin responsable', { status: 'OPEN', aiState: 'PAUSED' }, IA_CONTESTA],
    ['un chat de persona que aún tiene a la IA activada', { status: 'OPEN' }, IA_CONTESTA],
    ['un chat de persona con responsable', { status: 'OPEN', aiState: 'PAUSED', assigneeId: 'u1' }, IA_CONTESTA],
  ] as const)('cuenta con %s', async (_caso, chat, ajustes) => {
    expect(await esperaTrasEntrar(chat, ajustes)).toEqual(DESDE);
  });

  it('cuenta si la cuenta está vencida: la IA no contesta', async () => {
    expect(await esperaTrasEntrar({}, IA_CONTESTA, { vencida: true })).toEqual(DESDE);
  });

  it.each([
    ['deja de esperar cuando la IA le contesta', 'SENT', { unreadCount: 0, awaitingSince: null, slaDueAt: null }, 0],
    ['sigue esperando si la respuesta de la IA no salió', 'FAILED', { unreadCount: 0 }, 1],
  ] as const)('%s', async (_caso, estado, cambios, marcas) => {
    const { service, update, updateMany } = conUltimo({ direction: 'INBOUND', createdAt: DESDE });
    const interno = service as unknown as { deliver: unknown; emitConversation: unknown };
    interno.deliver = vi.fn().mockResolvedValue({ id: 'm1', status: estado });
    interno.emitConversation = vi.fn();
    await service.sendAsAi('acc-1', 'c1', 'Hola', 'modelo');
    expect(update.mock.calls[0]![0].data).toEqual(cambios);
    expect(updateMany).toHaveBeenCalledTimes(marcas);
  });

  it('conserva desde cuándo esperaba', async () => {
    const antes = new Date('2026-12-01T08:00:00.000Z');
    expect(await esperaTrasEntrar({ aiState: 'PAUSED', awaitingSince: antes })).toEqual(antes);
  });

  it('no cuenta una llamada a un chat sin responsable ni a una persona bloqueada', async () => {
    expect(await esperaTrasEntrar({ aiState: 'PAUSED' }, IA_CONTESTA, { esLlamada: true })).toBeNull();
    expect(await esperaTrasEntrar({ aiState: 'PAUSED' }, IA_CONTESTA, { bloqueada: true })).toBeNull();
  });
});

describe('Sin responder: la IA al final no contesta', () => {
  it('queda esperando desde que escribió, sin mover la marca que ya tuviera', async () => {
    const { service, updateMany } = conUltimo({ direction: 'INBOUND', createdAt: DESDE });
    await service.marcarSinResponder('acc-1', 'c1');
    expect(updateMany).toHaveBeenCalledWith({ where: { id: 'c1', accountId: 'acc-1', awaitingSince: null }, data: { awaitingSince: DESDE } });
  });

  it.each([
    ['ya le contestaron', { direction: 'OUTBOUND' as const, createdAt: DESDE }],
    ['no hay mensajes', null],
  ])('no marca si %s', async (_caso, ultimo) => {
    const { service, updateMany } = conUltimo(ultimo);
    await service.marcarSinResponder('acc-1', 'c1');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('si no se puede decidir quién espera, el mensaje no se guarda a medias: el reintento lo hace entero', async () => {
    const create = vi.fn();
    const prisma = {
      person: { findUnique: vi.fn().mockResolvedValue({ blockedAt: null }) },
      conversation: { findFirst: vi.fn().mockResolvedValue(DE_LA_IA), update: vi.fn() },
      message: { create, findMany: vi.fn().mockResolvedValue([]) },
      aiAgentChannel: { findFirst: async () => null, createMany: async () => ({ count: 0 }) }, aiAgent: { count: async () => 0, findFirst: async () => null, findMany: async () => [] }, aiAgentConfig: { findUnique: vi.fn().mockRejectedValue(new Error('sin conexión')) },
      account: { findUnique: vi.fn().mockResolvedValue({ planVenceEl: null }) },
    };
    const service = new InboxService(prisma as never, { toAccount: vi.fn() } as never, { publish: vi.fn() } as never, { touch: vi.fn() } as never, {} as never, {} as never);
    await expect(service.ingestInbound(mensaje, 'p1')).rejects.toThrow('sin conexión');
    expect(create).not.toHaveBeenCalled();
  });
});
