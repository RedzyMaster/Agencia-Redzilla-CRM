import { Controller, Get } from '@nestjs/common';
import { PlatformAdmin } from '../../common/decorators/auth.decorators.js';
import { AvisosSoporteService } from './avisos-soporte.service.js';

/** Panel «Empresas»: lo que el equipo debe ver de los avisos de WhatsApp. Solo el equipo de la plataforma. */
@PlatformAdmin()
@Controller('admin/avisos-soporte')
export class AvisosSoporteAdminController {
  constructor(private readonly avisos: AvisosSoporteService) {}

  @Get('sin-numero')
  async sinNumero() {
    return { items: await this.avisos.sinNumero() };
  }
}
