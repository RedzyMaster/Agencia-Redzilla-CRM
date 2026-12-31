import { describe, expect, it, vi } from 'vitest';
import { AgentService } from './agent.service.js';

/** El turno espera la lectura de los archivos del cliente; si no se puede leer, pasa a una persona. */
const audio = (id = 'm1') => ({ id, type: 'AUDIO', direction: 'INBOUND', body: null, payload: { kind: 'audio' }, attachment: { kind: 'AUDIO', readText: null } });
const conv = { id: 'c1', personId: 'p1', status: 'BOT', aiEnabled: true, aiState: 'ATTENDING', person: { name: 'Ana', qualification: [] }, referral: null };

type Opciones = { modo?: 'reply' | 'analyze'; alReleer?: Partial<typeof conv>; llegaMientras?: unknown };

async function turno(mensajes: unknown[], lectura: { ok: boolean; text?: string; reason?: string }, op: Opciones = {}) {
  const respuesta = { reply: 'Hasta las 6', handoff: false, handoffReason: null, summary: 'Resumen', score: 10, qualification: [], tags: [] };
  const chat = [...mensajes];
  const findForSystem = vi.fn().mockResolvedValueOnce(conv).mockResolvedValue({ ...conv, ...op.alReleer });
  const inbox = { findForSystem, recentMessages: vi.fn(async () => structuredClone(chat)), sendAsAi: vi.fn(), marcarSinResponder: vi.fn(async () => {}), updateForSystem: vi.fn() };
  const gateway = { bloqueada: vi.fn(async () => false), config: vi.fn(async () => ({ autoReply: true })), run: vi.fn(async () => {
    if (op.llegaMientras && gateway.run.mock.calls.length === 1) chat.push(op.llegaMientras);
    return { data: respuesta, model: 'mock' };
  }) };
  const prisma = { aiAgentChannel: { findFirst: async () => null, createMany: async () => ({ count: 0 }) }, aiAgent: { count: async () => 0, findFirst: async () => null, findMany: async () => [] }, account: { findUniqueOrThrow: vi.fn(async () => ({ name: 'Redzilla' })) } };
  const identity = { findById: vi.fn(async () => ({ qualification: [] })), updateFromAi: vi.fn() };
  const routing = { handoff: vi.fn() };
  const reader = { read: vi.fn(async () => lectura) };
  const agent = new AgentService(prisma as never, {} as never, gateway as never, inbox as never, identity as never, { catalog: vi.fn(async () => []), tagPersonByNames: vi.fn() } as never, {} as never, routing as never, { publish: vi.fn() } as never, {} as never, {} as never, { activeForPrompt: vi.fn(async () => []) } as never, { record: vi.fn() } as never, reader as never);
  // Sin descartes disponibles (2 ya gastados): lo que llegue mientras tanto se atiende en este mismo turno.
  await agent.runTurn('acc-1', 'c1', op.modo ?? 'reply', 2);
  return { inbox, gateway, routing, reader };
}

describe('Lo que el agente sabe, en la respuesta real y en la propuesta al asesor', () => {
  it('solo los archivos leídos de ese agente y esa cuenta llegan al modelo', async () => {
    const agente = { id: 'ag1', enabled: true, autoReply: true, trainingMode: false, testOnly: false, name: 'Ana', instructions: '', tone: null, knowledgeBase: '', qualificationCriteria: [], replyDelaySeconds: 0 };
    const findMany = vi.fn(async () => [{ name: 'precios.txt', readText: 'Corte: 30.000' }]);
    const run = vi.fn(async () => ({ data: { reply: 'ok', handoff: false, handoffReason: null, summary: '', score: 0, qualification: [], tags: [] }, model: 'mock' }));
    const prisma = { aiAgentChannel: { findFirst: async () => ({ agent: agente }) }, aiAgent: { count: async () => 1 }, aiAgentFile: { findMany }, account: { findUniqueOrThrow: async () => ({ name: 'R' }) } };
    const inbox = { findForSystem: vi.fn(async () => ({ ...conv, channelId: 'ch1' })), get: vi.fn(async () => ({ ...conv, channelId: 'ch1' })), recentMessages: vi.fn(async () => [{ id: 't', type: 'TEXT', direction: 'INBOUND', body: '¿precio?', payload: null }]), sendAsAi: vi.fn(), marcarSinResponder: vi.fn(async () => {}), updateForSystem: vi.fn() };
    const agent = new AgentService(prisma as never, {} as never, { bloqueada: vi.fn(async () => false), config: vi.fn(async () => ({})), run } as never, inbox as never, { findById: vi.fn(async () => ({ qualification: [] })), updateFromAi: vi.fn() } as never, { catalog: vi.fn(async () => []), tagPersonByNames: vi.fn() } as never, {} as never, { handoff: vi.fn() } as never, { publish: vi.fn() } as never, {} as never, {} as never, { activeForPrompt: vi.fn(async () => []) } as never, { record: vi.fn() } as never, {} as never);
    await agent.runTurn('acc-1', 'c1', 'reply');
    // El mismo orden que la pantalla usa para decir qué no cabe.
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { accountId: 'acc-1', agentId: 'ag1', use: 'KNOWLEDGE', OR: [{ status: 'READY' }, { kind: 'WEB' }] }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }));
    expect((run.mock.calls[0] as unknown as [unknown, { system: string }])[1].system).toContain('Corte: 30.000');
    const asesor = await (agent as unknown as { chatForAdvisor(a: string, c: string): Promise<{ ctx?: { files?: unknown[] } }> }).chatForAdvisor('acc-1', 'c1');
    expect(JSON.stringify(asesor)).toContain('Corte: 30.000');
  });
});

