import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { WebchatAdapter } from '../channels/adapters/simple.adapters.js';
import { motivoDeFallo } from './motivo-de-fallo.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { InboxService, MAX_ALMACENADO_POR_CUENTA } from '../inbox/inbox.service.js';
import { textoParaLaIa } from './agent.prompts.js';
import { AgentService } from './agent.service.js';
import { AiAgentFilesService } from './ai-agent-files.service.js';
import { AiSuggestionsService } from './ai-suggestions.service.js';

/** Lo que el agente envía: su lista, los topes, lo que pasa cuando algo falla y lo que se le recuerda. */
const conv = { id: 'c1', personId: 'p1', channelId: 'ch1', status: 'BOT', aiEnabled: true, aiState: 'ATTENDING', person: { name: 'Ana', qualification: [] }, referral: null };
const cosas = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `f${i + 1}`, kind: 'LOCATION', name: `cosa${i + 1}`, whenToSend: 'siempre' }));
const como = <T>(fn: () => Promise<T>) => TenantContext.run({ userId: 'u1', accountId: 'acc-1', role: 'OWNER', isPlatformAdmin: false }, fn);

function montar(op: { reply?: string; files?: string[]; lista?: number; modo?: object; salida?: string; alReleer?: object } = {}) {
  const agente = { id: 'ag1', enabled: true, autoReply: true, trainingMode: false, testOnly: false, name: 'Ana', instructions: '', tone: null, knowledgeBase: '', qualificationCriteria: [], replyDelaySeconds: 0, ...op.modo };
  const findMany = vi.fn(async ({ where }: { where: { use: string } }) => (where.use === 'SEND' ? cosas(op.lista ?? 5) : []));
  const prisma = { aiAgentChannel: { findFirst: async () => ({ agent: agente }) }, aiAgent: { count: async () => 1 }, aiAgentFile: { findMany }, aiSuggestion: { update: vi.fn() }, account: { findUniqueOrThrow: async () => ({ name: 'R' }) } };
  const data = { reply: op.reply ?? 'Claro', files: op.files ?? ['A1'], handoff: false, handoffReason: null, summary: '', score: 0, qualification: [], tags: [] };
  const gateway = { bloqueada: vi.fn(async () => false), config: vi.fn(async () => ({})), run: vi.fn(async () => ({ data, text: data.reply, model: 'mock' })) };
  const sendAgentFile = vi.fn(async () => ({ sent: true }));
  const inbox = {
    findForSystem: vi.fn().mockResolvedValueOnce(conv).mockResolvedValueOnce(conv).mockResolvedValue({ ...conv, ...op.alReleer }),
    get: vi.fn(async () => conv),
    recentMessages: vi.fn(async () => [{ id: 't', type: 'TEXT', direction: 'INBOUND', body: '¿precio?', payload: null }]),
    sendAsAi: vi.fn(async () => ({ status: op.salida ?? 'SENT' })),
    sendAgentFile,
    marcarSinResponder: vi.fn(async () => {}),
    updateForSystem: vi.fn(),
  };
  const routing = { handoff: vi.fn() };
  const suggestions = { create: vi.fn(async () => ({ id: 's1' })), pending: vi.fn(async () => ({ id: 's0', text: 'antes', source: 'BUTTON' })) };
  const agent = new AgentService(prisma as never, {} as never, gateway as never, inbox as never, { findById: vi.fn(async () => ({ qualification: [] })), updateFromAi: vi.fn() } as never, { catalog: vi.fn(async () => []), tagPersonByNames: vi.fn() } as never, {} as never, routing as never, { publish: vi.fn() } as never, {} as never, suggestions as never, { activeForPrompt: vi.fn(async () => []) } as never, { record: vi.fn() } as never, {} as never);
  const enviados = () => (sendAgentFile.mock.calls as unknown as [string, string, { name: string }][]).map((c) => c[2].name);
  return { agent, inbox, routing, suggestions, findMany, enviados };
}
const turno = (m: ReturnType<typeof montar>) => m.agent.runTurn('acc-1', 'c1', 'reply');

