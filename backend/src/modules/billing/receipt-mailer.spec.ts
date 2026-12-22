import { ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ReceiptMailer } from './receipt-mailer.js';

// La máquina puede estar en cualquier zona: se fija UTC para que quitar la zona de Colombia del código se note.
process.env.TZ = 'UTC';
vi.mock('../../config/env.js', () => ({ env: () => ({ APP_URL: 'https://app.redzy.test' }) }));

// 21:00 del 6 de enero en Colombia, que en UTC ya es el 7: si se quita la zona horaria de Colombia, la prueba falla.
const pago = { accountId: 'acc1', paymentId: 'pago-1', amountCop: 80_000, periodEnd: new Date('2027-01-07T02:00:00Z') };

function montar(dueno: { email: string; name: string } | null = { email: 'dueno@empresa.test', name: 'Laura Pérez' }) {
  const users = { propietarioDe: vi.fn().mockResolvedValue(dueno) };
  const mail = { assertEnabled: vi.fn(), enviar: vi.fn().mockResolvedValue(undefined) };
  return { receipts: new ReceiptMailer(users as never, mail as never), users, mail };
}

describe('ReceiptMailer.sendReceipt', () => {
  it('manda el recibo solo al propietario de la cuenta que pagó', async () => {
    const { receipts, users, mail } = montar();
    await receipts.sendReceipt(pago);
    expect(users.propietarioDe).toHaveBeenCalledWith('acc1');
    expect(mail.enviar).toHaveBeenCalledTimes(1);
    expect(mail.enviar.mock.calls[0]![0]).toMatchObject({ to: 'dueno@empresa.test' });
  });

  it('el correo trae el valor en pesos, hasta cuándo cubre (día de Colombia) y la referencia', async () => {
    const { receipts, mail } = montar();
    await receipts.sendReceipt(pago);
    const correo = mail.enviar.mock.calls[0]![0];
    const detalle = Object.fromEntries(correo.detalle.map((d: { etiqueta: string; valor: string }) => [d.etiqueta, d.valor]));
    expect(detalle['Valor pagado']).toMatch(/80\.000/);
    expect(detalle['Valor pagado']).toContain('COP');
    expect(detalle['Cubre hasta']).toContain('6 de enero de 2027');
    expect(detalle['Referencia']).toBe('pago-1');
    expect(correo.subject).toMatch(/recibo/i);
    expect(correo.parrafos.join(' ')).toContain('Laura');
  });

  it('el botón lleva a «Mi suscripción», donde también queda el comprobante', async () => {
    const { receipts, mail } = montar();
    await receipts.sendReceipt(pago);
    expect(mail.enviar.mock.calls[0]![0].enlaces).toEqual([{ texto: 'Ver mis pagos', url: 'https://app.redzy.test/suscripcion' }]);
  });

  it('si la cuenta no tiene propietario activo falla: así el recibo no se marca como enviado', async () => {
    const { receipts, mail } = montar(null);
    await expect(receipts.sendReceipt(pago)).rejects.toThrow(/propietario/i);
    expect(mail.enviar).not.toHaveBeenCalled();
  });

  it('si el correo no está disponible (producción sin SMTP) falla y no intenta enviar', async () => {
    const { receipts, mail } = montar();
    mail.assertEnabled.mockImplementation(() => {
      throw new ServiceUnavailableException('no disponible');
    });
    await expect(receipts.sendReceipt(pago)).rejects.toThrow(ServiceUnavailableException);
    expect(mail.enviar).not.toHaveBeenCalled();
  });

  it('si el proveedor de correo falla, el error sube para que el recibo no quede como enviado', async () => {
    const { receipts, mail } = montar();
    mail.enviar.mockRejectedValue(new Error('sin red'));
    await expect(receipts.sendReceipt(pago)).rejects.toThrow('sin red');
  });
});
