import { describe, expect, it, vi } from 'vitest';
import { BillingService } from './billing.service.js';
import { PAGO_CONFIRMADO, PAGO_FALLIDO } from './billing.constants.js';
import type { BoldEvent } from './bold-event.js';

const periodo = { aplicado: true, plan: 'Básico', desde: new Date('2027-03-10'), hasta: new Date('2027-04-06T05:00:00Z'), eraDemo: true };

function montar(row: Record<string, unknown> | null = { id: 'p1', accountId: 'acc1', status: 'PENDING', amountCop: 80_000, months: 1 }) {
  const prisma = {
    subscriptionPayment: {
      findUnique: vi.fn().mockResolvedValue(row),
      findFirst: vi.fn().mockResolvedValue(null),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn().mockResolvedValue({}),
      count: vi.fn().mockResolvedValue(0),
    },
  };
  const tenancy = { activarSuscripcion: vi.fn().mockResolvedValue(periodo) };
  const events = { emit: vi.fn() };
  const sender = { sendReceipt: vi.fn().mockResolvedValue(undefined) };
  const service = new BillingService(prisma as never, tenancy as never, { crearLink: vi.fn() } as never, events as never, sender as never);
  return { service, prisma, tenancy, events, sender };
}
const aprobado = (o: Partial<BoldEvent> = {}, total = 80_000): BoldEvent => ({ id: 'evt-1', type: 'SALE_APPROVED', data: { payment_id: 'bp-1', amount: { total }, metadata: { reference: 'ref-1' } }, ...o });

