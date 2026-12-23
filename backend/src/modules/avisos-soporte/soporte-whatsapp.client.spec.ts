import { describe, expect, it, vi } from 'vitest';
import { LimitadorDeVelocidad, SoporteWhatsAppClient, type ConfigSoporte } from './soporte-whatsapp.client.js';

const CONFIG: ConfigSoporte = { phoneNumberId: '1234567890', accessToken: 'TOKEN-SECRETO-DE-PRUEBA', graphVersion: 'v23.0' };
const PEDIDO = { to: '+573001234567', plantilla: 'cobro_abierto', idioma: 'es', parametros: ['Sonrisa', '80.000'] };

const ok = (id = 'wamid.1') => new Response(JSON.stringify({ messages: [{ id }] }), { status: 200 });
const falla = (status: number, code: number, message = 'Rechazado') => new Response(JSON.stringify({ error: { code, message } }), { status });

function armar(respuestas: (Response | Error)[], config: ConfigSoporte | null = CONFIG) {
  const cola = [...respuestas];
  const fetchFn = vi.fn(async () => {
    const r = cola.shift();
    if (!r) throw new Error('sin respuesta preparada');
    if (r instanceof Error) throw r;
    return r;
  });
  const esperas: number[] = [];
  const sleep = vi.fn(async (ms: number) => { esperas.push(ms); });
  const cliente = new SoporteWhatsAppClient({ config: () => config, fetchFn: fetchFn as unknown as typeof fetch, sleep, limitador: new LimitadorDeVelocidad(1000, () => 0, async () => undefined) });
  return { cliente, fetchFn, esperas };
}

describe('SoporteWhatsAppClient', () => {
  it('envía la plantilla desde el número de soporte con el token del servidor', async () => {
    const { cliente, fetchFn } = armar([ok('wamid.ABC')]);
    await expect(cliente.enviarPlantilla(PEDIDO)).resolves.toEqual({ externalId: 'wamid.ABC', intentos: 1 });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://graph.facebook.com/v23.0/1234567890/messages');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer TOKEN-SECRETO-DE-PRUEBA');
    const cuerpo = JSON.parse(init.body as string);
    expect(cuerpo).toMatchObject({ messaging_product: 'whatsapp', to: '573001234567', type: 'template', template: { name: 'cobro_abierto', language: { code: 'es' } } });
    expect(cuerpo.template.components).toEqual([{ type: 'body', parameters: [{ type: 'text', text: 'Sonrisa' }, { type: 'text', text: '80.000' }] }]);
  });

  it('sin configurar el número de soporte no envía nada y lo dice claro', async () => {
    const { cliente, fetchFn } = armar([], null);
    await expect(cliente.enviarPlantilla(PEDIDO)).rejects.toMatchObject({ reintentable: false, message: expect.stringMatching(/sin configurar/i) });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('si Meta falla de forma pasajera (500, límite o red) reintenta con espera creciente', async () => {
    const { cliente, fetchFn, esperas } = armar([falla(500, 1), new Error('red caída'), falla(429, 130429), ok()]);
    await expect(cliente.enviarPlantilla(PEDIDO)).resolves.toMatchObject({ externalId: 'wamid.1', intentos: 4 });
    expect(fetchFn).toHaveBeenCalledTimes(4);
    expect(esperas).toEqual([1000, 3000, 9000]);
  });

  it('se rinde tras el máximo de intentos y devuelve un motivo en español', async () => {
    const { cliente, fetchFn } = armar([falla(500, 1), falla(500, 1), falla(500, 1), falla(500, 1)]);
    await expect(cliente.enviarPlantilla(PEDIDO)).rejects.toMatchObject({ intentos: 4 });
    expect(fetchFn).toHaveBeenCalledTimes(4);
  });

  it('un rechazo definitivo (plantilla que no existe, token malo) no se reintenta', async () => {
    const { cliente, fetchFn, esperas } = armar([falla(400, 132001, 'Template name does not exist')]);
    await expect(cliente.enviarPlantilla(PEDIDO)).rejects.toMatchObject({ reintentable: false, intentos: 1 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(esperas).toEqual([]);
  });

  it('el error nunca deja ver el token ni el número completo', async () => {
    const { cliente } = armar([falla(400, 190, 'Invalid token TOKEN-SECRETO-DE-PRUEBA para +573001234567')]);
    const e = await cliente.enviarPlantilla(PEDIDO).catch((x: Error) => x);
    expect((e as Error).message).not.toContain('TOKEN-SECRETO-DE-PRUEBA');
    expect((e as Error).message).not.toContain('573001234567');
  });
});

describe('LimitadorDeVelocidad', () => {
  it('deja pasar un aviso cada tanto: el segundo espera lo que falta del intervalo', async () => {
    let ahora = 1000;
    const esperas: number[] = [];
    const lim = new LimitadorDeVelocidad(100, () => ahora, async (ms) => { esperas.push(ms); ahora += ms; });
    await lim.esperarTurno();
    await lim.esperarTurno();
    await lim.esperarTurno();
    expect(esperas).toEqual([100, 100]);
  });
});
