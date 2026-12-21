import { describe, expect, it, vi } from 'vitest';
import { TenancyService } from './tenancy.service.js';

const co = (s: string) => new Date(`${s.replace(' ', 'T')}:00-05:00`);

function montar(cuenta: { plan: string; planVenceEl: Date | null }) {
  const prisma = { account: { findUniqueOrThrow: vi.fn(async () => cuenta), updateMany: vi.fn(async () => ({ count: 1 })) }, broadcast: { updateMany: vi.fn() } };
  const audit = { logFor: vi.fn() };
  const tenancy = Object.create(TenancyService.prototype) as TenancyService;
  Object.assign(tenancy, { prisma, audit });
  return { tenancy, prisma, audit };
}
const escrito = (prisma: ReturnType<typeof montar>['prisma']) => (prisma.account.updateMany.mock.calls[0]![0] as { data: { plan: string; planVenceEl: Date; planPeriodo: string } }).data;
const nadaEscrito = (m: ReturnType<typeof montar>) => {
  expect(m.prisma.account.updateMany).not.toHaveBeenCalled();
  expect(m.prisma.broadcast.updateMany).not.toHaveBeenCalled();
  expect(m.audit.logFor).not.toHaveBeenCalled();
};

describe('activarSuscripcion · activa exactamente lo que el enlace vendió (P1)', () => {
  const ahora = co('2027-01-15 08:00');
  const febrero6 = co('2027-02-06 00:00');

  it('escribe la fecha guardada en el pago (día 6, 00:00 de Colombia) y la demo pasa a Básico', async () => {
    const { tenancy, prisma, audit } = montar({ plan: 'Demo', planVenceEl: co('2027-01-18 08:00') });
    const r = await tenancy.activarSuscripcion('a1', febrero6, ahora);
    expect(audit.logFor).toHaveBeenCalledWith('a1', null, 'account.subscription_paid', 'Account', 'a1', { plan: 'Básico', hasta: febrero6.toISOString() });
    expect(escrito(prisma)).toEqual({ plan: 'Básico', planVenceEl: febrero6, planPeriodo: 'MENSUAL' });
    expect(r).toEqual({ aplicado: true, plan: 'Básico', desde: ahora, hasta: febrero6, eraDemo: true });
  });

  it('usa la fecha guardada aunque otro cálculo de hoy daría una distinta (la que la persona vio al pagar)', async () => {
    // Demo con fin de prueba el 12; enlace hecho el 10 con fecha 6 de febrero; se paga el 26 (hoy daría marzo).
    const { tenancy, prisma } = montar({ plan: 'Demo', planVenceEl: co('2027-01-12 08:00') });
    await tenancy.activarSuscripcion('a1', febrero6, co('2027-01-26 08:00'));
    expect(escrito(prisma).planVenceEl).toEqual(febrero6);
  });

  it('un plan que no es demo conserva su nombre', async () => {
    const { tenancy, prisma } = montar({ plan: 'Profesional', planVenceEl: co('2027-01-06 00:00') });
    await tenancy.activarSuscripcion('a1', febrero6, co('2027-01-03 08:00'));
    expect(escrito(prisma)).toMatchObject({ plan: 'Profesional', planVenceEl: febrero6 });
  });

  it('una cuenta que no es demo y no tiene fecha usa la fecha guardada', async () => {
    const { tenancy, prisma } = montar({ plan: 'Básico', planVenceEl: null });
    await tenancy.activarSuscripcion('a1', febrero6, ahora);
    expect(escrito(prisma).planVenceEl).toEqual(febrero6);
  });

  it('una demo cuya fecha es posterior a la guardada también activa (la prueba no cuenta como mes pagado)', async () => {
    const { tenancy, prisma } = montar({ plan: 'Demo', planVenceEl: co('2027-02-20 08:00') });
    await tenancy.activarSuscripcion('a1', febrero6, ahora);
    expect(escrito(prisma)).toMatchObject({ plan: 'Básico', planVenceEl: febrero6 });
  });

  it('un pago pendiente anterior a P1 (sin fecha) calcula la fecha con el calendario', async () => {
    const { tenancy, prisma } = montar({ plan: 'Demo', planVenceEl: co('2027-01-18 08:00') });
    const r = await tenancy.activarSuscripcion('a1', null, ahora);
    expect(escrito(prisma)).toMatchObject({ plan: 'Básico', planVenceEl: febrero6 });
    expect(r.aplicado).toBe(true);
  });

  it('un pago que llega tarde (la fecha guardada ya pasó) no activa nada: queda para revisar', async () => {
    const m = montar({ plan: 'Demo', planVenceEl: co('2027-01-18 08:00') });
    expect(await m.tenancy.activarSuscripcion('a1', febrero6, co('2027-02-10 08:00'))).toEqual({ aplicado: false });
    nadaEscrito(m);
  });

  it('justo en el instante del corte la fecha guardada ya no sirve', async () => {
    const m = montar({ plan: 'Básico', planVenceEl: null });
    expect(await m.tenancy.activarSuscripcion('a1', febrero6, febrero6)).toEqual({ aplicado: false });
    nadaEscrito(m);
  });

  it('un segundo enlace del mismo período (la cuenta ya está en esa fecha) no regala otro mes', async () => {
    const m = montar({ plan: 'Básico', planVenceEl: febrero6 });
    expect(await m.tenancy.activarSuscripcion('a1', febrero6, co('2027-01-20 09:00'))).toEqual({ aplicado: false });
    nadaEscrito(m);
  });

  it('un enlace viejo no retrocede una cuenta que ya está más adelante', async () => {
    const m = montar({ plan: 'Básico', planVenceEl: co('2027-03-06 00:00') });
    expect(await m.tenancy.activarSuscripcion('a1', febrero6, co('2027-01-20 09:00'))).toEqual({ aplicado: false });
    nadaEscrito(m);
  });

  it('una cuenta bloqueada que paga reinicia el plazo de sus difusiones; una al día no', async () => {
    const a = montar({ plan: 'Básico', planVenceEl: co('2027-01-06 00:00') });
    await a.tenancy.activarSuscripcion('a1', febrero6, ahora);
    expect(a.prisma.broadcast.updateMany).toHaveBeenCalledWith({ where: { accountId: 'a1', status: 'SENDING' }, data: { startedAt: ahora } });
    const b = montar({ plan: 'Básico', planVenceEl: febrero6 });
    await b.tenancy.activarSuscripcion('a1', co('2027-03-06 00:00'), ahora);
    expect(b.prisma.broadcast.updateMany).not.toHaveBeenCalled();
  });

  it('la escritura se condiciona a la fecha que se leyó, y si otro pago cambió la cuenta lanza para que Bold reintente', async () => {
    const m = montar({ plan: 'Básico', planVenceEl: co('2027-01-06 00:00') });
    await m.tenancy.activarSuscripcion('a1', febrero6, ahora);
    expect(m.prisma.account.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'a1', planVenceEl: co('2027-01-06 00:00') } }));
    const otro = montar({ plan: 'Básico', planVenceEl: co('2027-01-06 00:00') });
    otro.prisma.account.updateMany.mockResolvedValue({ count: 0 });
    await expect(otro.tenancy.activarSuscripcion('a1', febrero6, ahora)).rejects.toThrow(/cambió/);
    expect(otro.audit.logFor).not.toHaveBeenCalled();
  });

  it('si falla anotar el pago o reiniciar las difusiones, la cuenta ya quedó activa y no se lanza error (un reintento no la vería activada)', async () => {
    const m = montar({ plan: 'Básico', planVenceEl: co('2027-01-06 00:00') });
    m.audit.logFor.mockRejectedValue(new Error('base lenta'));
    await expect(m.tenancy.activarSuscripcion('a1', febrero6, ahora)).resolves.toMatchObject({ aplicado: true, hasta: febrero6 });
    const n = montar({ plan: 'Básico', planVenceEl: co('2027-01-06 00:00') });
    n.prisma.broadcast.updateMany.mockRejectedValue(new Error('base lenta'));
    await expect(n.tenancy.activarSuscripcion('a1', febrero6, ahora)).resolves.toMatchObject({ aplicado: true });
  });
});
