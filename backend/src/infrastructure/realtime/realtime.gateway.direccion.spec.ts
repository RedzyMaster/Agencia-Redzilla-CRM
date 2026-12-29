import { beforeEach, describe, expect, it, vi } from 'vitest';

const config = { JWT_ACCESS_SECRET: 'x'.repeat(32), ADMIN_AUDIENCE_ENFORCED: true, NODE_ENV: 'production' };
vi.mock('../../config/env.js', () => ({ env: () => config }));

const { RealtimeGateway } = await import('./realtime.gateway.js');

const CLIENTES = 'redzy.ejemplo.test';
const ADMIN = `admin.${CLIENTES}`;
/** Así llega a la API, en producción, una petición que dio un rodeo por la web: otro `Host` y el original reenviado. */
const INTERNO = 'redzilla-backend:4000';

interface Conexion {
  aud?: 'admin' | 'cliente';
  host?: string;
  reenviado?: string;
  /** Pide además el tiempo real de una cuenta, que es para lo que sirve el socket. */
  cuenta?: boolean;
}

/** X6 · El tiempo real sigue la misma regla que las rutas: cada sesión en su dirección. */
function montar(o: Conexion) {
  const prisma = {
    user: { findUnique: vi.fn(async () => ({ id: 'u1', isPlatformAdmin: o.aud === 'admin', totpActivadoAt: new Date() })) },
    // Quien no es operador es miembro activo de la cuenta; el operador entró con su motivo: en su dirección, los dos recibirían la cuenta.
    membership: { findUnique: vi.fn(async () => (o.aud === 'admin' ? null : { id: 'm1', isActive: true })), updateMany: vi.fn(async () => ({ count: 1 })) },
    account: { findUnique: vi.fn(async () => ({ planVenceEl: null })) },
    auditLog: { findMany: vi.fn(async () => [{ action: 'account.entered', createdAt: new Date() }]) },
  };
  const jwt = { verifyAsync: vi.fn(async () => ({ sub: 'u1', ...(o.aud ? { aud: o.aud } : {}) })) };
  const g = new RealtimeGateway(jwt as never, prisma as never, { toAccount: vi.fn(), attach: vi.fn() } as never, { emit: vi.fn() } as never);
  const headers: Record<string, string> = {};
  if (o.host) headers.host = o.host;
  if (o.reenviado) headers['x-forwarded-host'] = o.reenviado;
  const client = { data: {} as Record<string, unknown>, handshake: { auth: { token: 't', ...(o.cuenta ? { accountId: 'a1' } : {}) }, headers }, join: vi.fn(async () => undefined), disconnected: false, disconnect: vi.fn() };
  return { g, client, prisma };
}
async function conectar(o: Conexion) {
  const c = montar(o);
  await c.g.handleConnection(c.client as never);
  const salas = c.client.join.mock.calls.map((x) => (x as unknown as string[])[0]);
  // El socket de un miembro deja una vigilancia y su presencia: se suelta para que la prueba no deje nada vivo.
  if (salas.includes('account:a1')) await c.g.handleDisconnect(c.client as never).catch(() => undefined);
  return { salas, cortado: c.client.disconnect.mock.calls.length > 0, consultoALaPersona: c.prisma.user.findUnique.mock.calls.length > 0 };
}
const ENTRA = { salas: ['user:u1'], cortado: false, consultoALaPersona: true };
const ENTRA_A_LA_CUENTA = { salas: ['user:u1', 'account:a1'], cortado: false, consultoALaPersona: true };
/** Fuera: ni su propia sala ni la de la cuenta, cortado, y sin llegar a consultar a la persona. */
const FUERA = { salas: [], cortado: true, consultoALaPersona: false };

