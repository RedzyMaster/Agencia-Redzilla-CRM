import { describe, expect, it, vi } from 'vitest';
import { AgentService } from './agent.service.js';

/** El turno espera la lectura de los archivos del cliente; si no se puede leer, pasa a una persona. */
const audio = (id = 'm1') => ({ id, type: 'AUDIO', direction: 'INBOUND', body: null, payload: { kind: 'audio' }, attachment: { kind: 'AUDIO', readText: null } });
const conv = { id: 'c1', personId: 'p1', status: 'BOT', aiEnabled: true, aiState: 'ATTENDING', person: { name: 'Ana', qualification: [] }, referral: null };

async function turno(mensajes: unknown[], lectura: { ok: boolean; text?: string; reason?: string }) {
  const respuesta = { reply: 'Hasta las 6', handoff: false, handoffReason: null, summary: 'Resumen', score: 10, qualification: [], tags: [] };
  const inbox = { findForSystem: vi.fn(async () => conv), recentMessages: vi.fn(async () => mensajes), sendAsAi: vi.fn(), marcarSinResponder: vi.fn(async () => {}), updateForSystem: vi.fn() };
  const gateway = { bloqueada: vi.fn(async () => false), config: vi.fn(async () => ({ autoReply: true })), run: vi.fn(async () => ({ data: respuesta, model: 'mock' })) };
  const prisma = { account: { findUniqueOrThrow: vi.fn(async () => ({ name: 'Redzilla' })) } };
  const identity = { findById: vi.fn(async () => ({ qualification: [] })), updateFromAi: vi.fn() };
  const routing = { handoff: vi.fn() };
  const reader = { read: vi.fn(async () => lectura) };
  const agent = new AgentService(prisma as never, {} as never, gateway as never, inbox as never, identity as never, { catalog: vi.fn(async () => []), tagPersonByNames: vi.fn() } as never, {} as never, routing as never, { publish: vi.fn() } as never, {} as never, {} as never, { activeForPrompt: vi.fn(async () => []) } as never, { record: vi.fn() } as never, reader as never);
  await agent.runTurn('acc-1', 'c1', 'reply');
  return { inbox, gateway, routing, reader };
}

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
    const r = await turno([audio('viejo'), { id: 'x', type: 'TEXT', direction: 'OUTBOUND', body: 'Listo', payload: null }, { id: 'n', type: 'TEXT', direction: 'INBOUND', body: 'gracias', payload: null }], { ok: false, reason: 'x' });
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
