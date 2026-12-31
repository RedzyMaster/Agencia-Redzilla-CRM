import { describe, expect, it, vi } from 'vitest';
import { FLOW_BUTTON_PREFIX } from '../inbox/inbox.types.js';
import { AgentService } from './agent.service.js';

// Lo que el cliente escribe mientras la IA contesta no agenda otro turno: el turno descarta lo que iba a decir y vuelve a
// esperar (dos veces como mucho); agotados los descartes, contesta y recoge lo nuevo en otra vuelta.
const CHAT = { id: 'c1', personId: 'p1', status: 'BOT', aiEnabled: true, aiState: 'ATTENDING', person: { name: 'Ana', qualification: [] }, referral: null };
const RESPUESTA = { handoff: false, handoffReason: null, summary: '', score: 0, qualification: [], tags: [] };

type Extra = { type?: 'TEXT' | 'AUDIO' | 'CALL'; body?: string | null; imported?: boolean; payload?: { chosenId?: string } };
type Mensaje = Extra & { id: string; direction: 'INBOUND' | 'OUTBOUND'; createdAt: Date };

function montar(opciones: { trainingMode?: boolean; alPensar?: (vuelta: number, escribe: (body: string | null, extra?: Extra) => Mensaje) => void } = {}) {
  const mensajes: Mensaje[] = [];
  const anota = (direction: Mensaje['direction'], body: string | null, extra: Extra = {}) => {
    const m: Mensaje = { id: `m${mensajes.length + 1}`, type: 'TEXT', direction, body, createdAt: new Date(Date.UTC(2026, 11, 29, 10, 0, mensajes.length)), ...extra };
    mensajes.push(m);
    return m;
  };
  const escribe = (body: string | null, extra?: Extra) => anota('INBOUND', body, extra);
  escribe('¿Precio?');
  const inbox = {
    findForSystem: vi.fn(async () => CHAT),
    recentMessages: vi.fn(async () => [...mensajes]),
    sendAsAi: vi.fn(async (_a: string, _c: string, body: string) => void anota('OUTBOUND', body)),
    updateForSystem: vi.fn(),
    marcarSinResponder: vi.fn(async () => {}),
  };
  let vuelta = 0;
  const gateway = {
    bloqueada: vi.fn(async () => false),
    config: vi.fn(async () => ({ autoReply: true, trainingMode: !!opciones.trainingMode })),
    run: vi.fn(async (_ctx: unknown, _pedido: { messages: { role: string; content: string }[] }) => {
      vuelta++;
      opciones.alPensar?.(vuelta, escribe);
      return { data: { ...RESPUESTA, reply: `Respuesta ${vuelta}` }, model: 'mock' };
    }),
  };
  const suggestions = { create: vi.fn() };
  const prisma = { aiAgentChannel: { findFirst: async () => null, createMany: async () => ({ count: 0 }) }, aiAgent: { count: async () => 0, findFirst: async () => null, findMany: async () => [] }, account: { findUniqueOrThrow: vi.fn(async () => ({ name: 'Redzilla' })) } };
  const identity = { findById: vi.fn(async () => ({ qualification: [] })), updateFromAi: vi.fn() };
  const queue = { getJob: vi.fn(async () => undefined), add: vi.fn() };
  const agent = new AgentService(prisma as never, {} as never, gateway as never, inbox as never, identity as never, { catalog: vi.fn(async () => []), tagPersonByNames: vi.fn() } as never, {} as never, {} as never, { publish: vi.fn() } as never, queue as never, suggestions as never, { activeForPrompt: vi.fn(async () => []) } as never, {} as never);
  return { agent, inbox, gateway, suggestions, mensajes, queue };
}

/** Lo que se le pidió contestar en esa vuelta: el último turno del historial que vio la IA. */
const pedido = (gateway: ReturnType<typeof montar>['gateway'], vuelta: number) => gateway.run.mock.calls[vuelta - 1][1].messages.at(-1);

