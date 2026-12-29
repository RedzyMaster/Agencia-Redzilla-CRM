import { Body, Controller, ForbiddenException, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { TenantContext } from '../../common/context/tenant-context.js';
import { AccountScoped } from '../../common/decorators/auth.decorators.js';
import type { AccountRole } from '../../generated/prisma/client.js';
import { consultarSchema, ejecutarSchema, pedirSchema, type ConsultarInput, type EjecutarInput, type PedirInput } from './redzy.schemas.js';
import { RedzyConsultasService } from './redzy-consultas.service.js';
import { RedzyRegistroService } from './redzy-registro.service.js';
import { RedzyService } from './redzy.service.js';

const USAN_REDZY: readonly AccountRole[] = ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'];

/** `consultarSchema` cerrado también por fuera. Si algo no cuadra se contesta una sola frase, sin detalles del esquema. */
const cerrado = consultarSchema.strict();
const cuerpoDeConsultar = z.unknown().transform((valor, ctx): ConsultarInput => {
  const leido = cerrado.safeParse(valor);
  if (leido.success) return leido.data;
  ctx.addIssue({ code: 'custom', message: 'No pude consultarlo. Intenta de nuevo.' });
  return z.NEVER;
});

/** Redzy, la asistente (D1). El observador no entra; cada acción repite los roles de la ruta que ya existe a mano. */
@Controller('redzy')
export class RedzyController {
  constructor(
    private readonly redzy: RedzyService,
    private readonly registro: RedzyRegistroService,
    private readonly consultas: RedzyConsultasService,
  ) {}

  /** Entiende la frase y muestra qué haría. No cambia nada. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @HttpCode(200)
  @Post('pedir')
  pedir(@Body({ schema: pedirSchema }) body: PedirInput) {
    return this.redzy.pedir(body);
  }

  /** Ejecuta lo que la persona aprobó con «Sí, hazlo». */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(200)
  @Post('ejecutar')
  ejecutar(@Body({ schema: ejecutarSchema }) body: EjecutarInput) {
    return this.redzy.ejecutar(body);
  }

  /**
   * Atajos, opciones de una aclaración y «Ver más»: una consulta ya resuelta, sin IA. La cuenta sale del contexto y el
   * permiso de cada consulta lo decide `ejecutar`. La guarda deja pasar a cualquier miembro para que el observador reciba
   * aquí la frase de Redzy y no la general.
   */
  @AccountScoped()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @HttpCode(200)
  @Post('consultar')
  async consultar(@Body({ schema: cuerpoDeConsultar }) body: ConsultarInput) {
    if (!USAN_REDZY.includes(TenantContext.current().role)) throw new ForbiddenException('Tu rol no permite ver esto.');
    return { answer: await this.consultas.ejecutar(body.query, body.cursor) };
  }

  /** «Lo que hizo Redzy» (D2): las acciones de la cuenta con quién las aprobó. Un asesor ve solo las suyas. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Get('acciones')
  acciones() {
    return this.registro.listar();
  }

  /** Deshace una acción de Redzy: quien la aprobó, o el dueño o administrador, hasta 7 días después. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(200)
  @Post('acciones/:id/deshacer')
  deshacer(@Param('id') id: string) {
    return this.registro.deshacer(id);
  }
}
