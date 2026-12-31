import { agenteDelChat, ajustesDeEstado, asignarCanalNuevo, estadoDe } from './agent-resolve.js';

const agente = (extra: Record<string, unknown> = {}) => ({ id: 'ag1', accountId: 'a', enabled: true, autoReply: true, trainingMode: false, testOnly: false, testPhones: [] as string[], ...extra });
const chat = { channelId: 'c1', personId: 'p1' };

function prisma({ link = null as unknown, total = 0, telefonos = [] as string[], agentes = [] as { id: string }[] } = {}) {
  return {
    aiAgentChannel: { findFirst: vi.fn().mockResolvedValue(link), createMany: vi.fn() },
    aiAgent: { count: vi.fn().mockResolvedValue(total), findMany: vi.fn().mockResolvedValue(agentes) },
    person: { findFirst: vi.fn().mockResolvedValue({ identifiers: telefonos.map((value) => ({ value })) }) },
  };
}
const fabrica = () => Promise.resolve('ajustes de la cuenta' as const);

describe('estado de un agente', () => {
  it.each([
    [{ enabled: false, autoReply: true, trainingMode: true, testOnly: true }, 'OFF'],
    [{ enabled: true, autoReply: true, trainingMode: false, testOnly: true }, 'TEST'],
    [{ enabled: true, autoReply: true, trainingMode: true, testOnly: false }, 'REVIEW'],
    [{ enabled: true, autoReply: true, trainingMode: false, testOnly: false }, 'ACTIVE'],
    [{ enabled: true, autoReply: false, trainingMode: false, testOnly: false }, 'ASSIST'],
  ])('%o es %s', (ajustes, estado) => expect(estadoDe(ajustes)).toBe(estado));

  it('poner un estado deja al agente en ese estado, venga de donde venga', () => {
    const base = { enabled: false, autoReply: false, trainingMode: true, testOnly: true };
    for (const e of ['OFF', 'TEST', 'REVIEW', 'ACTIVE'] as const) expect(estadoDe({ ...base, ...ajustesDeEstado(e) })).toBe(e);
  });
});

describe('qué agente atiende un chat', () => {
  it('el del canal', async () => {
    const p = prisma({ link: { agent: agente() }, total: 2 });
    await expect(agenteDelChat(p as never, 'a', chat, fabrica)).resolves.toMatchObject({ id: 'ag1' });
    expect(p.aiAgentChannel.findFirst).toHaveBeenCalledWith({ where: { channelId: 'c1', accountId: 'a' }, include: { agent: true } });
  });

  it('ninguno, si la cuenta tiene agentes y el canal no', async () => {
    await expect(agenteDelChat(prisma({ total: 1 }) as never, 'a', chat, fabrica)).resolves.toBeNull();
  });

  it('los ajustes de la cuenta, mientras no tenga agentes', async () => {
    await expect(agenteDelChat(prisma() as never, 'a', chat, fabrica)).resolves.toBe('ajustes de la cuenta');
  });

  it('en pruebas: un número registrado sí, otro no', async () => {
    const link = { agent: agente({ testOnly: true, testPhones: ['573001112233'] }) };
    await expect(agenteDelChat(prisma({ link, telefonos: ['+57 300 111 2233'] }) as never, 'a', chat, fabrica)).resolves.toMatchObject({ id: 'ag1' });
    await expect(agenteDelChat(prisma({ link, telefonos: ['+57 300 999 0000'] }) as never, 'a', chat, fabrica)).resolves.toBeNull();
    await expect(agenteDelChat(prisma({ link }) as never, 'a', chat, fabrica)).resolves.toBeNull();
  });
});

describe('canal nuevo', () => {
  it('queda con el agente si la cuenta tiene uno solo', async () => {
    const p = prisma({ agentes: [{ id: 'ag1' }] });
    await asignarCanalNuevo(p as never, 'a', 'c9');
    expect(p.aiAgentChannel.createMany).toHaveBeenCalledWith({ data: [{ channelId: 'c9', agentId: 'ag1', accountId: 'a' }], skipDuplicates: true });
  });

  it.each([[[]], [[{ id: 'ag1' }, { id: 'ag2' }]]])('con %j agentes no se asigna', async (agentes) => {
    const p = prisma({ agentes });
    await asignarCanalNuevo(p as never, 'a', 'c9');
    expect(p.aiAgentChannel.createMany).not.toHaveBeenCalled();
  });
});
