import { describe, expect, it, vi } from 'vitest';
import { AgentService } from './agent.service.js';

// A52: el turno se agenda al entrar el mensaje; si al correr la IA ya no contesta, el cliente no puede quedar sin contar.
const entra = { type: 'TEXT', direction: 'INBOUND', body: '¿Precio?' };
const delFlujo = { type: 'TEXT', direction: 'OUTBOUND', body: '¡Bienvenido!' };
const DE_LA_IA = { id: 'c1', personId: 'p1', status: 'BOT', aiEnabled: true, aiState: 'ATTENDING', person: { name: 'Ana', qualification: [] }, referral: null };

async function turno(modo: 'reply' | 'analyze', mensajes: unknown[], alEmpezar: Partial<typeof DE_LA_IA> = {}, alContestar: Partial<typeof DE_LA_IA> = alEmpezar) {
  const respuesta = { reply: 'Hola', handoff: false, handoffReason: null, summary: 'Resumen', score: 10, qualification: [], tags: [] };
  const findForSystem = vi.fn().mockResolvedValueOnce({ ...DE_LA_IA, ...alEmpezar }).mockResolvedValue({ ...DE_LA_IA, ...alContestar });
  const inbox = { findForSystem, recentMessages: vi.fn(async () => mensajes), sendAsAi: vi.fn(), updateForSystem: vi.fn(), marcarSinResponder: vi.fn(async () => {}) };
  const gateway = { bloqueada: vi.fn(async () => false), config: vi.fn(async () => ({ autoReply: true })), run: vi.fn(async () => ({ data: respuesta, model: 'mock' })) };
  const prisma = { aiAgentChannel: { findFirst: async () => null, createMany: async () => ({ count: 0 }) }, aiAgent: { count: async () => 0, findFirst: async () => null, findMany: async () => [] }, account: { findUniqueOrThrow: vi.fn(async () => ({ name: 'Redzilla' })) } };
  const identity = { findById: vi.fn(async () => ({ qualification: [] })), updateFromAi: vi.fn() };
  const agent = new AgentService(prisma as never, {} as never, gateway as never, inbox as never, identity as never, { catalog: vi.fn(async () => []), tagPersonByNames: vi.fn() } as never, {} as never, {} as never, { publish: vi.fn() } as never, {} as never, {} as never, { activeForPrompt: vi.fn(async () => []) } as never, {} as never);
  await agent.runTurn('acc-1', 'c1', modo);
  return inbox;
}

describe('Sin responder: cuando el turno de la IA no contesta', () => {
  it.each([
    ['un flujo le mandó un mensaje antes', [entra, delFlujo], {}],
    ['la pausaron antes de correr', [entra], { aiState: 'PAUSED' }],
  ])('avisa a la bandeja si %s', async (_caso, mensajes, chat) => {
    const inbox = await turno('reply', mensajes, chat);
    expect(inbox.sendAsAi).not.toHaveBeenCalled();
    expect(inbox.marcarSinResponder).toHaveBeenCalledWith('acc-1', 'c1');
  });

  it('avisa a la bandeja si la pausan mientras está pensando', async () => {
    const inbox = await turno('reply', [entra], {}, { aiState: 'PAUSED' });
    expect(inbox.sendAsAi).not.toHaveBeenCalled();
    expect(inbox.marcarSinResponder).toHaveBeenCalledWith('acc-1', 'c1');
  });

  it('no avisa si contesta', async () => {
    const inbox = await turno('reply', [entra]);
    expect(inbox.sendAsAi).toHaveBeenCalledOnce();
    expect(inbox.marcarSinResponder).not.toHaveBeenCalled();
  });
});
