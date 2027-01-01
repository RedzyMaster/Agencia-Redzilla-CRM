import { RealtimeService } from './realtime.service.js';

/** Quién está conectado en una cuenta y los avisos de llamada (plan llamadas-fase-1-entrantes, T008; revisión: no mezclar cuentas). */
type Socket = { rooms: Set<string>; emit: ReturnType<typeof vi.fn> };
const socket = (...salas: string[]): Socket => ({ rooms: new Set(salas), emit: vi.fn() });

function servidorCon(sockets: Socket[]) {
  const emitSala = vi.fn();
  const server = {
    in: (sala: string) => ({ fetchSockets: async () => sockets.filter((s) => s.rooms.has(sala)) }),
    to: (sala: string) => {
      const emit = (...args: unknown[]) => emitSala(sala, ...args);
      return { emit, except: () => ({ emit }) };
    },
  };
  return { server, emitSala };
}
const servicio = (sockets: Socket[]) => {
  const r = servidorCon(sockets);
  const realtime = new RealtimeService();
  realtime.attach(r.server as never);
  return { realtime, ...r };
};

describe('RealtimeService.estaConectado', () => {
  it('con una pestaña de la persona en esa cuenta, está conectada', async () => {
    const { realtime } = servicio([socket('user:u1', 'account:A'), socket('user:u1', 'account:B')]);
    expect(await realtime.estaConectado('u1', 'A')).toBe(true);
  });

  it('con pestañas solo en otra cuenta no cuenta como conectada en esta', async () => {
    const { realtime } = servicio([socket('user:u1', 'account:B')]);
    expect(await realtime.estaConectado('u1', 'A')).toBe(false);
  });

  it('un socket sin cuenta no cuenta', async () => {
    const { realtime } = servicio([socket('user:u1')]);
    expect(await realtime.estaConectado('u1', 'A')).toBe(false);
  });

  it('sin sockets, de otra persona o sin servidor todavía, no está conectada', async () => {
    expect(await new RealtimeService().estaConectado('u1', 'A')).toBe(false);
    const { realtime } = servicio([socket('user:u2', 'account:A')]);
    expect(await realtime.estaConectado('u1', 'A')).toBe(false);
  });
});

describe('Avisos de llamada', () => {
  it('toUserEnCuenta solo llega a las pestañas de esa persona que están en esa cuenta', async () => {
    const enA = socket('user:u1', 'account:A');
    const enB = socket('user:u1', 'account:B');
    const deOtra = socket('user:u2', 'account:A');
    const { realtime } = servicio([enA, enB, deOtra]);
    await realtime.toUserEnCuenta('u1', 'A', 'call.incoming', { callId: 'c1' });
    expect(enA.emit).toHaveBeenCalledWith('call.incoming', { callId: 'c1' });
    expect(enB.emit).not.toHaveBeenCalled();
    expect(deOtra.emit).not.toHaveBeenCalled();
  });

  it('call.updated va a la sala de la cuenta', () => {
    const { realtime, emitSala } = servicio([]);
    realtime.toAccount('acc-1', 'call.updated', { callId: 'c1', estado: 'ENDED' });
    expect(emitSala).toHaveBeenCalledWith('account:acc-1', 'call.updated', { callId: 'c1', estado: 'ENDED' });
  });
});

describe('RealtimeService.cortarSoporte (X5)', () => {
  const deSoporte = (soporte: boolean, ...salas: string[]) => ({ rooms: new Set(salas), emit: vi.fn(), data: { soporte }, disconnect: vi.fn() });

  it('al salir corta solo las conexiones de soporte de ESE operador en ESA cuenta', async () => {
    const suya = deSoporte(true, 'user:op1', 'account:A');
    const suyaEnOtraPestana = deSoporte(true, 'user:op1', 'account:A');
    const enOtraCuenta = deSoporte(true, 'user:op1', 'account:B');
    const comoMiembro = deSoporte(false, 'user:op1', 'account:A');
    const otroOperador = deSoporte(true, 'user:op2', 'account:A');
    const delCliente = deSoporte(false, 'user:u9', 'account:A');
    const { realtime } = servicio([suya, suyaEnOtraPestana, enOtraCuenta, comoMiembro, otroOperador, delCliente] as never);
    await realtime.cortarSoporte({ userId: 'op1', accountId: 'A' });
    expect(suya.disconnect).toHaveBeenCalledWith(true);
    expect(suyaEnOtraPestana.disconnect).toHaveBeenCalledWith(true);
    for (const intacta of [enOtraCuenta, comoMiembro, otroOperador, delCliente]) expect(intacta.disconnect).not.toHaveBeenCalled();
  });

  it('sin servidor de tiempo real todavía, no falla', async () => {
    await expect(new RealtimeService().cortarSoporte({ userId: 'op1', accountId: 'A' })).resolves.toBeUndefined();
  });
});

describe('Canales por miembro en el tiempo real', () => {
  const limitado = () => ({ rooms: new Set(['limitados:A']), emit: vi.fn(), data: { canales: ['ch-1'] } });
  const pasar = () => new Promise((r) => setImmediate(r));

  it.each([
    ['un mensaje de su canal le llega', 'message.created', { conversationId: 'c1' }, 'ch-1', 1],
    ['uno de otro canal no', 'message.created', { conversationId: 'c1' }, 'ch-2', 0],
    ['un chat de otro canal tampoco', 'conversation.updated', { id: 'c1' }, 'ch-2', 0],
    ['si no se sabe el canal del chat, no se manda', 'message.created', { conversationId: 'c1' }, null, 0],
    ['lo que no es de un chat le llega', 'presence.updated', { userId: 'u9' }, null, 1],
  ] as const)('%s', async (_n, evento, datos, canal, veces) => {
    const s = limitado();
    const { realtime } = servicio([s as never]);
    realtime.canalDelChat = async () => canal;
    realtime.toAccount('A', evento, datos);
    await pasar();
    expect(s.emit).toHaveBeenCalledTimes(veces);
  });
});

describe('Canales por miembro: el aviso general', () => {
  it('se saca de la sala de la cuenta a quien tiene canales limitados', () => {
    const except = vi.fn(() => ({ emit: vi.fn() }));
    const realtime = new RealtimeService();
    realtime.attach({ to: () => ({ except }), in: () => ({ fetchSockets: async () => [] }) } as never);
    realtime.toAccount('A', 'message.created', { conversationId: 'c1' });
    expect(except).toHaveBeenCalledWith('limitados:A');
  });
});
