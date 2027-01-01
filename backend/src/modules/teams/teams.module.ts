import { Module } from '@nestjs/common';
import { TeamsService } from './teams.service.js';

/** Los equipos de asesores: los leen bandeja, contactos y reparto. Las rutas viven en el módulo de reparto. */
@Module({
  providers: [TeamsService],
  exports: [TeamsService],
})
export class TeamsModule {}
