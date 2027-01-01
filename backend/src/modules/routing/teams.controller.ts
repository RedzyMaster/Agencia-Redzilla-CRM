import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { AccountScoped, Permiso } from '../../common/decorators/auth.decorators.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { ChannelsService } from '../channels/channels.service.js';
import { IdentityService } from '../identity/identity.service.js';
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
    private readonly channels: ChannelsService,
    private readonly identity: IdentityService,
  ) {}

  /** Todos en la cuenta ven los equipos: los necesitan para filtrar y para pasar un chat. */
  @AccountScoped()
  @Get()
  list() {
    return this.teams.list();
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('verAsesores')
  @Get('stats')
  async stats() {
    const { accountId } = TenantContext.current();
    const equipos = await this.teams.list();
    const chats = await this.inbox.cifrasDeEquipos(accountId, equipos.map((e) => e.id));
    // Los clientes se cuentan como los lista Contactos: si no, la tarjeta y la lista dirían cosas distintas.
    return Promise.all(chats.map(async (c) => ({ ...c, clientes: await this.identity.contar(await this.teams.resolver(accountId, { teamIds: [c.teamId] })) })));
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Post()
  async create(@Body({ schema: equipoSchema }) body: DatosDeEquipo) {
    await this.exigirCanales(body.channelIds);
    return this.teams.crear(body);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Patch(':id')
  async update(@Param('id') id: string, @Body({ schema: equipoSchema }) body: DatosDeEquipo) {
    await this.exigirCanales(body.channelIds);
    return this.teams.editar(id, body);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @HttpCode(204)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.routing.borrarEquipo(id);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Put(':id/rules')
  rules(@Param('id') id: string, @Body({ schema: z.object({ reglas: reglasSchema.nullable() }) }) body: { reglas: ReglasDeReparto | null }) {
    return this.routing.guardarReglasDeEquipo(id, body.reglas);
  }

  private async exigirCanales(ids: string[]) {
    if (!ids.length) return;
    const mios = new Set((await this.channels.list()).map((c) => c.id));
    if (ids.some((id) => !mios.has(id))) throw new BadRequestException('Ese canal no es de esta cuenta');
  }
}
