import { describe, expect, it, vi } from 'vitest';
import { AgentService } from './agent.service.js';

// A52: cualquier salida del turno sin haberle escrito al cliente avisa a la bandeja.
const entra = { type: 'TEXT', direction: 'INBOUND', body: '¿Precio?' };
const CHAT = { id: 'c1', personId: 'p1', status: 'BOT', aiEnabled: true, aiState: 'ATTENDING', person: { name: 'Ana', qualification: [] }, referral: null };
const RESPUESTA = { reply: 'Hola', handoff: false, handoffReason: null, summary: '', score: 0, qualification: [], tags: [] };

function montar(opciones: { reply?: string; trainingMode?: boolean; bloqueada?: boolean; falla?: Error } = {}) {
  const inbox = { findForSystem: vi.fn(async () => CHAT), recentMessages: vi.fn(async () => [entra]), sendAsAi: vi.fn(), updateForSystem: vi.fn(), marcarSinResponder: vi.fn(async () => {}) };
  const gateway = {
    bloqueada: vi.fn(async () => !!opciones.bloqueada),
    config: vi.fn(async () => ({ autoReply: true, trainingMode: !!opciones.trainingMode })),
    run: vi.fn(async () => {
      if (opciones.falla) throw opciones.falla;
      return { data: { ...RESPUESTA, reply: opciones.reply ?? RESPUESTA.reply }, model: 'mock' };
    }),
  };
  const prisma = { aiAgentChannel: { findFirst: async () => null, createMany: async () => ({ count: 0 }) }, aiAgent: { count: async () => 0, findFirst: async () => null, findMany: async () => [] }, account: { findUniqueOrThrow: vi.fn(async () => ({ name: 'Redzilla' })) } };
  const identity = { findById: vi.fn(async () => ({ qualification: [] })), updateFromAi: vi.fn() };
  const agent = new AgentService(prisma as never, {} as never, gateway as never, inbox as never, identity as never, { catalog: vi.fn(async () => []), tagPersonByNames: vi.fn() } as never, {} as never, {} as never, { publish: vi.fn() } as never, {} as never, { create: vi.fn() } as never, { activeForPrompt: vi.fn(async () => []) } as never, {} as never);
  return { agent, inbox };
}

describe('Sin responder: toda salida del turno sin escribirle al cliente', () => {
  it.each([
    ['la IA devuelve una respuesta vacía y no pasa a un asesor', { reply: '   ' }],
    ['la IA está en entrenamiento y solo propone', { trainingMode: true }],
    ['la cuenta quedó sin pagar antes de correr el turno', { bloqueada: true }],
  ])('avisa a la bandeja si %s', async (_caso, opciones) => {
    const { agent, inbox } = montar(opciones);
    await agent.runTurn('acc-1', 'c1', 'reply');
    expect(inbox.sendAsAi).not.toHaveBeenCalled();
    expect(inbox.marcarSinResponder).toHaveBeenCalledWith('acc-1', 'c1');
  });

  it('avisa a la bandeja si el turno falla, y el fallo se sigue viendo', async () => {
    const { agent, inbox } = montar({ falla: new Error('respuesta ilegible') });
    await expect(agent.runTurn('acc-1', 'c1', 'reply')).rejects.toThrow('respuesta ilegible');
    expect(inbox.marcarSinResponder).toHaveBeenCalledWith('acc-1', 'c1');
  });

  it('el análisis de un chat atendido por una persona no marca nada', async () => {
    const { agent, inbox } = montar({ reply: '' });
    await agent.runTurn('acc-1', 'c1', 'analyze');
    expect(inbox.marcarSinResponder).not.toHaveBeenCalled();
  });
});