describe('El agente envía de su lista', () => {
  it('solo ofrece lo de ese agente y esa cuenta', async () => {
    const m = montar();
    await turno(m);
    expect(m.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { accountId: 'acc-1', agentId: 'ag1', use: 'SEND', status: 'READY', whenToSend: { not: null } } }));
  });

  it('manda como mucho 3 por respuesta', async () => {
    const m = montar({ files: ['A1', 'A2', 'A3', 'A4', 'A5'] });
    await turno(m);
    expect(m.enviados()).toEqual(['cosa1', 'cosa2', 'cosa3']);
  });

  it('si una persona toma el chat entre un archivo y otro, no sigue', async () => {
    const m = montar({ files: ['A1', 'A2'] });
    // La persona toma el chat mientras sale el primero.
    m.inbox.findForSystem.mockReset();
    m.inbox.findForSystem.mockImplementation(async () => ({ ...conv, ...(m.enviados().length ? { status: 'OPEN' } : {}) }));
    await turno(m);
    expect(m.enviados()).toEqual(['cosa1']);
  });

  it('si el texto no sale, no manda archivos sueltos y pasa a una persona', async () => {
    const m = montar({ salida: 'FAILED' });
    await turno(m);
    expect(m.enviados()).toEqual([]);
    expect(m.routing.handoff).toHaveBeenCalled();
  });

  it('si solo eligió archivos, va una frase que los acompaña', async () => {
    const m = montar({ reply: '' });
    await turno(m);
    expect(m.inbox.sendAsAi).toHaveBeenCalledWith('acc-1', 'c1', 'Te lo envío.', 'mock');
    expect(m.enviados()).toEqual(['cosa1']);
  });
});

describe('«Sugerir» y «Corregir» guardan los archivos en la propuesta', () => {
  it.each([
    ['Sugerir', (a: AgentService) => a.suggest('c1')],
    ['Corregir', (a: AgentService) => a.correct('c1', 'más corto', false)],
  ])('%s', async (_nombre, accion) => {
    const m = montar({ files: ['A2'] });
    await como(() => accion(m.agent) as Promise<unknown>);
    expect(m.suggestions.create).toHaveBeenCalledWith('acc-1', 'c1', expect.objectContaining({ fileIds: ['f2'] }));
    expect(m.inbox.sendAsAi).not.toHaveBeenCalled();
  });
});

describe('Al enviar la propuesta una persona', () => {
  async function aprobar(mensaje: { body: string; status?: string; payload?: object }, salida: { sent: boolean; reason?: string } = { sent: true }) {
    const inbox = {
      messageForSystem: vi.fn(async () => ({ id: 'm1', conversationId: 'c1', type: 'TEXT', clientId: null, status: 'SENT', payload: null, ...mensaje })),
      emitConversation: vi.fn(),
      sendAgentFile: vi.fn(async () => salida),
      addSystemNote: vi.fn(),
    };
    const prisma = {
      aiSuggestion: { findFirst: vi.fn(async () => ({ id: 's1', text: 'Claro, te paso el catálogo con los precios', fileIds: ['f1'] })), updateMany: vi.fn(async () => ({ count: 1 })) },
      aiAgentFile: { findMany: vi.fn(async () => [{ id: 'f1', name: 'catalogo' }]) },
    };
    const servicio = new AiSuggestionsService(prisma as never, inbox as never, { ejecutar: vi.fn() } as never);
    await servicio.onSent({ accountId: 'acc-1', payload: { conversationId: 'c1', messageId: 'm1', senderType: 'USER', userId: 'u1' } } as never);
    return inbox;
  }
  const editado = 'Claro, te paso el catálogo con los precios de hoy';

  it('editada y marcada como la propuesta: salen', async () => {
    expect((await aprobar({ body: editado, payload: { suggestionId: 's1' } })).sendAgentFile).toHaveBeenCalledOnce();
  });
  it('usada y alargada con mucho texto: salen igual', async () => {
    const body = 'Claro, te paso el catálogo con los precios. ' + 'Atendemos de lunes a sábado, escríbenos cuando quieras y con gusto agendamos una llamada para contarte cada detalle. '.repeat(3);
    expect((await aprobar({ body, payload: { suggestionId: 's1' } })).sendAgentFile).toHaveBeenCalledOnce();
  });
  it('parecida pero sin usar la propuesta: no salen', async () => {
    expect((await aprobar({ body: editado })).sendAgentFile).not.toHaveBeenCalled();
  });
  it('marcada con otra propuesta: no salen', async () => {
    expect((await aprobar({ body: editado, payload: { suggestionId: 's0' } })).sendAgentFile).not.toHaveBeenCalled();
  });
  it('si el texto falló, no salen y queda la nota', async () => {
    const inbox = await aprobar({ body: 'Claro, te paso el catálogo con los precios', status: 'FAILED' });
    expect(inbox.sendAgentFile).not.toHaveBeenCalled();
    expect(inbox.addSystemNote).toHaveBeenCalledOnce();
  });
  it('si un archivo falla, queda una nota con el motivo', async () => {
    const inbox = await aprobar({ body: 'Claro, te paso el catálogo con los precios' }, { sent: false, reason: 'El canal no lo aceptó' });
    expect(inbox.addSystemNote).toHaveBeenCalledWith('acc-1', 'c1', 'No se pudo enviar «catalogo»: El canal no lo aceptó');
  });
});

