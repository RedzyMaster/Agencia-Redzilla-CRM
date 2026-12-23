import { ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { BillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';

vi.mock('../../config/env.js', () => ({ env: () => ({ APP_URL: 'http://localhost:3000' }) }));
vi.mock('../../common/context/tenant-context.js', () => ({ TenantContext: { current: () => ({ accountId: 'acc1' }) } }));

function controlador(precio: number | null) {
  const billing = { calcularCobro: vi.fn().mockReturnValue({ montoCop: 43_871 }), iniciarPago: vi.fn().mockResolvedValue({ id: 'p1', url: 'https://bold/p1' }), resumen: vi.fn().mockResolvedValue({ ok: true }) };
  const tenancy = { getCurrentAccount: vi.fn().mockResolvedValue({ id: 'acc1', name: 'Sonrisa', plan: 'Profesional' }) };
  const catalogo = { precioMensual: vi.fn().mockResolvedValue(precio) };
  const c = new BillingController(billing as never, tenancy as never, {} as never, catalogo as never);
  return { c, billing, catalogo };
}

describe('el precio que se cobra es el del plan de la cuenta (A6)', () => {
  it('«Pagar» cobra el precio del plan de la cuenta, el mismo que ve el equipo en «Empresas»', async () => {
    const { c, billing, catalogo } = controlador(150_000);
    await c.pagar();
    expect(catalogo.precioMensual).toHaveBeenCalledWith('Profesional');
    expect(billing.iniciarPago).toHaveBeenCalledWith(expect.objectContaining({ id: 'acc1', name: 'Sonrisa', plan: 'Profesional' }), 150_000);
  });

  it('un plan sin precio definido no se cobra: avisa con claridad y no crea ningún pago', async () => {
    const { c, billing } = controlador(null);
    await expect(c.pagar()).rejects.toBeInstanceOf(ConflictException);
    await expect(c.pagar()).rejects.toThrow(/precio de tu plan todavía no está definido/);
    expect(billing.iniciarPago).not.toHaveBeenCalled();
  });

  it('el resumen trae «cobro» (lo que se pagaría hoy) calculado con el precio del catálogo, o null sin precio', async () => {
    const con = controlador(80_000);
    expect(await con.c.resumen()).toMatchObject({ ok: true, cobro: { montoCop: 43_871 } });
    expect(con.billing.calcularCobro).toHaveBeenCalledWith(expect.objectContaining({ id: 'acc1' }), 80_000);
    expect(await controlador(null).c.resumen()).toMatchObject({ cobro: null });
  });

  it('el resumen de «Suscripción» trae el precio del plan (o null si está por definir)', async () => {
    const { c, billing } = controlador(null);
    await c.resumen();
    expect(billing.resumen).toHaveBeenCalledWith('acc1', null);
  });
});

describe('BillingService con el precio recibido (A6)', () => {
  it('crea el pago y el enlace de Bold con ese valor', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'p1' });
    const crearLink = vi.fn().mockResolvedValue('https://bold/p1');
    const prisma = { subscriptionPayment: { create, update: vi.fn() } };
    const service = new BillingService(prisma as never, {} as never, { crearLink } as never, {} as never);
    // 1 de enero, 08:00 en Colombia: el mes completo, así que el valor es el precio del plan tal cual.
    await service.iniciarPago({ id: 'acc1', name: 'Sonrisa', plan: 'Profesional', planVenceEl: null }, 150_000, new Date('2027-01-01T13:00:00Z'));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ accountId: 'acc1', amountCop: 150_000, months: 1 }) }));
    expect(crearLink).toHaveBeenCalledWith(expect.objectContaining({ amountCop: 150_000 }));
  });

  it('el resumen devuelve el precio que recibe', async () => {
    const prisma = { subscriptionPayment: { findMany: vi.fn().mockResolvedValue([]) } };
    const service = new BillingService(prisma as never, {} as never, {} as never, {} as never);
    expect(await service.resumen('acc1', 150_000)).toMatchObject({ precioMensualCop: 150_000, meses: 1 });
    expect(await service.resumen('acc1', null)).toMatchObject({ precioMensualCop: null });
  });
});
