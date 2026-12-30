import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { TenantContext } from '../../common/context/tenant-context.js';
import { BroadcastReportService } from './report.service.js';
import { BroadcastTestService } from './test-send.service.js';
import { AccountScoped, LecturaDeSoporte } from '../../common/decorators/auth.decorators.js';
import { BroadcastsAccessService } from './broadcasts-access.service.js';
import { BroadcastsService } from './broadcasts.service.js';
import { BroadcastLifecycleService } from './lifecycle.service.js';
import { createSchema, definitionSchema, testSchema, type CreateInput, type Definition, type TestInput } from './definition.schema.js';

const overviewQuery = z
  .object({ from: z.iso.date().optional(), to: z.iso.date().optional(), channelId: z.string().max(64).optional() })
  .refine((q) => !q.from || !q.to || q.from <= q.to, 'La fecha inicial va antes que la final');

const recipientsQuery = z.object({ filter: z.enum(['ALL', 'REPLIED', 'UNREAD', 'FAILED']).default('ALL'), cursor: z.string().max(64).optional() });

@Controller('broadcasts')
export class BroadcastsController {
  constructor(
    private readonly broadcasts: BroadcastsService,
    private readonly access: BroadcastsAccessService,
    private readonly lifecycle: BroadcastLifecycleService,
    private readonly reports: BroadcastReportService,
    private readonly tests: BroadcastTestService,
  ) {}

  /** Lo que la pantalla necesita para mostrar u ocultar la sección: cualquier miembro puede preguntarlo. */
  @AccountScoped()
  @Get('access')
  getAccess() {
    return this.access.access();
  }

  @AccountScoped()
  @Get()
  async list() {
    await this.access.assertCanSend();
    return this.broadcasts.list();
  }

  /** Las cifras de un periodo (por defecto, 30 días). Va antes de `:id`. */
  @AccountScoped()
  @Get('overview')
  async overview(@Query({ schema: overviewQuery }) query: z.infer<typeof overviewQuery>) {
    await this.access.assertCanSend();
    return this.reports.overview(TenantContext.current(), query);
  }

  /** Manda la plantilla a un número para verla antes. No crea difusión. */
  @AccountScoped()
  @HttpCode(200)
  @Post('test')
  async test(@Body({ schema: testSchema }) body: TestInput) {
    await this.access.assertCanSend();
    return this.tests.send(body);
  }

  @AccountScoped()
  @Get(':id/report')
  async report(@Param('id') id: string) {
    await this.access.assertCanSend();
    return this.reports.report(id, TenantContext.current());
  }

  @AccountScoped()
  @Get(':id/recipients')
  async recipients(@Param('id') id: string, @Query({ schema: recipientsQuery }) query: z.infer<typeof recipientsQuery>) {
    await this.access.assertCanSend();
    return this.reports.recipients(id, TenantContext.current(), query.filter, query.cursor);
  }

  /** La descarga para Excel, como texto: la pantalla arma el archivo. Lleva teléfonos: como en Contactos, solo quien gestiona el equipo. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Get(':id/export')
  async export(@Param('id') id: string) {
    await this.access.assertCanSend();
    return this.reports.csv(id, TenantContext.current());
  }

  /** Qué falta y cuántos reciben o quedan fuera. No escribe nada (R37). */
  @AccountScoped()
  @LecturaDeSoporte()
  @HttpCode(200)
  @Post('preview')
  async preview(@Body({ schema: definitionSchema }) body: Definition) {
    await this.access.assertCanSend();
    return this.lifecycle.preview(body);
  }

  /** Enviar ahora (sin `at`) o programar (con `at`): no hay borradores (R37). */
  @AccountScoped()
  @Post()
  async create(@Body({ schema: createSchema }) body: CreateInput) {
    await this.access.assertCanSend();
    return this.lifecycle.create(body);
  }

  @AccountScoped()
  @Post(':id/cancel')
  async cancel(@Param('id') id: string) {
    await this.access.assertCanSend();
    return this.lifecycle.cancel(id);
  }

  @AccountScoped()
  @Get(':id')
  async get(@Param('id') id: string) {
    await this.access.assertCanSend();
    return this.broadcasts.get(id);
  }
}
