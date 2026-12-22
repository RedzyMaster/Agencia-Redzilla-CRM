import { describe, expect, it, vi } from 'vitest';
import { AvisoError } from './soporte-whatsapp.client.js';
import { AvisosSoporteService } from './avisos-soporte.service.js';

type Fila = { id: string; accountId: string; tipo: string; periodo: string; estado: string; plantilla: string; error: string | null; externalId: string | null; intentos: number; enviadoAt: Date | null };
const SOLICITUD = { accountId: 'a1', tipo: 'cobro-abierto', periodo: '2027-01', plantilla: 'cobro_abierto', parametros: ['Sonrisa'] };

function armar(opts: { dueno?: { userId: string; whatsapp: string | null } | null; envio?: () => Promise<{ externalId: string; intentos: number }>; filas?: Fila[] } = {}) {
  const filas = [...(opts.filas ?? [])];
  let n = 0;
  const prisma = {
    avisoSoporte: {
      create: vi.fn(async ({ data }: { data: Pick<Fila, 'accountId' | 'tipo' | 'periodo' | 'plantilla'> }) => {
        if (filas.some((f) => f.accountId === data.accountId && f.tipo === data.tipo && f.periodo === data.periodo)) throw Object.assign(new Error('unique'), { code: 'P2002' });
        const f: Fila = { ...data, id: `n${++n}`, estado: 'PENDIENTE', error: null, externalId: null, intentos: 0, enviadoAt: null };
        filas.push(f);
        return f;
      }),
      findUnique: vi.fn(async ({ where }: { where: { accountId_tipo_periodo: { accountId: string; tipo: string; periodo: string } } }) => {
        const k = where.accountId_tipo_periodo;
        return filas.find((f) => f.accountId === k.accountId && f.tipo === k.tipo && f.periodo === k.periodo) ?? null;
      }),
      updateMany: vi.fn(async ({ where, data }: { where: { id: string; estado: { in: string[] } }; data: Partial<Fila> }) => {
        const f = filas.find((x) => x.id === where.id && where.estado.in.includes(x.estado));
        if (f) Object.assign(f, data);
        return { count: f ? 1 : 0 };
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<Fila> }) => {
        const f = filas.find((x) => x.id === where.id)!;
        Object.assign(f, data);
        return f;
      }),
      findMany: vi.fn(async () => filas.filter((f) => f.estado === 'SIN_NUMERO')),
    },
  };
  const users = { duenoDeCuenta: vi.fn(async () => (opts.dueno === undefined ? { userId: 'u1', whatsapp: '+573001234567' } : opts.dueno)) };
  const cliente = { enviarPlantilla: vi.fn(opts.envio ?? (async () => ({ externalId: 'wamid.1', intentos: 1 }))) };
  const tenancy = { nombresDe: vi.fn(async (ids: string[]) => ids.map((id) => ({ id, name: `Cuenta ${id}`, plan: 'Básico' }))) };
  const service = new AvisosSoporteService(prisma as never, users as never, cliente as never, tenancy as never);
  return { service, filas, prisma, users, cliente };
}

