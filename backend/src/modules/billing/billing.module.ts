import { Module } from '@nestjs/common';
import { PlanLimitsModule } from '../plan-limits/plan-limits.module.js';
import { TenancyModule } from '../tenancy/tenancy.module.js';
import { BillingAdminController, BillingController, BoldWebhookController } from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { RECEIPT_SENDER } from './billing.constants.js';
import { BoldClient } from './bold.client.js';
import { ReceiptMailer } from './receipt-mailer.js';
import { UsersModule } from '../users/users.module.js';

/** Cobro de la suscripción con Bold (A3). El recibo por correo (S4) lo envía `ReceiptMailer` al propietario cuando el pago se confirma. */
@Module({
  imports: [TenancyModule, PlanLimitsModule, UsersModule],
  controllers: [BillingController, BillingAdminController, BoldWebhookController],
  providers: [BillingService, BoldClient, ReceiptMailer, { provide: RECEIPT_SENDER, useExisting: ReceiptMailer }],
  exports: [BillingService],
})
export class BillingModule {}
