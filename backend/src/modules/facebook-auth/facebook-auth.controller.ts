import { BadRequestException, Body, Controller, Get, HttpCode, Post, Query, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { env } from '../../config/env.js';
import { Public } from '../../common/decorators/auth.decorators.js';
import { setRefreshCookie } from '../auth/refresh-cookie.js';
import { FacebookAuthService, type CodigoError } from './facebook-auth.service.js';
import { codeSchema, confirmSchema, pendingSchema, startQuerySchema, type CodeInput, type ConfirmInput, type PendingInput, type StartQuery } from './facebook-auth.schemas.js';
import { anotado, anotar, borrar, COOKIE_FACEBOOK, COOKIE_REGISTRO_FACEBOOK } from '../auth/invitacion-cookies.js';
import { deInvitacion } from '../google-auth/google-state.js';
import { clearFlowCookie, readFlow, setFlowCookie, type Origen } from './facebook-state.js';

/** Pantallas de Redzy, fijas: la vuelta de Facebook nunca va a una dirección que llegue en la petición. */
const destino = (ruta: string) => `${env().APP_URL.replace(/\/$/, '')}${ruta}`;
const pantallaDeError = (origen: Origen, codigo: CodigoError, invitacion?: string) => destino(`/${origen}${origen === 'invitacion' ? `/${invitacion}` : ''}?facebook=${codigo}`);

// Cubre también el enlace inventado y la anotación vencida (dura lo mismo que el enlace).
const OTRO_NAVEGADOR = 'El enlace no es válido en este navegador o ya venció. Entra con Facebook otra vez.';

/** La llave del enlace solo sirve en el navegador que volvió de Facebook: copiada a otra persona, no une nada a su cuenta. */
function exigirEsteNavegador(req: Request, token: string, ...cookies: string[]) {
  if (!cookies.some((c) => anotado(req, c) === token)) throw new BadRequestException(OTRO_NAVEGADOR);
}

@Controller('auth/facebook')
export class FacebookAuthController {
  constructor(private readonly facebook: FacebookAuthService) {}

  /** El botón «Continuar con Facebook» abre esta dirección: guarda lo que hay que recordar y manda a Facebook. */
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('start')
  start(@Query({ schema: startQuerySchema }) q: StartQuery, @Req() req: Request, @Res() res: Response) {
    const inicio = this.facebook.start(q.from, deInvitacion(q, req));
    if (!inicio) return res.redirect(302, pantallaDeError(q.from, 'no-disponible', q.invitacion));
    setFlowCookie(res, inicio.flow);
    return res.redirect(302, inicio.url);
  }

  /** Facebook devuelve a la persona aquí. */
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('callback')
  async callback(@Req() req: Request, @Res() res: Response) {
    const flow = readFlow(req);
    clearFlowCookie(res);
    const q = req.query;
    const texto = (v: unknown) => (typeof v === 'string' ? v.slice(0, 2048) : undefined);
    const vuelta = await this.facebook.callback({ code: texto(q.code), state: texto(q.state), error: texto(q.error) }, flow);
    const origen = flow?.origen ?? 'login';
    if (vuelta.tipo === 'error') return res.redirect(302, pantallaDeError(origen, vuelta.codigo, flow?.invitacion?.token));
    if (vuelta.tipo === 'pedir-codigo') {
      // Solo este navegador puede usar esa conexión al aceptar: el enlace con la llave, copiado a otra persona, no sirve.
      anotar(res, COOKIE_FACEBOOK, vuelta.token);
      return res.redirect(302, destino(`/invitacion/${flow?.invitacion?.token}#${vuelta.token}`));
    }
    if (vuelta.tipo === 'nueva') {
      anotar(res, COOKIE_REGISTRO_FACEBOOK, vuelta.token);
      return res.redirect(302, destino(`/registro/facebook#${vuelta.token}`));
    }
    setRefreshCookie(res, vuelta.refreshToken);
    return res.redirect(302, destino('/ingreso/facebook'));
  }

  @Public()
  // Varias personas de una misma oficina comparten IP: 20 por minuto. El enlace es de 256 bits, no se adivina.
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('pending')
  @HttpCode(200)
  pending(@Body({ schema: pendingSchema }) body: PendingInput, @Req() req: Request) {
    // La pantalla de la invitación también pregunta aquí, con su propia anotación.
    exigirEsteNavegador(req, body.token, COOKIE_REGISTRO_FACEBOOK, COOKIE_FACEBOOK);
    return this.facebook.pending(body.token);
  }

  /** Manda el código de 6 dígitos al correo. La respuesta es la misma tenga ese correo cuenta o no. */
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('code')
  @HttpCode(200)
  async code(@Body({ schema: codeSchema }) body: CodeInput, @Req() req: Request) {
    exigirEsteNavegador(req, body.token, COOKIE_REGISTRO_FACEBOOK);
    await this.facebook.sendCode(body);
    return { ok: true };
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('confirm')
  @HttpCode(200)
  async confirm(@Body({ schema: confirmSchema }) body: ConfirmInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    exigirEsteNavegador(req, body.token, COOKIE_REGISTRO_FACEBOOK);
    const result = await this.facebook.confirm(body);
    borrar(res, COOKIE_REGISTRO_FACEBOOK);
    setRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
  }
}
