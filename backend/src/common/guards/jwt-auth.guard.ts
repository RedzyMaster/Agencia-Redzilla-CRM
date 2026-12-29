import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { env } from '../../config/env.js';
import { llegoPorElAdmin, pudoLlegarPorElAdmin } from '../direccion-admin.js';
import { IS_PUBLIC, PERSONA_PROPIA, PLATFORM_ADMIN, ROLES, SESION_ADMIN, type AuthUser } from '../decorators/auth.decorators.js';

/** X3 · A quién sirve un token: la app de clientes o el ingreso propio del administrador. */
export type Audiencia = 'cliente' | 'admin';

export interface AccessTokenPayload {
  sub: string;
  /** Los tokens anteriores a X3 no la traen: cuentan como de cliente. */
  aud?: Audiencia;
}

/**
 * Guard global: toda ruta exige un access token válido salvo @Public().
 * El usuario se carga en cada petición (un usuario borrado o bloqueado pierde acceso al instante).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = context.switchToHttp().getRequest();
    const header: string | undefined = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) throw new UnauthorizedException('Inicia sesión para continuar');

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, { secret: env().JWT_ACCESS_SECRET });
    } catch {
      throw new UnauthorizedException('Tu sesión venció');
    }

    const aud: Audiencia = payload.aud === 'admin' ? 'admin' : 'cliente';
    // X6 · Cada sesión en su dirección: con el interruptor encendido, la del administrador solo vale si la petición llegó por
    // admin.<dominio>, y la de clientes no vale si pudo llegar por ahí. Se decide por la dirección, antes de consultar a la persona.
    if (env().ADMIN_AUDIENCE_ENFORCED) {
      if (aud === 'admin' && !llegoPorElAdmin(req.headers, env().NODE_ENV)) throw new ForbiddenException('La sesión del administrador solo vale en su dirección');
      if (aud !== 'admin' && pudoLlegarPorElAdmin(req.headers)) throw new ForbiddenException('Esta dirección es solo del administrador de la plataforma');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, name: true, isPlatformAdmin: true, lockedUntil: true, totpActivadoAt: true },
    });
    if (!user) throw new UnauthorizedException('Tu sesión venció');

    const esRutaOperador = Boolean(this.reflector.getAllAndOverride<boolean>(PLATFORM_ADMIN, targets));
    const esRutaSesionAdmin = Boolean(this.reflector.getAllAndOverride<boolean>(SESION_ADMIN, targets));
    const esRutaPersona = Boolean(this.reflector.getAllAndOverride<boolean>(PERSONA_PROPIA, targets));
    const esRutaCuenta = this.reflector.getAllAndOverride<unknown>(ROLES, targets) !== undefined;
    if (aud === 'admin') {
      // Un token de administrador de quien ya no es operador deja de valer al instante.
      // X7 · Lo mismo si le reiniciaron el segundo factor: tiene que volver a activarlo.
      if (!user.isPlatformAdmin || !user.totpActivadoAt) throw new UnauthorizedException('Tu sesión venció');
      // Solo abre las rutas de operador, la propia sesión y las de una cuenta (sesión de soporte; el servidor exige además el motivo).
      if (!esRutaOperador && !esRutaSesionAdmin && !esRutaCuenta && !esRutaPersona) throw new ForbiddenException('Esta sesión es del administrador de la plataforma');
    } else {
      if (esRutaSesionAdmin) throw new ForbiddenException('Esta ruta es solo para la sesión del administrador');
      // Segunda barrera nueva: con el interruptor encendido, ni un operador abre rutas de operador con una sesión de cliente.
      if (esRutaOperador && env().ADMIN_AUDIENCE_ENFORCED) throw new ForbiddenException('Solo el operador de la plataforma puede hacer esto');
    }

    // X7 · Con las audiencias exigidas, una sesión de la app de clientes (contraseña, Google…) no lleva poderes de operador:
    // tampoco para entrar a cuentas ajenas. Los poderes solo viajan en la sesión que pasó por el código.
    const conPoderes = user.isPlatformAdmin && (aud === 'admin' || !env().ADMIN_AUDIENCE_ENFORCED);
    const authUser: AuthUser = { id: user.id, email: user.email, name: user.name, isPlatformAdmin: conPoderes, esDelEquipoDeLaPlataforma: user.isPlatformAdmin };
    req.user = authUser;

    if (esRutaOperador && !user.isPlatformAdmin) {
      throw new ForbiddenException('Solo el operador de la plataforma puede hacer esto');
    }
    return true;
  }
}
