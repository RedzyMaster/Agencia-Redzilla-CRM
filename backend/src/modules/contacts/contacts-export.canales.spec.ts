import { describe, expect, it, vi } from 'vitest';
import { TenantContext, type TenantScope } from '../../common/context/tenant-context.js';
import { ContactsExportMediaService } from './contacts-export-media.service.js';

describe('Canales por miembro al exportar contactos con mensajes', () => {
  it.each([
    ['limitado: solo los chats de sus canales', ['ch1'], { personId: 'p1', channelId: { in: ['ch1'] } }],
    ['sin límite: todos', undefined, { personId: 'p1' }],
  ])('%s', async (_n, canales, esperado) => {
    const findMany = vi.fn(async (_q: { where: { conversation: unknown } }) => []);
    const service = new ContactsExportMediaService({ message: { findMany } } as never, {} as never);
    const scope = { accountId: 'a1', userId: 'u1', role: 'MANAGER', isPlatformAdmin: false, canales } as TenantScope;
    await TenantContext.run(scope, () => service.armar([{ id: 'p1', name: 'Ana', phone: null }], { messages: true } as never));
    expect(findMany.mock.calls[0][0].where.conversation).toEqual(esperado);
  });
});
