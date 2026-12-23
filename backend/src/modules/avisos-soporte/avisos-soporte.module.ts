import { Module } from '@nestjs/common';
import { TenancyModule } from '../tenancy/tenancy.module.js';
import { UsersModule } from '../users/users.module.js';
import { AvisosSoporteAdminController } from './avisos-soporte.controller.js';
import { AvisosSoporteService } from './avisos-soporte.service.js';
import { SoporteWhatsAppClient } from './soporte-whatsapp.client.js';

/** P4 · Avisos de WhatsApp de Redzilla al dueño de cada cuenta, desde el número de soporte. Quien los dispara importa este módulo. */
@Module({
  imports: [TenancyModule, UsersModule],
  controllers: [AvisosSoporteAdminController],
  // El cliente recibe opciones para las pruebas (no es una dependencia de Nest): se arma a mano con sus valores del servidor.
  providers: [AvisosSoporteService, { provide: SoporteWhatsAppClient, useFactory: () => new SoporteWhatsAppClient() }],
  exports: [AvisosSoporteService],
})
export class AvisosSoporteModule {}
