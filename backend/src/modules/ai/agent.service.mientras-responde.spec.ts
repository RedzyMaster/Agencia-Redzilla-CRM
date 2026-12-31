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

describe('Descartar y volver a esperar', () => {
  const asesor = (mensajes: Mensaje[]) => mensajes.push({ id: `p${mensajes.length}`, type: 'TEXT', direction: 'OUTBOUND', senderType: 'USER', body: 'Ya te cuento', createdAt: new Date() } as Mensaje);

  it('si una persona contestó mientras pensaba y no hay nada más del cliente, no sale ni se agenda nada', async () => {
    const m = montar({ alPensar: (v) => void (v === 1 && asesor(m.mensajes)) });
    await m.agent.runTurn('acc-1', 'c1', 'reply');
    expect(m.inbox.sendAsAi).not.toHaveBeenCalled();
    expect(m.queue.add).not.toHaveBeenCalled();
  });

  it.each([0, 2])('si el cliente escribió después de la persona, se vuelve a esperar (con %i descartes ya hechos)', async (descartes) => {
    const m = montar({ alPensar: (v, escribe) => void (v === 1 && (asesor(m.mensajes), escribe('¿Y envían a Cali?'))) });
    await m.agent.runTurn('acc-1', 'c1', 'reply', descartes);
    expect(m.inbox.sendAsAi).not.toHaveBeenCalled();
    expect(m.queue.add).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['un toque de botón', 'Sí', { payload: { chosenId: `${FLOW_BUTTON_PREFIX}abc` } }],
    ['una llamada', 'Llamada entrante', { type: 'CALL' as const }],
    ['historial importado', 'Hola', { imported: true }],
    ['una nota del equipo', 'ojo', { type: 'NOTE' as never }],
    ['algo sin texto ni archivo legible', null, {}],
  ])('%s no hace descartar la respuesta', async (_caso, body, extra) => {
    const { agent, inbox, queue } = montar({ alPensar: (v, escribe) => void (v === 1 && escribe(body, extra)) });
    await agent.runTurn('acc-1', 'c1', 'reply');
    expect(inbox.sendAsAi).toHaveBeenCalledTimes(1);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('la espera cuenta desde el último mensaje del cliente', async () => {
    const { agent, gateway, queue } = montar({
      alPensar: (v, escribe) => {
        if (v !== 1) return;
        escribe('uno').createdAt = new Date(Date.now() - 60_000);
        escribe('dos').createdAt = new Date(Date.now() - 5_000);
      },
    });
    gateway.config.mockResolvedValue({ autoReply: true, trainingMode: false, replyDelaySeconds: 120 } as never);
    await agent.runTurn('acc-1', 'c1', 'reply');
    const { delay } = queue.add.mock.calls[0][2] as { delay: number };
    expect(delay).toBeGreaterThan(110_000);
    expect(delay).toBeLessThanOrEqual(115_000);
  });

  it('un mensaje durante la nueva espera reemplaza el turno agendado y conserva la cuenta', async () => {
    const { agent, queue } = montar();
    const quitar = vi.fn(async () => {});
    queue.getJob.mockImplementation((async (id: string) => (id === 'reply_c1_otra1' ? { isActive: async () => false, remove: quitar, data: { descartes: 1, pendientes: ['m9'] } } : undefined)) as never);
    await (agent as unknown as { debounce(k: string, a: string, c: string, d: number): Promise<void> }).debounce('reply', 'acc-1', 'c1', 1000);
    expect(quitar).toHaveBeenCalled();
    expect(queue.add).toHaveBeenCalledWith('reply', { accountId: 'acc-1', conversationId: 'c1', descartes: 1, pendientes: ['m9'] }, expect.objectContaining({ jobId: 'reply_c1' }));
  });

  it('lo pendiente que una persona ya contestó no se vuelve a contestar', async () => {
    const { agent, inbox, mensajes } = montar();
    mensajes.push({ id: 'b', type: 'TEXT', direction: 'INBOUND', body: 'B', createdAt: new Date() });
    asesor(mensajes);
    await agent.runTurn('acc-1', 'c1', 'reply', 1, ['b']);
    expect(inbox.sendAsAi).not.toHaveBeenCalled();
  });

  it('descartar en la segunda vuelta no pierde lo que la primera respuesta no vio', async () => {
    const { agent, inbox, queue, mensajes, gateway } = montar({ alPensar: (v, escribe) => void (v === 2 && escribe('C')) });
    inbox.sendAsAi.mockImplementationOnce(async () => {
      mensajes.push({ id: 'b', type: 'TEXT', direction: 'INBOUND', body: 'B', createdAt: new Date() });
      mensajes.push({ id: 'r', type: 'TEXT', direction: 'OUTBOUND', body: 'Respuesta 1', createdAt: new Date() });
    });
    await agent.runTurn('acc-1', 'c1', 'reply');
    expect(queue.add).toHaveBeenCalledWith('reply', expect.objectContaining({ pendientes: ['b'] }), expect.anything());
    // El turno reagendado vuelve a ver B como lo que falta por contestar, antes de C.
    await agent.runTurn('acc-1', 'c1', 'reply', 1, ['b']);
    expect(gateway.run.mock.calls.at(-1)![1].messages.at(-1)!.content).toBe('B\nC');
  });
});