describe('BillingService.procesarAviso', () => {
  it('un pago aprobado activa la cuenta un mes, lo anota y avisa por el punto único', async () => {
    const { service, prisma, tenancy, events, sender } = montar();
    await service.procesarAviso(aprobado());
    expect(prisma.subscriptionPayment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'p1', status: { in: ['PENDING', 'REJECTED'] } }, data: expect.objectContaining({ status: 'APPROVED', boldEventId: 'evt-1' }) }));
    expect(tenancy.activarSuscripcion).toHaveBeenCalledWith('acc1', null);
    expect(events.emit).toHaveBeenCalledWith(PAGO_CONFIRMADO, expect.objectContaining({ accountId: 'acc1', paymentId: 'p1', primerPago: true, periodEnd: periodo.hasta }));
    expect(sender.sendReceipt).toHaveBeenCalled();
  });

  it('un aviso repetido no suma otro mes', async () => {
    const { service, prisma, tenancy, events } = montar();
    prisma.subscriptionPayment.updateMany.mockResolvedValue({ count: 0 });
    await service.procesarAviso(aprobado());
    expect(tenancy.activarSuscripcion).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('un aviso con un identificador ya usado en otro pago (choque único) se ignora sin sumar', async () => {
    const { service, prisma, tenancy } = montar();
    prisma.subscriptionPayment.updateMany.mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }));
    await service.procesarAviso(aprobado());
    expect(tenancy.activarSuscripcion).not.toHaveBeenCalled();
  });

  it('una referencia desconocida no activa nada', async () => {
    const { service, tenancy } = montar(null);
    await service.procesarAviso(aprobado());
    expect(tenancy.activarSuscripcion).not.toHaveBeenCalled();
  });

  // S3 · La documentación de Bold dice en un sitio que el aviso trae nuestra referencia y en otro que trae el código del enlace (LNK_…).
  it('si Bold avisa con el código del enlace (LNK_…) en vez de nuestra referencia, encuentra el pago por su enlace y lo activa', async () => {
    const { service, prisma, tenancy } = montar();
    prisma.subscriptionPayment.findUnique.mockResolvedValue(null);
    prisma.subscriptionPayment.findFirst.mockResolvedValue({ id: 'p1', accountId: 'acc1', status: 'PENDING', amountCop: 80_000, months: 1 });
    await service.procesarAviso(aprobado({ data: { payment_id: 'bp-1', amount: { total: 80_000 }, metadata: { reference: 'LNK_H7S4X2ABCD' } } }));
    const { where } = prisma.subscriptionPayment.findFirst.mock.calls[0]![0] as { where: { OR: unknown[] } };
    expect(where.OR).toEqual([{ checkoutUrl: { endsWith: '/LNK_H7S4X2ABCD' } }, { checkoutUrl: { contains: '/LNK_H7S4X2ABCD?' } }, { checkoutUrl: { contains: '/LNK_H7S4X2ABCD/' } }]);
    expect(tenancy.activarSuscripcion).toHaveBeenCalledWith('acc1', null);
  });

  it('un código de enlace que no es de ningún pago no activa nada', async () => {
    const { service, prisma, tenancy } = montar(null);
    await service.procesarAviso(aprobado({ data: { amount: { total: 80_000 }, metadata: { reference: 'LNK_NOEXISTE1' } } }));
    expect(prisma.subscriptionPayment.findFirst).toHaveBeenCalled();
    expect(tenancy.activarSuscripcion).not.toHaveBeenCalled();
  });

  it('solo se busca por enlace cuando la referencia tiene forma de código de enlace: nunca con texto libre', async () => {
    const { service, prisma } = montar(null);
    for (const reference of ['rz-no-existe', 'LNK_', 'LNK_a%b', 'LNK_a_b_c_d', 'LNK_a/bcdefg', 'xLNK_ABCDEF12', '%', 'LNK_abcdef%', 'LNK_abcdef12/x', 'LNK_abcdef12?', 'lnk_ABCDEF12']) {
      await service.procesarAviso(aprobado({ data: { amount: { total: 80_000 }, metadata: { reference } } }));
    }
    expect(prisma.subscriptionPayment.findFirst).not.toHaveBeenCalled();
  });

  it('acepta códigos de enlace cortos y con minúsculas (6 a 60 letras o números), y ni uno más', async () => {
    const { service, prisma } = montar(null);
    const probar = (reference: string) => service.procesarAviso(aprobado({ data: { amount: { total: 80_000 }, metadata: { reference } } }));
    await probar('LNK_abc123');
    await probar(`LNK_${'a'.repeat(60)}`);
    expect(prisma.subscriptionPayment.findFirst).toHaveBeenCalledTimes(2);
    await probar('LNK_abc12');
    await probar(`LNK_${'a'.repeat(61)}`);
    expect(prisma.subscriptionPayment.findFirst).toHaveBeenCalledTimes(2);
  });

  it('un cobro rechazado que llega con el código del enlace también se anota en su pago', async () => {
    const { service, prisma, events } = montar();
    prisma.subscriptionPayment.findUnique.mockResolvedValue(null);
    prisma.subscriptionPayment.findFirst.mockResolvedValue({ id: 'p1', accountId: 'acc1', status: 'PENDING', amountCop: 80_000, months: 1 });
    await service.procesarAviso({ id: 'evt-r', type: 'SALE_REJECTED', data: { payment_id: 'bp-1', metadata: { reference: 'LNK_H7S4X2ABCD' } } });
    expect(prisma.subscriptionPayment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'p1', status: 'PENDING' }, data: expect.objectContaining({ status: 'REJECTED' }) }));
    expect(events.emit).toHaveBeenCalledWith(PAGO_FALLIDO, expect.objectContaining({ paymentId: 'p1' }));
  });

  it('un aviso sin referencia no activa nada', async () => {
    const { service, prisma, tenancy } = montar();
    await service.procesarAviso({ id: 'e', type: 'SALE_APPROVED', data: { amount: { total: 80_000 } } });
    expect(prisma.subscriptionPayment.findUnique).not.toHaveBeenCalled();
    expect(tenancy.activarSuscripcion).not.toHaveBeenCalled();
  });

  it('si el monto no es el del pago, no activa, no avisa ni manda recibo, y lo deja marcado para revisar', async () => {
    const { service, prisma, tenancy, events, sender } = montar();
    await service.procesarAviso(aprobado({}, 1_000));
    expect(tenancy.activarSuscripcion).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
    expect(sender.sendReceipt).not.toHaveBeenCalled();
    expect(prisma.subscriptionPayment.updateMany).toHaveBeenCalledTimes(1);
    expect(prisma.subscriptionPayment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'MISMATCH', boldEventId: null, failureReason: 'El valor pagado no coincide' }) }));
  });

  it('un pago ya aprobado no pasa a «valor distinto» por un aviso posterior con otro valor', async () => {
    const { service, prisma, tenancy, events } = montar({ id: 'p1', accountId: 'acc1', status: 'APPROVED', amountCop: 80_000, months: 1 });
    await service.procesarAviso(aprobado({ id: 'evt-tarde' }, 1_000));
    // La marca solo se escribe si el pago no está aprobado: la condición va en la misma escritura, no en una lectura previa.
    expect(prisma.subscriptionPayment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'p1', status: { not: 'APPROVED' } } }));
    expect(prisma.subscriptionPayment.update).not.toHaveBeenCalled();
    expect(tenancy.activarSuscripcion).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('si la cuenta no se pudo actualizar, el pago vuelve a pendiente y el error sube para que Bold reintente', async () => {
    const { service, prisma, tenancy } = montar();
    tenancy.activarSuscripcion.mockRejectedValue(new Error('base caída'));
    await expect(service.procesarAviso(aprobado())).rejects.toThrow('base caída');
    expect(prisma.subscriptionPayment.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'p1' }, data: expect.objectContaining({ status: 'PENDING', boldEventId: null }) }));
  });

  it('un pago rechazado se anota y avisa; no activa nada', async () => {
    const { service, prisma, tenancy, events } = montar();
    await service.procesarAviso({ id: 'evt-2', type: 'SALE_REJECTED', data: { payment_id: 'bp-1', metadata: { reference: 'ref-1' } } });
    expect(prisma.subscriptionPayment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'REJECTED' }) }));
    expect(tenancy.activarSuscripcion).not.toHaveBeenCalled();
    expect(events.emit).toHaveBeenCalledWith(PAGO_FALLIDO, expect.objectContaining({ accountId: 'acc1' }));
  });

  it('un pago ya aprobado no se vuelve rechazado por un aviso tardío', async () => {
    const { service, prisma, events } = montar();
    prisma.subscriptionPayment.updateMany.mockResolvedValue({ count: 0 });
    await service.procesarAviso({ id: 'evt-3', type: 'SALE_REJECTED', data: { metadata: { reference: 'ref-1' } } });
    expect(prisma.subscriptionPayment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ status: 'PENDING' }) }));
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('otros tipos de aviso se ignoran', async () => {
    const { service, prisma } = montar();
    await service.procesarAviso({ id: 'e', type: 'VOID_APPROVED', data: { metadata: { reference: 'ref-1' } } });
    expect(prisma.subscriptionPayment.findUnique).not.toHaveBeenCalled();
  });

  it('si falla el correo del recibo, el pago sigue confirmado', async () => {
    const { service, sender, events } = montar();
    sender.sendReceipt.mockRejectedValue(new Error('sin correo'));
    await expect(service.procesarAviso(aprobado())).resolves.toBeUndefined();
    expect(events.emit).toHaveBeenCalledWith(PAGO_CONFIRMADO, expect.anything());
  });

  const anotaciones = (prisma: ReturnType<typeof montar>['prisma']) => prisma.subscriptionPayment.update.mock.calls.filter(([a]) => 'receiptSentAt' in (a as { data: object }).data);

  it('si el recibo sale, anota la hora de envío en ese pago', async () => {
    const { service, prisma } = montar();
    await service.procesarAviso(aprobado());
    expect(anotaciones(prisma)).toHaveLength(1);
    expect(anotaciones(prisma)[0]![0]).toMatchObject({ where: { id: 'p1' }, data: { receiptSentAt: expect.any(Date) } });
  });

  it('si el recibo no sale, NO se anota como enviado y el pago sigue aprobado', async () => {
    const { service, prisma, sender } = montar();
    sender.sendReceipt.mockRejectedValue(new Error('sin correo'));
    await service.procesarAviso(aprobado());
    expect(anotaciones(prisma)).toHaveLength(0);
    expect(prisma.subscriptionPayment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'APPROVED' }) }));
  });

  it('el registro del fallo no copia el mensaje del proveedor (puede traer la dirección de la persona)', async () => {
    const { service, sender } = montar();
    const aviso = vi.spyOn((service as unknown as { logger: { warn: (m: string) => void } }).logger, 'warn').mockImplementation(() => undefined);
    sender.sendReceipt.mockRejectedValue(new Error('Recipient address rejected: dueno@empresa.test'));
    await service.procesarAviso(aprobado());
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(String(aviso.mock.calls[0]![0])).not.toContain('dueno@empresa.test');
  });

  it('si el recibo sale pero falla anotar la hora, no dice que el recibo no salió', async () => {
    const { service, prisma } = montar();
    const aviso = vi.spyOn((service as unknown as { logger: { warn: (m: string) => void } }).logger, 'warn').mockImplementation(() => undefined);
    prisma.subscriptionPayment.update.mockImplementation(((a: { data: object }) => ('receiptSentAt' in a.data ? Promise.reject(new Error('bd')) : Promise.resolve({}))) as never);
    await expect(service.procesarAviso(aprobado())).resolves.toBeUndefined();
    expect(String(aviso.mock.calls[0]![0])).not.toContain('No se pudo enviar');
  });
});

