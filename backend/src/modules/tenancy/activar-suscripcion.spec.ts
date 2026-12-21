import { describe, expect, it, vi } from 'vitest';
import { TenancyService } from './tenancy.service.js';

const co = (s: string) => new Date(`${s.replace(' ', 'T')}:00-05:00`);

function montar(cuenta: { plan: string; planVenceEl: Date | null }) {
  const prisma = { account: { findUniqueOrThrow: vi.fn(async () => cuenta), update: vi.fn() }, broadcast: { updateMany: vi.fn() } };
  const tenancy = Object.create(TenancyService.prototype) as TenancyService;
  Object.assign(tenancy, { prisma, audit: { logFor: vi.fn() } });
  return { tenancy, prisma };
}
const escrito = (prisma: ReturnType<typeof montar>['prisma']) => (prisma.account.update.mock.calls[0]![0] as { data: { plan: string; planVenceEl: Date; planPeriodo: string } }).data;

describe('activarSuscripcion · lo que se escribe en la cuenta (P1)', () => {
  const ahora = co('2027-01-15 08:00');
  const febrero6 = co('2027-02-06 00:00');

  it('escribe la fecha guardada en el pago (día 6, 00:00 de Colombia) y la demo pasa a Básico', async () => {
    const { tenancy, prisma } = montar({ plan: 'Demo', planVenceEl: co('2027-01-18 08:00') });
    const r = await tenancy.activarSuscripcion('a1', febrero6, ahora);
    expect(escrito(prisma)).toEqual({ plan: 'Básico', planVenceEl: febrero6, planPeriodo: 'MENSUAL' });
    expect(r).toMatchObject({ plan: 'Básico', hasta: febrero6, eraDemo: true });
  });

  it('un plan que no es demo conserva su nombre', async () => {
    const { tenancy, prisma } = montar({ plan: 'Profesional', planVenceEl: co('2027-01-06 00:00') });
    await tenancy.activarSuscripcion('a1', febrero6, ahora);
    expect(escrito(prisma)).toMatchObject({ plan: 'Profesional', planVenceEl: febrero6 });
  });

  it('un pago pendiente anterior a P1 (sin fecha) calcula la fecha con el calendario', async () => {
    const { tenancy, prisma } = montar({ plan: 'Demo', planVenceEl: co('2027-01-18 08:00') });
    await tenancy.activarSuscripcion('a1', null, ahora);
    expect(escrito(prisma).planVenceEl).toEqual(febrero6);
    expect(escrito(prisma).plan).toBe('Básico');
  });

  it('un pago que llega tarde (la fecha guardada ya pasó) no deja la cuenta vencida: se calcula con la fecha de hoy', async () => {
    const { tenancy, prisma } = montar({ plan: 'Básico', planVenceEl: febrero6 });
    await tenancy.activarSuscripcion('a1', febrero6, co('2027-02-08 08:00'));
    expect(escrito(prisma).planVenceEl).toEqual(co('2027-03-06 00:00'));
  });

  it('un segundo enlace pendiente ya no retrocede un mes pagado: suma el mes siguiente', async () => {
    // Enlace B ya pagado dejó la cuenta en el 6 de marzo (pagada hasta febrero); llega el aviso del enlace A, guardado con el 6 de febrero.
    const { tenancy, prisma } = montar({ plan: 'Básico', planVenceEl: co('2027-03-06 00:00') });
    await tenancy.activarSuscripcion('a1', febrero6, co('2027-01-20 09:00'));
    expect(escrito(prisma).planVenceEl).toEqual(co('2027-04-06 00:00'));
  });

  it('una cuenta bloqueada que paga reinicia el plazo de sus difusiones; una al día no', async () => {
    const a = montar({ plan: 'Básico', planVenceEl: co('2027-01-06 00:00') });
    await a.tenancy.activarSuscripcion('a1', febrero6, ahora);
    expect(a.prisma.broadcast.updateMany).toHaveBeenCalled();
    const b = montar({ plan: 'Básico', planVenceEl: co('2027-02-06 00:00') });
    await b.tenancy.activarSuscripcion('a1', co('2027-03-06 00:00'), ahora);
    expect(b.prisma.broadcast.updateMany).not.toHaveBeenCalled();
  });
});
