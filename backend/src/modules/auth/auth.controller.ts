import { Body, Controller, Get, HttpCode, Post, Req, Res, UnsupportedMediaTypeException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { z } from 'zod';
import { SESIONES_CERRADAS } from '../../infrastructure/realtime/realtime.service.js';
import type { Request, Response } from 'express';
import { CurrentUser, Public, type AuthUser } from '../../common/decorators/auth.decorators.js';
import { claveEnUso } from './clave-en-uso.js';
import { AuthService } from './auth.service.js';
import { CodigoService } from './codigo.service.js';
import { PasswordResetService } from './password-reset.service.js';
import { REFRESH_COOKIE, setRefreshCookie } from './refresh-cookie.js';
import { anotado, anotar, borrar, COOKIE_FACEBOOK, COOKIE_TERMINOS } from './invitacion-cookies.js';
import {
  entrarConCodigoSchema,
  pedirCodigoSchema,
  type EntrarConCodigoInput,
  type PedirCodigoInput,
  acceptInvitationSchema,
  previewInvitationSchema,
  terminosDeInvitacionSchema,
  type TerminosDeInvitacionInput,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  type AcceptInvitationInput,
  type PreviewInvitationInput,
  type ForgotPasswordInput,
  type LoginInput,
  type ResetPasswordInput,
} from './auth.schemas.js';

/** Lo que identifica a este navegador, para no cortarle lo suyo al cerrar lo demás. */
const esteEquipoSchema = z.object({ avisos: z.string().max(2000).optional(), conexion: z.string().max(100).optional() }).default({});

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly resets: PasswordResetService,
    private readonly emitter: EventEmitter2,
    private readonly codigos: CodigoService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body({ schema: loginSchema }) body: LoginInput, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.login(body);
    setRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
  }

  /** Cómo se entra: `disponible` es el código (pide correo en el servidor) y `clave`, la contraseña. */
  @Public()
  @Get('codigo')
  codigoDisponible() {
    return { disponible: this.codigos.disponible, clave: claveEnUso() };
  }

  @Public()
  // Cada petición puede enviar un correo: tope por hora.
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @Post('codigo')
  @HttpCode(202)
  async pedirCodigo(@Body({ schema: pedirCodigoSchema }) body: PedirCodigoInput, @Req() req: Request) {
    return { ok: true, solicitud: await this.auth.pedirCodigoDeIngreso(body.email, req.ip ?? '', body.solicitud) };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('codigo/entrar')
  @HttpCode(200)
  async entrarConCodigo(@Body({ schema: entrarConCodigoSchema }) body: EntrarConCodigoInput, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.entrarConCodigo(body.email, body.codigo, body.solicitud);
    setRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @Post('invitations/codigo')
  @HttpCode(202)
  async codigoDeInvitacion(@Body({ schema: previewInvitationSchema }) body: PreviewInvitationInput) {
    await this.auth.pedirCodigoDeInvitacion(body.token);
    return { ok: true };
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.refresh(req.cookies?.[REFRESH_COOKIE]);
    setRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
  }

  /** Perfil · Cierra la sesión en los demás navegadores y celulares. Pide sesión y la llave de este navegador. */
  @Post('sesiones/cerrar-otras')
  @HttpCode(200)
  async cerrarOtras(@CurrentUser() user: AuthUser, @Req() req: Request, @Body({ schema: esteEquipoSchema }) body: z.infer<typeof esteEquipoSchema>) {
    const res = await this.auth.cerrarOtrasSesiones(user.id, req.cookies?.[REFRESH_COOKIE], body.avisos);
    // El tiempo real no vuelve a mirar la sesión: se cortan sus conexiones abiertas, menos la de esta pestaña.
    this.emitter.emit(SESIONES_CERRADAS, { userId: user.id, salvo: body.conexion });
    return res;
  }

  /** El propietario marcó la casilla en la pantalla, antes de salir a Google o Facebook: queda anotado en este navegador. */
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('invitations/terminos')
  @HttpCode(204)
  async terminos(@Body({ schema: terminosDeInvitacionSchema }) body: TerminosDeInvitacionInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    // Solo JSON: un formulario de otra página llega sin pedir permiso y dejaría los términos «aceptados» sin que nadie los viera.
    if (!req.is('application/json')) throw new UnsupportedMediaTypeException();
    await this.auth.comprobarInvitacion(body.token);
    anotar(res, COOKIE_TERMINOS, body.token);
  }

  @Public()
  @Post('invitations/preview')
  @HttpCode(200)
  preview(@Body({ schema: previewInvitationSchema }) body: PreviewInvitationInput) {
    return this.auth.previewInvitation(body.token);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('invitations/accept')
  @HttpCode(200)
  async accept(
    @Body({ schema: acceptInvitationSchema }) body: AcceptInvitationInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.acceptInvitation(body, anotado(req, COOKIE_FACEBOOK));
    setRefreshCookie(res, result.refreshToken);
    borrar(res, COOKIE_FACEBOOK);
    borrar(res, COOKIE_TERMINOS);
    return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @Public()
  // Cada petición puede enviar un correo: tope por hora.
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @Post('password/forgot')
  @HttpCode(202)
  async forgot(@Body({ schema: forgotPasswordSchema }) body: ForgotPasswordInput) {
    await this.resets.forgot(body.email);
    return { ok: true };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('password/reset')
  @HttpCode(200)
  async reset(@Body({ schema: resetPasswordSchema }) body: ResetPasswordInput, @Res({ passthrough: true }) res: Response) {
    const result = await this.resets.reset(body);
    if (!result) return { accessToken: null };
    setRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
  }
}