describe('BillingService · cobro por calendario (P1)', () => {
  const cuenta = { id: 'acc1', name: 'Mi tienda', plan: 'Demo', planVenceEl: null as Date | null };
  const ahora = new Date('2027-01-15T13:00:00Z'); // 15 de enero, 08:00 en Colombia

  function conLink() {
    const m = montar();
    const crearLink = vi.fn().mockResolvedValue('https://bold.test/pay');
    const create = vi.fn().mockResolvedValue({ id: 'p9' });
    Object.assign(m.prisma.subscriptionPayment, { create });
    const service = new BillingService(m.prisma as never, m.tenancy as never, { crearLink } as never, m.events as never, m.sender as never);
    return { service, create, crearLink, prisma: m.prisma };
  }

  it('el enlace de Bold sale con el monto proporcional y el pago guarda período y fecha de corte', async () => {
    const { service, create, crearLink } = conLink();
    const r = await service.iniciarPago(cuenta, 80_000, ahora);
    expect(crearLink).toHaveBeenCalledWith(expect.objectContaining({ amountCop: 43_871 })); // 17 días de 31
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ amountCop: 43_871, months: 1, periodStart: ahora, periodEnd: new Date('2027-02-06T05:00:00Z') }) }));
    expect(r.cobro).toMatchObject({ montoCop: 43_871, primerPago: true, meses: 1, planVenceEl: new Date('2027-02-06T05:00:00Z') });
    expect(r.cobro.texto).toMatch(/17 días/);
  });

  it('faltando 7 días o menos el enlace lleva el pedazo más el mes siguiente, y dos meses', async () => {
    const { service, create, crearLink } = conLink();
    await service.iniciarPago(cuenta, 80_000, new Date('2027-01-25T13:00:00Z'));
    expect(crearLink).toHaveBeenCalledWith(expect.objectContaining({ amountCop: 18_065 + 80_000 }));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ months: 2, periodEnd: new Date('2027-03-06T05:00:00Z') }) }));
  });

  it('el precio viene de quien llama (el catálogo), no está escrito en el servicio', async () => {
    const { service, crearLink } = conLink();
    await service.iniciarPago({ ...cuenta, plan: 'Pro', planVenceEl: new Date('2027-02-06T05:00:00Z') }, 150_000, new Date('2027-02-02T13:00:00Z'));
    expect(crearLink).toHaveBeenCalledWith(expect.objectContaining({ amountCop: 150_000 }));
  });

  it('si Bold falla al crear el enlace, no queda un pago pendiente', async () => {
    const { service, crearLink, prisma } = conLink();
    crearLink.mockRejectedValue(new Error('Bold caído'));
    Object.assign(prisma.subscriptionPayment, { delete: vi.fn().mockResolvedValue({}) });
    await expect(service.iniciarPago(cuenta, 80_000, ahora)).rejects.toThrow('Bold caído');
    expect(prisma.subscriptionPayment.delete).toHaveBeenCalled();
  });

  it('al confirmar se guarda la fecha fijada en el pago (día 6, 00:00 de Colombia), no un mes sumado a la hora del pago', async () => {
    const periodEnd = new Date('2027-02-06T05:00:00Z');
    const { service, tenancy, prisma } = montar({ id: 'p1', accountId: 'acc1', status: 'PENDING', amountCop: 43_871, months: 1, periodStart: ahora, periodEnd });
    tenancy.activarSuscripcion.mockResolvedValue({ aplicado: true, plan: 'Básico', desde: ahora, hasta: periodEnd, eraDemo: true });
    await service.procesarAviso(aprobado({}, 43_871));
    expect(tenancy.activarSuscripcion).toHaveBeenCalledWith('acc1', periodEnd);
    expect(prisma.subscriptionPayment.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { periodStart: ahora, periodEnd } });
  });

  it('una cuenta en prueba paga proporcional aunque su fecha de fin de prueba esté a futuro', async () => {
    const { service, crearLink } = conLink();
    await service.iniciarPago({ ...cuenta, plan: 'Demo', planVenceEl: new Date('2027-01-18T13:00:00Z') }, 80_000, ahora);
    expect(crearLink).toHaveBeenCalledWith(expect.objectContaining({ amountCop: 43_871 })); // no 80.000 de febrero
  });

  it('al confirmar un día después se conserva el inicio del período guardado en el pago', async () => {
    const periodEnd = new Date('2027-02-06T05:00:00Z');
    const { service, tenancy, prisma } = montar({ id: 'p1', accountId: 'acc1', status: 'PENDING', amountCop: 43_871, months: 1, periodStart: ahora, periodEnd });
    tenancy.activarSuscripcion.mockResolvedValue({ aplicado: true, plan: 'Básico', desde: new Date('2027-01-16T13:00:00Z'), hasta: periodEnd, eraDemo: true });
    await service.procesarAviso(aprobado({}, 43_871));
    expect(prisma.subscriptionPayment.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { periodStart: ahora, periodEnd } });
  });

  it('un pago anterior a P1 (sin período guardado) escribe el que dejó la cuenta', async () => {
    const hasta = new Date('2027-02-06T05:00:00Z');
    const desde = new Date('2027-01-16T13:00:00Z');
    const { service, tenancy, prisma } = montar({ id: 'p1', accountId: 'acc1', status: 'PENDING', amountCop: 80_000, months: 1, periodStart: null, periodEnd: null });
    tenancy.activarSuscripcion.mockResolvedValue({ aplicado: true, plan: 'Básico', desde, hasta, eraDemo: true });
    await service.procesarAviso(aprobado());
    expect(tenancy.activarSuscripcion).toHaveBeenCalledWith('acc1', null);
    expect(prisma.subscriptionPayment.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { periodStart: desde, periodEnd: hasta } });
  });

  it('si el enlace ya no sirve para la cuenta, el pago queda a revisar: no se confirma, no avisa ni manda recibo', async () => {
    const { service, tenancy, prisma, events, sender } = montar({ id: 'p1', accountId: 'acc1', status: 'PENDING', amountCop: 43_871, months: 1, periodStart: ahora, periodEnd: new Date('2027-02-06T05:00:00Z') });
    tenancy.activarSuscripcion.mockResolvedValue({ aplicado: false });
    await service.procesarAviso(aprobado({}, 43_871));
    expect(prisma.subscriptionPayment.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: expect.objectContaining({ status: 'MISMATCH', failureReason: expect.stringContaining('revisar') }) });
    expect(prisma.subscriptionPayment.update).not.toHaveBeenCalledWith({ where: { id: 'p1' }, data: expect.objectContaining({ periodEnd: expect.anything() }) });
    expect(events.emit).not.toHaveBeenCalled();
    expect(sender.sendReceipt).not.toHaveBeenCalled();
  });

  it('si no se pudo dejar el pago a revisar, vuelve a pendiente y el error sube para que Bold reintente (nunca queda aprobado sin activar)', async () => {
    const { service, tenancy, prisma } = montar({ id: 'p1', accountId: 'acc1', status: 'PENDING', amountCop: 43_871, months: 1, periodStart: ahora, periodEnd: new Date('2027-02-06T05:00:00Z') });
    tenancy.activarSuscripcion.mockResolvedValue({ aplicado: false });
    prisma.subscriptionPayment.update.mockRejectedValueOnce(new Error('base caída')).mockResolvedValue({});
    await expect(service.procesarAviso(aprobado({}, 43_871))).rejects.toThrow('base caída');
    expect(prisma.subscriptionPayment.update).toHaveBeenLastCalledWith({ where: { id: 'p1' }, data: { status: 'PENDING', boldEventId: null, paidAt: null } });
  });
});
