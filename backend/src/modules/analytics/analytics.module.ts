import { Controller, Get, Module, Query } from '@nestjs/common';
import { z } from 'zod';
import { AccountScoped } from '../../common/decorators/auth.decorators.js';
import { AnalyticsService } from './analytics.service.js';
import { ResumenService } from './resumen.service.js';
import { InformesService, type FiltrosDeInforme } from './informes.service.js';
import { UsersModule } from '../users/users.module.js';
import { MemberProfileController } from './member-profile.controller.js';
import { MemberProfileService } from './member-profile.service.js';
import { PERIODOS, type InformePeriodo } from './period.js';

const periodQuery = z.object({ period: z.enum(PERIODOS).default('30d') });
const fechasQuery = z.object({ desde: z.iso.date().optional(), hasta: z.iso.date().optional() });

const lista = z
  .string()
  .max(2000)
  .transform((v) => v.split(',').map((x) => x.trim()).filter(Boolean))
  .pipe(z.array(z.string()).max(50))
  .optional();
const deEstas = <T extends string>(...valores: [T, ...T[]]) =>
  z
    .string()
    .max(200)
    .transform((v) => v.split(',').filter(Boolean))
    .pipe(z.array(z.enum(valores)))
    .optional();
const informeQuery = fechasQuery.extend({
  asesor: lista,
  canal: lista,
  etiqueta: lista,
  pais: lista,
  origen: deEstas('ANUNCIO', 'DIRECTO'),
  cliente: z.enum(['NUEVO', 'ANTIGUO']).optional(),
  estado: deEstas('BOT', 'OPEN', 'RESOLVED'),
});

@Controller('analytics')
export class AnalyticsController {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly hoy: ResumenService,
    private readonly informes: InformesService,
  ) {}

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'VIEWER', 'ADVISOR')
  @Get('overview')
  overview(@Query({ schema: periodQuery }) q: { period: InformePeriodo }) {
    return this.analytics.overview(q.period);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'VIEWER', 'ADVISOR')
  @Get('team')
  team(@Query({ schema: periodQuery }) q: { period: InformePeriodo }) {
    return this.analytics.team(q.period);
  }

  /** A1 · El Resumen del Básico. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'VIEWER', 'ADVISOR')
  @Get('resumen')
  resumen(@Query({ schema: fechasQuery }) q: { desde?: string; hasta?: string }) {
    return this.hoy.resumen(q);
  }

  /** El Informes del Básico, con sus filtros. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'VIEWER', 'ADVISOR')
  @Get('informe')
  informe(@Query({ schema: informeQuery }) q: FiltrosDeInforme) {
    return this.informes.informe(q);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'VIEWER', 'ADVISOR')
  @Get('informe/opciones')
  opciones() {
    return this.informes.opciones();
  }

  @AccountScoped()
  @Get('attention')
  attention() {
    return this.analytics.attention();
  }
}

@Module({
  imports: [UsersModule],
  controllers: [AnalyticsController, MemberProfileController],
  providers: [AnalyticsService, ResumenService, InformesService, MemberProfileService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
