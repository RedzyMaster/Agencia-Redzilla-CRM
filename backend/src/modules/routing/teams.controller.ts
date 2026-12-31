import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { AccountScoped } from '../../common/decorators/auth.decorators.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { InboxService } from '../inbox/inbox.service.js';
import { equipoSchema, TeamsService, type DatosDeEquipo } from '../teams/teams.service.js';
import { reglasSchema, type ReglasDeReparto } from './reglas-de-reparto.js';
import { RoutingService } from './routing.service.js';

@Controller('teams')
export class TeamsController {
  constructor(
    private readonly teams: TeamsService,
    private readonly routing: RoutingService,
    private readonly inbox: InboxService,
  ) {}

  /** Todos en la cuenta ven los equipos: los necesitan para filtrar y para pasar un chat. */
  @AccountScoped()
  @Get()
  list() {
    return this.teams.list();
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Get('stats')
  async stats() {
    const equipos = await this.teams.list();
    return this.inbox.cifrasDeEquipos(TenantContext.current().accountId, equipos.map((e) => e.id));
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Post()
  create(@Body({ schema: equipoSchema }) body: DatosDeEquipo) {
    return this.teams.crear(body);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Patch(':id')
  update(@Param('id') id: string, @Body({ schema: equipoSchema }) body: DatosDeEquipo) {
    return this.teams.editar(id, body);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @HttpCode(204)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.teams.borrar(id);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Put(':id/rules')
  rules(@Param('id') id: string, @Body({ schema: z.object({ reglas: reglasSchema.nullable() }) }) body: { reglas: ReglasDeReparto | null }) {
    return this.routing.guardarReglasDeEquipo(id, body.reglas);
  }
}
