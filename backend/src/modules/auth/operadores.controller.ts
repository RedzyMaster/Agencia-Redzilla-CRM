import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CurrentUser, PlatformAdmin, SesionAdmin, type AuthUser } from '../../common/decorators/auth.decorators.js';
import { reiniciarSegundoFactorSchema, type ReiniciarSegundoFactorInput } from './auth.schemas.js';
import { SegundoFactorService } from './segundo-factor.service.js';

/**
 * X7 · Los operadores y su segundo factor. Además de ser operador exige la sesión del administrador (la que pasó por el
 * código), aunque `ADMIN_AUDIENCE_ENFORCED` esté apagado: con solo una contraseña no se reinicia el factor de nadie.
 */
@Controller('admin/operadores')
@PlatformAdmin()
@SesionAdmin()
export class OperadoresController {
  constructor(private readonly segundoFactor: SegundoFactorService) {}

  @Get()
  listar(@CurrentUser() user: AuthUser) {
    return this.segundoFactor.operadores(user.id);
  }

  @Post(':id/reiniciar-segundo-factor')
  @HttpCode(200)
  reiniciar(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: reiniciarSegundoFactorSchema }) body: ReiniciarSegundoFactorInput) {
    return this.segundoFactor.reiniciar(user.id, id, body.motivo);
  }
}
