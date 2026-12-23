import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { CurrentUser, Public, SesionAdmin, type AuthUser } from '../../common/decorators/auth.decorators.js';
import { env } from '../../config/env.js';
import { AuthService } from './auth.service.js';
import { activarSchema, cambiarTelefonoSchema, codigoSchema, loginSchema, type ActivarInput, type CambiarTelefonoInput, type CodigoInput, type LoginInput } from './auth.schemas.js';
import { SegundoFactorService } from './segundo-factor.service.js';
import { ADMIN_COOKIE_PATH, ADMIN_REFRESH_COOKIE, setAdminRefreshCookie } from './refresh-cookie.js';

/**
 * X3 · Ingreso y sesión propios del administrador de la plataforma.
 * Su cookie, su token (audiencia «admin») y su límite de intentos son distintos de los de la app de clientes.
 */
@Controller('admin-auth')
export class AdminAuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly segundoFactor: SegundoFactorService,
  ) {}

  @Public()
  // Límite propio y más estricto que el de clientes (10 por minuto).
  @Throttle({ default: { limit: () => env().ADMIN_LOGIN_PER_MINUTE, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body({ schema: loginSchema }) body: LoginInput) {
    return this.segundoFactor.iniciar(await this.auth.comprobarOperador(body));
  }

  /** X7 · Segundo paso de cada ingreso: código de la aplicación o de recuperación. */
  @Public()
  @Throttle({ default: { limit: () => env().ADMIN_LOGIN_PER_MINUTE, ttl: 60_000 } })
  @Post('codigo')
  @HttpCode(200)
  async codigo(@Body({ schema: codigoSchema }) body: CodigoInput, @Res({ passthrough: true }) res: Response) {
    const { userId, codigosRestantes } = await this.segundoFactor.comprobar(body.desafio, body.codigo);
    return { ...(await this.abrir(userId, res)), codigosRestantes };
  }

  /** X7 · Primera vez: confirma la aplicación de códigos y entrega los de recuperación (solo esta vez). */
  @Public()
  @Throttle({ default: { limit: () => env().ADMIN_LOGIN_PER_MINUTE, ttl: 60_000 } })
  @Post('activar')
  @HttpCode(200)
  async activar(@Body({ schema: activarSchema }) body: ActivarInput, @Res({ passthrough: true }) res: Response) {
    const { userId, codigos } = await this.segundoFactor.activar(body.desafio, body.codigo);
    return { ...(await this.abrir(userId, res)), codigosDeRecuperacion: codigos };
  }

  @SesionAdmin()
  @Throttle({ default: { limit: () => env().ADMIN_LOGIN_PER_MINUTE, ttl: 60_000 } })
  @Post('cambiar-telefono')
  @HttpCode(200)
  async cambiarTelefono(@CurrentUser() user: AuthUser, @Body({ schema: cambiarTelefonoSchema }) body: CambiarTelefonoInput, @Res({ passthrough: true }) res: Response) {
    const inicio = await this.segundoFactor.cambiarTelefono(user.id, body.codigo);
    res.clearCookie(ADMIN_REFRESH_COOKIE, { path: ADMIN_COOKIE_PATH });
    return inicio;
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.refreshAdmin(req.cookies?.[ADMIN_REFRESH_COOKIE]);
    setAdminRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[ADMIN_REFRESH_COOKIE]);
    res.clearCookie(ADMIN_REFRESH_COOKIE, { path: ADMIN_COOKIE_PATH });
  }

  @SesionAdmin()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id, 'admin');
  }

  private async abrir(userId: string, res: Response) {
    const result = await this.auth.abrirSesionAdmin(userId);
    setAdminRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
  }
}
