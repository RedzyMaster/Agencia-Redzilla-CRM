import { Body, Controller, Get, Param, Patch, Put, Query } from '@nestjs/common';
import { puede } from '../../common/context/permisos.js';
import { z } from 'zod';
import { AccountScoped, Permiso } from '../../common/decorators/auth.decorators.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { reglasSchema, type ReglasDeReparto } from './reglas-de-reparto.js';
import { RoutingService } from './routing.service.js';

@Controller()
export class RoutingController {
  constructor(private readonly routing: RoutingService) {}

  /** Asignar a un asesor (gerente) o tomarla uno mismo (asesor). */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Patch('conversations/:id/assignee')
  assign(@Param('id') id: string, @Body({ schema: z.object({ userId: z.string().nullable() }) }) body: { userId: string | null }) {
    const scope = TenantContext.current();
    // El asesor solo puede tomarlo para sí; con «asignar chats» lo pasa a quien quiera.
    const target = scope.role === 'ADVISOR' && !puede(scope, 'asignar', false) ? scope.userId : body.userId;
    return this.routing.assignManual(id, target);
  }

  /** Pasar el chat a un equipo (el asesor, solo uno que ve). */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Permiso('asignar')
  @Patch('conversations/:id/team')
  team(@Param('id') id: string, @Body({ schema: z.object({ teamId: z.string().max(60).nullable() }) }) body: { teamId: string | null }) {
    return this.routing.pasarAEquipo(id, body.teamId);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Get('routing/rules')
  rules() {
    return this.routing.reglas();
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Put('routing/rules')
  saveRules(@Body({ schema: reglasSchema }) body: ReglasDeReparto) {
    return this.routing.guardarReglas(body);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Get('routing/log')
  log(@Query('conversationId') conversationId?: string) {
    return this.routing.assignmentLog(conversationId);
  }
}
