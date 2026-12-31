import { describe, expect, it, vi } from 'vitest';
import { InboxService } from './inbox.service.js';

/** El audio que llega no trae su duración (WhatsApp no la manda): se mide al recibirlo y se anota en la fila. */
function ogg(segundos: number): Buffer {
  const pagina = (granulo: bigint, datos: Buffer) => {
    const cab = Buffer.alloc(27);
    cab.write('OggS', 0, 'latin1');
    cab.writeBigUInt64LE(granulo, 6);
    cab[26] = 1;
    return Buffer.concat([cab, Buffer.from([datos.length]), datos]);
  };
  const head = Buffer.alloc(19);
  head.write('OpusHead', 0, 'latin1');
  head[8] = 1;
  head[9] = 1;
  head.writeUInt16LE(312, 10);
  return Buffer.concat([pagina(0n, head), pagina(BigInt(Math.round(segundos * 48000)) + 312n, Buffer.from('audio'))]);
}

const CUANDO = new Date('2026-12-30T10:00:00.000Z');

function preparar(opts: { fetch?: () => Promise<{ data: Uint8Array; mimeType: string }>; actualizadas?: number } = {}) {
  const prisma = {
    conversation: {
      findFirst: vi.fn().mockResolvedValue({ id: 'c1', channel: { id: 'ch1', type: 'WHATSAPP' } }),
      updateMany: vi.fn().mockResolvedValue({ count: opts.actualizadas ?? 1 }),
    },
    message: {
      findFirst: vi.fn().mockResolvedValue({ payload: { kind: 'voice' }, createdAt: CUANDO }),
      update: vi.fn().mockResolvedValue({}),
    },
  };
  const toAccount = vi.fn();
  const fetchMedia = vi.fn(opts.fetch ?? (async () => ({ data: ogg(32), mimeType: 'audio/ogg; codecs=opus' })));
  const channels = { adapter: () => ({ fetchMedia }), touch: vi.fn() };
  const service = new InboxService(prisma as never, { toAccount, toUser: vi.fn() } as never, {} as never, channels as never, {} as never, {} as never);
  const medir = () => (service as unknown as { medirAudioRecibido: (a: string, c: string, m: string, p: string) => Promise<void> }).medirAudioRecibido('acc-1', 'c1', 'm1', 'MEDIA-1');
  return { prisma, toAccount, fetchMedia, medir };
}

describe('Medir la duración de un audio recibido', () => {
  it('guarda los segundos en el mensaje y pone «Audio 0:32» en la fila, avisando a la pantalla', async () => {
    const { prisma, toAccount, fetchMedia, medir } = preparar();
    await medir();
    expect(fetchMedia).toHaveBeenCalledWith({ id: 'ch1', type: 'WHATSAPP' }, 'MEDIA-1');
    expect(prisma.message.update).toHaveBeenCalledWith({ where: { id: 'm1' }, data: { payload: { kind: 'voice', seconds: 32 } } });
    // Solo toca la fila si ese audio sigue siendo lo último del chat.
    expect(prisma.conversation.updateMany).toHaveBeenCalledWith({
      where: { id: 'c1', accountId: 'acc-1', lastMessageAt: CUANDO, lastMessagePreview: 'Audio' },
      data: { lastMessagePreview: 'Audio 0:32' },
    });
    expect(toAccount).toHaveBeenCalledWith('acc-1', 'conversation.updated', expect.anything());
  });

  it('si ya llegó otro mensaje después, no toca la fila ni avisa', async () => {
    const { toAccount, prisma, medir } = preparar({ actualizadas: 0 });
    await medir();
    expect(prisma.message.update).toHaveBeenCalled();
    expect(toAccount).not.toHaveBeenCalled();
  });

  it('si no se puede descargar el archivo, no rompe nada y la fila se queda en «Audio»', async () => {
    const { prisma, medir } = preparar({ fetch: async () => Promise.reject(new Error('Meta no responde')) });
    await expect(medir()).resolves.toBeUndefined();
    expect(prisma.message.update).not.toHaveBeenCalled();
    expect(prisma.conversation.updateMany).not.toHaveBeenCalled();
  });

  it('si el formato no se reconoce, no escribe nada', async () => {
    const { prisma, medir } = preparar({ fetch: async () => ({ data: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]), mimeType: 'audio/x-raro' }) });
    await medir();
    expect(prisma.message.update).not.toHaveBeenCalled();
  });
});

describe('Al recibir un audio', () => {
  function ingerir() {
    const prisma = {
      person: { findUnique: vi.fn().mockResolvedValue({ blockedAt: null }) },
      message: { findUnique: vi.fn().mockResolvedValue(null), findMany: vi.fn().mockResolvedValue([]), create: vi.fn().mockResolvedValue({ id: 'm1', type: 'AUDIO' }) },
      conversation: {
        findFirst: vi.fn().mockResolvedValue({ id: 'c1', status: 'OPEN', assigneeId: null, awaitingSince: null, referral: null }),
        update: vi.fn().mockResolvedValue({ id: 'c1' }),
      },
    };
    const service = new InboxService(prisma as never, { toAccount: vi.fn(), toUser: vi.fn() } as never, { publish: vi.fn() } as never, { touch: vi.fn() } as never, {} as never, {} as never);
    const medir = vi.spyOn(service as never, 'medirAudioRecibido' as never).mockResolvedValue(undefined as never);
    return { service, medir };
  }
  const base = { accountId: 'acc-1', channelId: 'ch-1', externalMessageId: 'wamid.A', from: { identifiers: [{ type: 'PHONE' as const, value: '57300' }] }, timestamp: '2026-12-30T10:00:00.000Z' };

  it('pide medirlo con el id del archivo en el canal', async () => {
    const { service, medir } = ingerir();
    await service.ingestInbound({ ...base, type: 'AUDIO', media: { kind: 'AUDIO', providerMediaId: 'MEDIA-9', mimeType: 'audio/ogg' } }, 'p1');
    expect(medir).toHaveBeenCalledWith('acc-1', 'c1', 'm1', 'MEDIA-9');
  });

  it('un mensaje de texto o una imagen no se miden', async () => {
    const { service, medir } = ingerir();
    await service.ingestInbound({ ...base, type: 'TEXT', body: 'Hola' }, 'p1');
    await service.ingestInbound({ ...base, externalMessageId: 'wamid.B', type: 'IMAGE', media: { kind: 'IMAGE', providerMediaId: 'MEDIA-2', mimeType: 'image/jpeg' } }, 'p1');
    expect(medir).not.toHaveBeenCalled();
  });
});
