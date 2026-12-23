import { Injectable } from '@nestjs/common';
import { env } from '../../config/env.js';
import { MailService } from '../../infrastructure/mail/mail.service.js';
import { UsersService } from '../users/users.service.js';
import type { ReceiptSender } from './billing.constants.js';

const pesos = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });
const diaDeColombia = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' });

/**
 * S4 · Recibo del pago por correo, al propietario de la cuenta. Lo llama Cobro cuando el pago queda confirmado. Si no sale
 * (sin propietario, sin SMTP o el proveedor falla) lanza el error: Cobro no marca el recibo como enviado y el pago sigue válido.
 */
@Injectable()
export class ReceiptMailer implements ReceiptSender {
  constructor(
    private readonly users: UsersService,
    private readonly mail: MailService,
  ) {}

  async sendReceipt({ accountId, paymentId, amountCop, periodEnd }: Parameters<ReceiptSender['sendReceipt']>[0]): Promise<void> {
    this.mail.assertEnabled();
    const dueno = await this.users.propietarioDe(accountId);
    if (!dueno) throw new Error('La cuenta no tiene propietario activo para enviar el recibo');
    await this.mail.enviar({
      to: dueno.email,
      subject: 'Recibo de tu pago en Redzy',
      parrafos: [`Hola ${dueno.name.split(' ')[0]},`, 'Recibimos tu pago. ¡Gracias! Este es tu recibo.'],
      detalle: [
        { etiqueta: 'Valor pagado', valor: `$ ${pesos.format(amountCop)} COP` },
        { etiqueta: 'Cubre hasta', valor: diaDeColombia.format(periodEnd) },
        { etiqueta: 'Referencia', valor: paymentId },
      ],
      enlaces: [{ texto: 'Ver mis pagos', url: `${env().APP_URL}/suscripcion` }],
    });
  }
}