describe('AvisosSoporteService.avisar', () => {
  it('envía la plantilla al WhatsApp del dueño y deja el registro como ENVIADO', async () => {
    const { service, filas, cliente } = armar();
    await expect(service.avisar(SOLICITUD)).resolves.toEqual({ estado: 'ENVIADO' });
    expect(cliente.enviarPlantilla).toHaveBeenCalledWith({ to: '+573001234567', plantilla: 'cobro_abierto', idioma: 'es', parametros: ['Sonrisa'] });
    expect(filas[0]).toMatchObject({ accountId: 'a1', tipo: 'cobro-abierto', periodo: '2027-01', estado: 'ENVIADO', externalId: 'wamid.1', intentos: 1, error: null });
    expect(filas[0]!.enviadoAt).toBeInstanceOf(Date);
  });

  it('no repite el mismo aviso a la misma cuenta en el mismo período', async () => {
    const { service, cliente } = armar();
    await service.avisar(SOLICITUD);
    await expect(service.avisar(SOLICITUD)).resolves.toEqual({ estado: 'DUPLICADO' });
    expect(cliente.enviarPlantilla).toHaveBeenCalledTimes(1);
  });

  it('dos pedidos a la vez envían una sola vez', async () => {
    const { service, cliente } = armar();
    const [a, b] = await Promise.all([service.avisar(SOLICITUD), service.avisar(SOLICITUD)]);
    expect([a.estado, b.estado].sort()).toEqual(['DUPLICADO', 'ENVIADO']);
    expect(cliente.enviarPlantilla).toHaveBeenCalledTimes(1);
  });

  it('otro período o otro tipo sí se envía', async () => {
    const { service, cliente } = armar();
    await service.avisar(SOLICITUD);
    await service.avisar({ ...SOLICITUD, periodo: '2027-02' });
    await service.avisar({ ...SOLICITUD, tipo: 'corte' });
    expect(cliente.enviarPlantilla).toHaveBeenCalledTimes(3);
  });

  it('sin WhatsApp del dueño no envía y queda anotado como SIN_NUMERO', async () => {
    const { service, filas, cliente } = armar({ dueno: { userId: 'u1', whatsapp: null } });
    await expect(service.avisar(SOLICITUD)).resolves.toEqual({ estado: 'SIN_NUMERO' });
    expect(cliente.enviarPlantilla).not.toHaveBeenCalled();
    expect(filas[0]).toMatchObject({ estado: 'SIN_NUMERO', error: expect.stringMatching(/sin número/i) });
  });

  it('una cuenta sin dueño tampoco envía y queda SIN_NUMERO', async () => {
    const { service, cliente } = armar({ dueno: null });
    await expect(service.avisar(SOLICITUD)).resolves.toEqual({ estado: 'SIN_NUMERO' });
    expect(cliente.enviarPlantilla).not.toHaveBeenCalled();
  });

  it('un aviso SIN_NUMERO se envía más tarde, cuando el dueño ya dejó su número', async () => {
    const { service, filas, users, cliente } = armar({ dueno: { userId: 'u1', whatsapp: null } });
    await service.avisar(SOLICITUD);
    users.duenoDeCuenta.mockResolvedValueOnce({ userId: 'u1', whatsapp: '+573001234567' });
    await expect(service.avisar(SOLICITUD)).resolves.toEqual({ estado: 'ENVIADO' });
    expect(cliente.enviarPlantilla).toHaveBeenCalledTimes(1);
    expect(filas).toHaveLength(1);
    expect(filas[0]!.estado).toBe('ENVIADO');
  });

  it('si Meta falla queda FALLIDO con el motivo, y se puede volver a intentar', async () => {
    let falla = true;
    const { service, filas, cliente } = armar({
      envio: async () => {
        if (falla) throw new AvisoError('Meta no entregó el aviso: límite', true, 4);
        return { externalId: 'wamid.2', intentos: 1 };
      },
    });
    await expect(service.avisar(SOLICITUD)).resolves.toEqual({ estado: 'FALLIDO' });
    expect(filas[0]).toMatchObject({ estado: 'FALLIDO', error: 'Meta no entregó el aviso: límite', intentos: 4 });
    falla = false;
    await expect(service.avisar(SOLICITUD)).resolves.toEqual({ estado: 'ENVIADO' });
    expect(cliente.enviarPlantilla).toHaveBeenCalledTimes(2);
    expect(filas).toHaveLength(1);
  });

  it('un aviso que otro proceso está enviando (PENDIENTE) no se vuelve a enviar', async () => {
    const { service, cliente } = armar({ filas: [{ id: 'x', accountId: 'a1', tipo: 'cobro-abierto', periodo: '2027-01', estado: 'PENDIENTE', plantilla: 'cobro_abierto', error: null, externalId: null, intentos: 0, enviadoAt: null }] });
    await expect(service.avisar(SOLICITUD)).resolves.toEqual({ estado: 'DUPLICADO' });
    expect(cliente.enviarPlantilla).not.toHaveBeenCalled();
  });

  it('un error inesperado al enviar no se pierde: queda FALLIDO sin dejar el registro atascado en PENDIENTE', async () => {
    const { service, filas } = armar({ envio: async () => { throw new Error('boom'); } });
    await expect(service.avisar(SOLICITUD)).resolves.toEqual({ estado: 'FALLIDO' });
    expect(filas[0]!.estado).toBe('FALLIDO');
  });

  it('rechaza una solicitud sin período o sin tipo', async () => {
    const { service } = armar();
    await expect(service.avisar({ ...SOLICITUD, periodo: '' })).rejects.toThrow();
    await expect(service.avisar({ ...SOLICITUD, tipo: ' ' })).rejects.toThrow();
  });
});

describe('AvisosSoporteService.sinNumero', () => {
  it('lista los avisos sin número con el nombre de la empresa, para «Empresas»', async () => {
    const { service } = armar({ dueno: { userId: 'u1', whatsapp: null } });
    await service.avisar(SOLICITUD);
    await expect(service.sinNumero()).resolves.toEqual([expect.objectContaining({ accountId: 'a1', accountName: 'Cuenta a1', tipo: 'cobro-abierto', periodo: '2027-01' })]);
  });
});