describe('Envío por el canal, memoria, cupo y lista', () => {
  const servicioDeBandeja = (prisma: object, storage: object = {}) => new InboxService(prisma as never, { toAccount: vi.fn(), toUser: vi.fn() } as never, { publish: vi.fn() } as never, {} as never, {} as never, storage as never);
  const lugar = { kind: 'LOCATION', name: 'El local', mimeType: null, sizeBytes: null, storageRef: null, lat: 1, lng: 2, address: null };

  it('un mensaje que el canal rechazó no cuenta como enviado', async () => {
    const inbox = servicioDeBandeja({});
    vi.spyOn(inbox, 'deliver').mockResolvedValue({ id: 'm', status: 'FAILED', error: 'Bloqueado' } as never);
    vi.spyOn(inbox, 'emitConversation').mockResolvedValue(undefined as never);
    await expect(inbox.sendAgentFile('acc-1', 'c1', lugar, { senderType: 'AI', aiModel: 'mock' })).resolves.toEqual({ sent: false, reason: 'Bloqueado' });
  });

  it('lo que no salió no se le recuerda a la IA como enviado', () => {
    const m = { type: 'IMAGE', direction: 'OUTBOUND', body: null, payload: { agentFile: 'catalogo' } } as never;
    expect(textoParaLaIa({ ...(m as object), status: 'SENT' } as never)).toBe('[Enviaste: catalogo]');
    expect(textoParaLaIa({ ...(m as object), status: 'FAILED' } as never)).not.toBe('[Enviaste: catalogo]');
  });

  it('lo ya enviado cuenta una sola vez en el espacio de la cuenta', async () => {
    const bytes = MAX_ALMACENADO_POR_CUENTA * 0.6;
    const fila = [{ storageRef: 'acc-1/video', _max: { sizeBytes: bytes } }];
    const inbox = servicioDeBandeja({ messageAttachment: { groupBy: async () => fila }, aiAgentFile: { groupBy: async () => fila } }, { save: async () => 'acc-1/nuevo' });
    await expect(inbox.reservarEspacioYGuardar('acc-1', new Uint8Array(10))).resolves.toBe('acc-1/nuevo');
  });

  const lista = (count: (a: { where: { use?: string } }) => Promise<number>) => {
    const prisma = { aiAgent: { count: async () => 1 }, aiAgentFile: { count, create: vi.fn(async () => ({ id: 'f1' })), findFirst: async ({ where }: { where: { name?: unknown } }) => (where.name ? null : { id: 'f1' }) } };
    return new AiAgentFilesService(prisma as never, {} as never, { reservarEspacioYGuardar: async () => 'acc-1/x', liberarEspacio: () => {} } as never, {} as never, { log: vi.fn() } as never, {} as never);
  };

  it('los 10 de «sabe» y los 10 de «envía» se cuentan aparte', async () => {
    // Diez cosas que sabe: todavía cabe la primera para enviar.
    const servicio = lista(async ({ where }) => (where.use === 'SEND' ? 0 : 10));
    await expect(como(() => servicio.addLocation('ag1', { name: 'El local', lat: 1, lng: 2 }))).resolves.toBeTruthy();
  });

  it('no deja subir para enviar un tipo que el agente no manda', async () => {
    const servicio = lista(async () => 0);
    const docx = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    await expect(como(() => servicio.uploadToSend('ag1', { data: Uint8Array.from([0x50, 0x4b, 3, 4]), mimeType: docx, fileName: 'a.docx' }))).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('Lo que ve el equipo y lo que ve el visitante', () => {
  it('un error interno no llega al equipo; el de una regla sí', () => {
    expect(motivoDeFallo(new Error('ENOENT: /srv/media/acc-1/x'))).toBe('No se pudo leer o entregar el archivo');
    expect(motivoDeFallo(new BadRequestException('La ventana de 24 h está cerrada'))).toBe('La ventana de 24 h está cerrada');
  });

  it('en el chat web una ubicación llega como enlace al mapa', async () => {
    const toUser = vi.fn();
    await new WebchatAdapter({ toUser } as never).send({ id: 'ch1' } as never, { recipient: 'v1' } as never, { type: 'LOCATION', body: 'El local', location: { latitude: 4.65, longitude: -74.05 } });
    expect(toUser.mock.calls[0][2].body).toBe('El local\nhttps://maps.google.com/?q=4.65,-74.05');
  });
});