describe('RealtimeGateway · cada sesión en su dirección (X6)', () => {
  beforeEach(() => {
    config.ADMIN_AUDIENCE_ENFORCED = true;
    config.NODE_ENV = 'production';
  });

  it('la sesión del administrador solo conecta por la dirección del administrador', async () => {
    expect(await conectar({ aud: 'admin', host: ADMIN })).toEqual(ENTRA);
    expect(await conectar({ aud: 'admin', host: CLIENTES })).toEqual(FUERA);
    expect(await conectar({ aud: 'admin' })).toEqual(FUERA);
  });

  it('la sesión de clientes (o un token sin audiencia) no conecta por la dirección del administrador', async () => {
    expect(await conectar({ aud: 'cliente', host: CLIENTES })).toEqual(ENTRA);
    expect(await conectar({ host: CLIENTES })).toEqual(ENTRA);
    expect(await conectar({ aud: 'cliente', host: ADMIN })).toEqual(FUERA);
    expect(await conectar({ host: ADMIN })).toEqual(FUERA);
  });

  it('pidiendo una cuenta es igual: fuera de su dirección no recibe ni un mensaje de ella', async () => {
    // En su dirección cada uno recibe la cuenta (el operador, con su motivo anotado; el cliente, por ser miembro)…
    expect(await conectar({ aud: 'admin', host: ADMIN, cuenta: true })).toEqual(ENTRA_A_LA_CUENTA);
    expect(await conectar({ aud: 'cliente', host: CLIENTES, cuenta: true })).toEqual(ENTRA_A_LA_CUENTA);
    // …y cruzados, no entran a ninguna sala.
    expect(await conectar({ aud: 'admin', host: CLIENTES, cuenta: true })).toEqual(FUERA);
    expect(await conectar({ aud: 'cliente', host: ADMIN, cuenta: true })).toEqual(FUERA);
    expect(await conectar({ host: ADMIN, cuenta: true })).toEqual(FUERA);
  });

  it('en producción X-Forwarded-Host no abre la dirección del administrador; fuera de producción es como llega desde la web', async () => {
    expect(await conectar({ aud: 'admin', host: CLIENTES, reenviado: ADMIN })).toEqual(FUERA);
    expect(await conectar({ aud: 'admin', host: CLIENTES, reenviado: ADMIN, cuenta: true })).toEqual(FUERA);
    config.NODE_ENV = 'development';
    expect(await conectar({ aud: 'admin', host: 'localhost:4338', reenviado: 'admin.localhost:3338' })).toEqual(ENTRA);
    expect(await conectar({ aud: 'admin', host: 'admin.localhost:4338' })).toEqual(ENTRA);
  });

  it('el rodeo por la web (Host interno y la dirección del administrador reenviada) no deja pasar ninguna de las dos sesiones', async () => {
    expect(await conectar({ aud: 'cliente', host: INTERNO, reenviado: ADMIN, cuenta: true })).toEqual(FUERA);
    expect(await conectar({ aud: 'admin', host: INTERNO, reenviado: ADMIN, cuenta: true })).toEqual(FUERA);
    // Y al revés: en la propia dirección del administrador, que lo reenviado diga «clientes» no deja pasar a un cliente.
    expect(await conectar({ aud: 'cliente', host: ADMIN, reenviado: CLIENTES, cuenta: true })).toEqual(FUERA);
    expect(await conectar({ aud: 'admin', host: ADMIN, reenviado: CLIENTES, cuenta: true })).toEqual(ENTRA_A_LA_CUENTA);
    // El mismo rodeo en la dirección de clientes no cambia nada para un cliente.
    expect(await conectar({ aud: 'cliente', host: INTERNO, reenviado: CLIENTES, cuenta: true })).toEqual(ENTRA_A_LA_CUENTA);
  });

  it('con el interruptor apagado las dos sesiones conectan por las dos direcciones, como antes', async () => {
    config.ADMIN_AUDIENCE_ENFORCED = false;
    expect(await conectar({ aud: 'admin', host: CLIENTES })).toEqual(ENTRA);
    expect(await conectar({ aud: 'cliente', host: ADMIN })).toEqual(ENTRA);
    expect(await conectar({ aud: 'admin' })).toEqual(ENTRA);
    expect(await conectar({ aud: 'admin', host: CLIENTES, cuenta: true })).toEqual(ENTRA_A_LA_CUENTA);
    expect(await conectar({ aud: 'cliente', host: ADMIN, cuenta: true })).toEqual(ENTRA_A_LA_CUENTA);
  });

  it('el tiempo real no da permisos de CORS en la dirección del administrador y sí, los de siempre, en la de clientes', async () => {
    const opciones = Reflect.getMetadata('websockets:gateway_options', RealtimeGateway) as { path: string; cors: (req: { headers: Record<string, string> }, cb: (e: Error | null, o: unknown) => void) => void };
    expect(opciones.path).toBe('/socket.io');
    const decidir = (headers: Record<string, string>) => new Promise((ok) => opciones.cors({ headers }, (_e, o) => ok(o)));
    expect(await decidir({ host: ADMIN })).toEqual({ origin: false });
    expect(await decidir({ host: INTERNO, 'x-forwarded-host': ADMIN })).toEqual({ origin: false });
    expect(await decidir({ host: ADMIN, 'x-forwarded-host': CLIENTES })).toEqual({ origin: false });
    expect(await decidir({ host: CLIENTES })).toEqual({ origin: true, credentials: true });
  });
});