describe('Mensajes que llegan mientras la IA contesta', () => {
  it('antes de contestar, si el cliente escribió descarta la respuesta y vuelve a esperar', async () => {
    const { agent, inbox, queue, mensajes } = montar({ alPensar: (v, escribe) => void (v === 1 && escribe('¿Y envían a Cali?')) });
    await agent.runTurn('acc-1', 'c1', 'reply');
    expect(inbox.sendAsAi).not.toHaveBeenCalled();
    expect(queue.add).toHaveBeenCalledWith('reply', { accountId: 'acc-1', conversationId: 'c1', descartes: 1 }, expect.objectContaining({ jobId: 'reply_c1_otra1' }));
    expect(mensajes).toHaveLength(2);
  });

  it('contesta otra vez, con lo nuevo al final, y lo deja contado hasta lograrlo', async () => {
    const { agent, inbox, gateway, mensajes } = montar({ alPensar: (v, escribe) => void (v === 1 && escribe('¿Y envían a Cali?')) });
    await agent.runTurn('acc-1', 'c1', 'reply', 2);
    expect(inbox.sendAsAi).toHaveBeenCalledTimes(2);
    expect(pedido(gateway, 2)).toEqual({ role: 'user', content: '¿Y envían a Cali?' });
    expect(inbox.marcarSinResponder).toHaveBeenCalledWith('acc-1', 'c1', mensajes[1].createdAt);
  });

  it('si nadie escribió mientras tanto contesta una sola vez', async () => {
    const { agent, inbox } = montar();
    await agent.runTurn('acc-1', 'c1', 'reply', 2);
    expect(inbox.sendAsAi).toHaveBeenCalledTimes(1);
    expect(inbox.marcarSinResponder).not.toHaveBeenCalled();
  });

  it('si el cliente no para de escribir se detiene, y lo pendiente queda contado', async () => {
    const { agent, inbox, gateway, mensajes } = montar({ alPensar: (v, escribe) => void escribe(`otra ${v}`) });
    await agent.runTurn('acc-1', 'c1', 'reply', 2);
    expect(gateway.run).toHaveBeenCalledTimes(4);
    const ultimo = mensajes.filter((m) => m.direction === 'INBOUND').at(-1)!;
    expect(inbox.marcarSinResponder).toHaveBeenLastCalledWith('acc-1', 'c1', ultimo.createdAt);
  });

  it('el toque de un botón de un flujo no pide otra respuesta', async () => {
    const { agent, inbox } = montar({ alPensar: (_v, escribe) => void escribe('Sí', { payload: { chosenId: `${FLOW_BUTTON_PREFIX}abc` } }) });
    await agent.runTurn('acc-1', 'c1', 'reply', 2);
    expect(inbox.sendAsAi).toHaveBeenCalledTimes(1);
  });

  it('un audio sin texto no pide otra respuesta a ciegas, y queda contado para una persona', async () => {
    const { agent, inbox, mensajes } = montar({ alPensar: (v, escribe) => void (v === 1 && escribe(null, { type: 'AUDIO' })) });
    await agent.runTurn('acc-1', 'c1', 'reply', 2);
    expect(inbox.sendAsAi).toHaveBeenCalledTimes(1);
    expect(inbox.marcarSinResponder).toHaveBeenCalledWith('acc-1', 'c1', mensajes[1].createdAt);
  });

  it.each([
    ['una llamada', 'Llamada entrante', { type: 'CALL' as const }],
    ['un mensaje viejo que entra al importar el historial', 'Hola de hace un mes', { imported: true }],
  ])('%s no se contesta ni cuenta', async (_caso, body, extra) => {
    const { agent, inbox } = montar({ alPensar: (v, escribe) => void (v === 1 && escribe(body, extra)) });
    await agent.runTurn('acc-1', 'c1', 'reply', 2);
    expect(inbox.sendAsAi).toHaveBeenCalledTimes(1);
    expect(inbox.marcarSinResponder).not.toHaveBeenCalled();
  });

  it('en entrenamiento rehace la propuesta para que incluya lo nuevo', async () => {
    const { agent, inbox, suggestions } = montar({ trainingMode: true, alPensar: (v, escribe) => void (v === 1 && escribe('¿Y envían a Cali?')) });
    await agent.runTurn('acc-1', 'c1', 'reply', 2);
    expect(suggestions.create).toHaveBeenCalledTimes(2);
    expect(inbox.sendAsAi).not.toHaveBeenCalled();
  });
});
