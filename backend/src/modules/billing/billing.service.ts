import { Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { env } from '../../config/env.js';
import { TenancyService } from '../tenancy/tenancy.service.js';
import { calcularCobro } from '../tenancy/cobro-calendario.js';
import { esPlanDemo } from '../tenancy/suscripcion.js';
import { BoldClient } from './bold.client.js';
import type { BoldEvent } from './bold-event.js';
import {
  MESES_POR_PAGO,
  PAGO_CONFIRMADO,
  PAGO_FALLIDO,
  RECEIPT_SENDER,
  type PagoConfirmadoEvento,
  type PagoFallidoEvento,
  type ReceiptSender,
} from './billing.constants.js';

const PUBLICO = { id: true, status: true, amountCop: true, months: true, periodStart: true, periodEnd: true, paidAt: true, createdAt: true, failureReason: true } as const;

/** Código de un enlace de pago de Bold: `LNK_` y solo letras y números (sin comodines de búsqueda ni separadores de dirección). */
const CODIGO_DE_ENLACE = /^LNK_[A-Za-z0-9]{6,60}$/;

/** Cobro de la suscripción con Bold (A3). Este módulo es el dueño de los pagos; la cuenta solo se toca por TenancyService. */
@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenancy: TenancyService,
    private readonly bold: BoldClient,
    private readonly events: EventEmitter2,
    @Optional() @Inject(RECEIPT_SENDER) private readonly receipts?: ReceiptSender,
  ) {}

  /** Precio (el de su plan, null si está por definir) y últimos pagos de la cuenta: el comprobante que ve la persona. */
  async resumen(accountId: string, precioMensualCop: number | null) {
    const pagos = await this.prisma.subscriptionPayment.findMany({ where: { accountId, status: { not: 'PENDING' } }, orderBy: { createdAt: 'desc' }, take: 100, select: PUBLICO });
    return { precioMensualCop, meses: MESES_POR_PAGO, pagos };
  }

  /**
   * A6 · Todos los pagos de suscripción de una cuenta, para el equipo de Redzy (los pendientes y fallidos también: ahí se ve
   * un pago que no llegó o que Bold avisó con otro valor). Solo lo lee la ruta del operador. Sin el enlace de pago.
   */
  async historialDePagos(accountId: string) {
    if (!(await this.tenancy.existe(accountId))) throw new NotFoundException('No encontramos esa empresa');
    const items = await this.prisma.subscriptionPayment.findMany({
      where: { accountId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { ...PUBLICO, reference: true, boldPaymentId: true },
    });
    return { items };
  }

  /** Un solo comprobante de la cuenta; otra cuenta no lo ve. */
  comprobante(accountId: string, id: string) {
    return this.prisma.subscriptionPayment.findFirst({ where: { id, accountId }, select: PUBLICO });
  }

  /**
   * Lo que se cobra hoy a una cuenta y hasta cuándo queda activa (P1). Es la misma cuenta que usa «Pagar», así la pantalla
   * muestra exactamente lo que después cobra el enlace. El precio viene del catálogo de planes.
   */
  calcularCobro(cuenta: { plan: string; planVenceEl: Date | null }, precioMensualCop: number, ahora = new Date()) {
    return calcularCobro({ ahora, planVenceEl: cuenta.planVenceEl, precioMensualCop, esDemo: esPlanDemo(cuenta.plan) });
  }

  /**
   * «Pagar»: deja un pago pendiente por lo que toca según el calendario (P1) y devuelve la dirección del pago de Bold. El monto, el período
   * y la fecha de corte quedan fijados aquí: si la persona paga más tarde, se activa justo lo que vio, y el valor que avisa Bold coincide.
   */
  async iniciarPago(cuenta: { id: string; name: string; plan: string; planVenceEl: Date | null }, precioMensualCop: number, ahora = new Date()) {
    const accountId = cuenta.id;
    const cobro = this.calcularCobro(cuenta, precioMensualCop, ahora);
    const reference = `rz-${accountId}-${randomBytes(6).toString('hex')}`;
    const pago = await this.prisma.subscriptionPayment.create({
      data: { accountId, reference, amountCop: cobro.montoCop, months: cobro.meses, periodStart: cobro.periodo.desde, periodEnd: cobro.planVenceEl },
      select: { id: true },
    });
    try {
      const url = await this.bold.crearLink({
        reference,
        amountCop: cobro.montoCop,
        description: `Suscripción mensual Redzy · ${cuenta.name}`.slice(0, 100),
        callbackUrl: `${env().APP_URL}/suscripcion?pago=${pago.id}`,
      });
      await this.prisma.subscriptionPayment.update({ where: { id: pago.id }, data: { checkoutUrl: url } });
      return { id: pago.id, url, cobro: { montoCop: cobro.montoCop, meses: cobro.meses, primerPago: cobro.primerPago, planVenceEl: cobro.planVenceEl, texto: cobro.texto } };
    } catch (e) {
      await this.prisma.subscriptionPayment.delete({ where: { id: pago.id } }).catch(() => undefined);
      throw e;
    }
  }

  /**
   * Aviso de Bold con la firma ya verificada. Es el ÚNICO camino que activa una cuenta; la vuelta del navegador nunca lo hace.
   * Idempotente: el pago solo pasa de pendiente a aprobado una vez, y el identificador del aviso es único.
   */
  async procesarAviso(evento: BoldEvent): Promise<void> {
    const aprobado = evento.type === 'SALE_APPROVED';
    if (!aprobado && evento.type !== 'SALE_REJECTED') return;
    const reference = evento.data?.metadata?.reference;
    if (!reference) {
      this.logger.warn(`Aviso de Bold ${evento.id} sin referencia: se ignora`);
      return;
    }
    const pago = await this.buscarPago(reference);
    if (!pago) {
      this.logger.warn(`Aviso de Bold ${evento.id} con una referencia que no es de ninguna cuenta: se ignora`);
      return;
    }
    return aprobado ? this.confirmar(pago, evento) : this.rechazar(pago, evento);
  }

  /**
   * El pago al que se refiere un aviso. Lo normal es que traiga la referencia que mandó Redzy al crear el enlace; pero la documentación
   * de Bold dice en otra parte que, en pagos por enlace, trae el código del enlace (`LNK_…`). Ese código es el final de la dirección de
   * pago que Bold devolvió y que quedó guardada, así que se reconocen las dos formas. Solo se busca por enlace con un código bien formado.
   */
  private async buscarPago(reference: string) {
    const porReferencia = await this.prisma.subscriptionPayment.findUnique({ where: { reference } });
    if (porReferencia || !CODIGO_DE_ENLACE.test(reference)) return porReferencia;
    return this.prisma.subscriptionPayment.findFirst({
      where: { OR: [{ checkoutUrl: { endsWith: `/${reference}` } }, { checkoutUrl: { contains: `/${reference}?` } }, { checkoutUrl: { contains: `/${reference}/` } }] },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async confirmar(pago: { id: string; accountId: string; amountCop: number; months: number; periodStart?: Date | null; periodEnd?: Date | null }, evento: BoldEvent) {
    if (evento.data?.amount?.total !== pago.amountCop) {
      // Plata recibida por otro valor: no se activa sola; queda a la vista para revisarla.
      this.logger.warn(`Pago ${pago.id}: Bold avisa ${evento.data?.amount?.total ?? '?'} y se esperaban ${pago.amountCop}; no se activa`);
      // Un pago que ya quedó aprobado no se toca: un aviso posterior por otro valor no borra lo que ya se cobró y activó.
      await this.prisma.subscriptionPayment.updateMany({
        where: { id: pago.id, status: { not: 'APPROVED' } },
        data: { status: 'MISMATCH', boldEventId: null, boldPaymentId: evento.data?.payment_id, failureReason: 'El valor pagado no coincide' },
      });
      return;
    }
    const antes = await this.prisma.subscriptionPayment.count({ where: { accountId: pago.accountId, status: 'APPROVED' } });
    let reclamado: { count: number };
    try {
      reclamado = await this.prisma.subscriptionPayment.updateMany({
        where: { id: pago.id, status: { in: ['PENDING', 'REJECTED'] } },
        data: { status: 'APPROVED', boldEventId: evento.id, boldPaymentId: evento.data?.payment_id, paidAt: new Date(), failureReason: null },
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') return; // ese aviso ya se usó en otro pago
      throw e;
    }
    if (reclamado.count === 0) return; // aviso repetido: ya estaba aprobado

    let periodo: Awaited<ReturnType<TenancyService['activarSuscripcion']>>;
    try {
      periodo = await this.tenancy.activarSuscripcion(pago.accountId, pago.periodEnd ?? null);
    } catch (e) {
      // No quedó activa: el pago vuelve a pendiente y el error sube para que Bold reenvíe el aviso.
      await this.prisma.subscriptionPayment.update({ where: { id: pago.id }, data: { status: 'PENDING', boldEventId: null, paidAt: null } });
      throw e;
    }
    if (!periodo.aplicado) {
      // El enlace ya no coincide con la cuenta (se pagó otro, o su fecha ya pasó): no se regala tiempo. La plata llegó; queda a la vista para revisarla.
      this.logger.warn(`Pago ${pago.id}: la fecha de su enlace ya no sirve para la cuenta ${pago.accountId}; no se activa y queda para revisar`);
      try {
        await this.prisma.subscriptionPayment.update({ where: { id: pago.id }, data: { status: 'MISMATCH', failureReason: 'El enlace ya no coincide con el estado de la cuenta (otro pago o fecha pasada): revisar' } });
      } catch (e) {
        // Si no se pudo dejar a revisar, el pago vuelve a pendiente y el error sube para que Bold reenvíe el aviso: nunca queda aprobado sin activar.
        await this.prisma.subscriptionPayment.update({ where: { id: pago.id }, data: { status: 'PENDING', boldEventId: null, paidAt: null } }).catch(() => undefined);
        throw e;
      }
      return;
    }
    await this.prisma.subscriptionPayment.update({ where: { id: pago.id }, data: { periodStart: pago.periodStart ?? periodo.desde, periodEnd: periodo.hasta } });

    const info: PagoConfirmadoEvento = { accountId: pago.accountId, paymentId: pago.id, amountCop: pago.amountCop, months: pago.months, periodEnd: periodo.hasta, primerPago: antes === 0 };
    this.events.emit(PAGO_CONFIRMADO, info);
    await this.enviarRecibo(info);
  }

  private async rechazar(pago: { id: string; accountId: string }, evento: BoldEvent) {
    const reason = 'Bold no pudo cobrar el pago';
    const r = await this.prisma.subscriptionPayment.updateMany({
      where: { id: pago.id, status: 'PENDING' },
      data: { status: 'REJECTED', boldEventId: evento.id, boldPaymentId: evento.data?.payment_id, failureReason: reason },
    }).catch((e: { code?: string }) => (e.code === 'P2002' ? { count: 0 } : Promise.reject(e)));
    if (r.count === 0) return;
    const info: PagoFallidoEvento = { accountId: pago.accountId, paymentId: pago.id, reason };
    this.events.emit(PAGO_FALLIDO, info);
  }

  /** El recibo no puede romper la confirmación: si falla, el pago sigue confirmado y el comprobante está en la app. */
  private async enviarRecibo(info: PagoConfirmadoEvento) {
    if (!this.receipts) return;
    try {
      await this.receipts.sendReceipt({ accountId: info.accountId, paymentId: info.paymentId, amountCop: info.amountCop, periodEnd: info.periodEnd });
    } catch (e) {
      // Solo el tipo de error: el mensaje del proveedor de correo puede traer la dirección de la persona.
      this.logger.warn(`No se pudo enviar el recibo del pago ${info.paymentId}: ${e instanceof Error ? e.name : 'error'}`);
      return;
    }
    try {
      await this.prisma.subscriptionPayment.update({ where: { id: info.paymentId }, data: { receiptSentAt: new Date() } });
    } catch (e) {
      this.logger.warn(`El recibo del pago ${info.paymentId} salió, pero no se pudo anotar la hora de envío: ${e instanceof Error ? e.name : 'error'}`);
    }
  }
}