describe('Turno con archivos del cliente', () => {
  it('lee el audio antes de responder y el modelo recibe lo que dice', async () => {
    const r = await turno([audio()], { ok: true, text: '¿Hasta qué hora atienden?' });
    expect(r.reader.read).toHaveBeenCalledWith('acc-1', 'c1', 'm1');
    const enviado = JSON.stringify((r.gateway.run.mock.calls[0] as unknown[])[1]);
    expect(enviado).toContain('¿Hasta qué hora atienden?');
    expect(r.inbox.sendAsAi).toHaveBeenCalledOnce();
  });

  it('si no se puede leer, pasa a una persona con el motivo y no contesta a ciegas', async () => {
    const r = await turno([audio()], { ok: false, reason: 'El audio dura más de 5 minutos' });
    expect(r.gateway.run).not.toHaveBeenCalled();
    expect(r.inbox.sendAsAi).not.toHaveBeenCalled();
    expect(r.routing.handoff).toHaveBeenCalledWith('acc-1', 'c1', { reason: 'No se pudo leer un archivo del cliente: El audio dura más de 5 minutos' });
  });

  it('no relee los archivos que ya se contestaron', async () => {
    const r = await turno([audio('viejo'), { id: 'x', type: 'TEXT', direction: 'OUTBOUND', senderType: 'AI', body: 'Listo', payload: null }, { id: 'n', type: 'TEXT', direction: 'INBOUND', body: 'gracias', payload: null }], { ok: false, reason: 'x' });
    expect(r.reader.read).not.toHaveBeenCalled();
    expect(r.inbox.sendAsAi).toHaveBeenCalledOnce();
  });

  it('un sticker no se lee ni frena la respuesta', async () => {
    const sticker = { id: 's', type: 'IMAGE', direction: 'INBOUND', body: null, payload: { kind: 'sticker' }, attachment: { kind: 'IMAGE', readText: null } };
    const r = await turno([{ id: 't', type: 'TEXT', direction: 'INBOUND', body: 'hola', payload: null }, sticker], { ok: false, reason: 'x' });
    expect(r.reader.read).not.toHaveBeenCalled();
    expect(r.inbox.sendAsAi).toHaveBeenCalledOnce();
  });
});

const texto = (id: string, direction: string, extra: Record<string, unknown> = {}) => ({ id, type: 'TEXT', direction, body: 'hola', payload: null, ...extra });
const leidos = (r: { reader: { read: { mock: { calls: unknown[][] } } } }) => r.reader.read.mock.calls.map((c) => c[2]);

describe('Turno con archivos: casos de borde', () => {
  it('lee todos los archivos sin contestar, no solo el primero', async () => {
    const r = await turno([audio('a'), audio('b')], { ok: true, text: 'x' });
    expect(leidos(r)).toEqual(['a', 'b']);
  });

  it.each([
    ['un mensaje automático', texto('s', 'OUTBOUND', { senderType: 'SYSTEM' })],
    ['una nota del equipo', texto('n', 'OUTBOUND', { type: 'NOTE', senderType: 'USER' })],
  ])('%s después del archivo no lo da por contestado', async (_caso, despues) => {
    const r = await turno([audio('a'), despues, texto('t', 'INBOUND')], { ok: true, text: 'x' });
    expect(leidos(r)).toEqual(['a']);
  });

  it.each(['USER', 'AI'])('lo anterior a una respuesta de %s ya no se relee', async (senderType) => {
    const r = await turno([audio('a'), texto('r', 'OUTBOUND', { senderType }), texto('t', 'INBOUND')], { ok: true, text: 'x' });
    expect(leidos(r)).toEqual([]);
  });

  it('una respuesta que no llegó a salir no da el archivo por contestado', async () => {
    const r = await turno([audio('a'), texto('r', 'OUTBOUND', { senderType: 'USER', status: 'FAILED' }), texto('t', 'INBOUND')], { ok: true, text: 'x' });
    expect(leidos(r)).toEqual(['a']);
  });

  it('un archivo que llega mientras la IA contesta se lee en otra vuelta', async () => {
    const r = await turno([texto('t', 'INBOUND')], { ok: true, text: 'x' }, { llegaMientras: audio('tarde') });
    expect(leidos(r)).toEqual(['tarde']);
  });

  it('al solo analizar no se lee ni se pasa a nadie', async () => {
    const r = await turno([audio()], { ok: false, reason: 'x' }, { modo: 'analyze' });
    expect(r.reader.read).not.toHaveBeenCalled();
    expect(r.routing.handoff).not.toHaveBeenCalled();
  });

  it('si una persona tomó el chat mientras se leía, no se vuelve a pasar', async () => {
    const r = await turno([audio()], { ok: false, reason: 'x' }, { alReleer: { status: 'OPEN' } });
    expect(r.routing.handoff).not.toHaveBeenCalled();
  });

  it('cinco archivos juntos todavía se leen', async () => {
    const r = await turno(['1', '2', '3', '4', '5'].map((id) => audio(id)), { ok: true, text: 'x' });
    expect(r.reader.read).toHaveBeenCalledTimes(5);
    expect(r.routing.handoff).not.toHaveBeenCalled();
  });

  it('con demasiados archivos juntos pasa a una persona sin gastar en todos', async () => {
    const r = await turno(['1', '2', '3', '4', '5', '6'].map((id) => audio(id)), { ok: true, text: 'x' });
    expect(r.reader.read).not.toHaveBeenCalled();
    expect(r.routing.handoff).toHaveBeenCalledWith('acc-1', 'c1', { reason: 'El cliente envió demasiados archivos juntos' });
  });
});
