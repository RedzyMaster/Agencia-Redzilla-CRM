import { leerReglas } from '../../modules/routing/reglas-de-reparto.js';
import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AccountRole } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { TenantContext } from '../context/tenant-context.js';
import { canalesDe } from '../context/canales.js';
import { leerPermisos, type Permiso, type PermisosPropios } from '../context/permisos.js';
import { LECTURA_DE_SOPORTE, PERMISO, PERMITIDO_BLOQUEADA, ROLES, type AuthUser } from '../decorators/auth.decorators.js';
import {
  ENTRADA_SIN_MOTIVO,
  MENSAJE_ENTRADA_SIN_MOTIVO,
  MENSAJE_SOPORTE_SOLO_LECTURA,
  SOPORTE_SOLO_LECTURA,
  anotarEscrituraDeSoporte,
  sesionDeSoporte,
  type SesionDeSoporte,
} from '../../modules/audit/entrada-de-operador.js';
import { enVersionBasica } from '../../modules/tenancy/version-basica.js';
import { CUENTA_BLOQUEADA, MENSAJE_CUENTA_BLOQUEADA, estaBloqueada } from '../../modules/tenancy/cuenta-bloqueada.js';

/** X5 · Métodos que no cambian nada: es lo único que hace sin permiso el operador en la cuenta de otro. */
const METODOS_DE_LECTURA = new Set(['GET', 'HEAD', 'OPTIONS']);

interface Acceso {
  canales?: string[];
  role: AccountRole;
  permisos?: PermisosPropios | null;
  /** X5 · Solo cuando entra un operador que no es miembro: su sesión de soporte. */
  soporte?: SesionDeSoporte;
}

/**
 * Resuelve la cuenta activa (encabezado X-Account-Id), comprueba que el usuario
 * pertenece a ella (o es operador/agencia dueña) y aplica los roles pedidos.
 */
@Injectable()
export class AccountGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const user: AuthUser | undefined = req.user;
    const accountId = req.headers['x-account-id'] as string | undefined;
    if (!user) return false;
    if (!accountId) throw new ForbiddenException('Elige una cuenta (falta X-Account-Id)');

    const acceso = await this.resolveRole(user, accountId);
    if (!acceso) throw new ForbiddenException('No tienes acceso a esta cuenta');
    const { role, soporte, permisos, canales } = acceso;

    const targets = [context.getHandler(), context.getClass()];
    const required = this.reflector.getAllAndOverride<AccountRole[]>(ROLES, targets);
    const permiso = this.reflector.getAllAndOverride<Permiso | undefined>(PERMISO, targets);
    if (permisos && permiso) {
      if (!permisos.acciones.includes(permiso)) throw new ForbiddenException('No tienes ese permiso');
    } else if (required?.length && !required.includes(role)) {
      throw new ForbiddenException('Tu rol no permite esta acción');
    }

    // A4 · Vencida sin pago: solo pasan las rutas marcadas (ver cuenta, pagar, desconectar). El administrador de plataforma nunca se bloquea.
    const bloqueada = !user.isPlatformAdmin && (await this.estaBloqueada(accountId));
    if (bloqueada && !this.reflector.getAllAndOverride<boolean>(PERMITIDO_BLOQUEADA, targets)) {
      throw new ForbiddenException({ message: MENSAJE_CUENTA_BLOQUEADA, code: CUENTA_BLOQUEADA });
    }

    // X5 · Sesión de soporte: el operador en la cuenta de otro lee todo y no cambia nada sin el permiso de escritura; lo que escribe queda anotado.
    const escritura = soporte ? soporte.escribeHasta !== null : false;
    if (soporte) {
      const metodo = String(req.method ?? 'GET').toUpperCase();
      const soloConsulta = METODOS_DE_LECTURA.has(metodo) || this.reflector.getAllAndOverride<boolean>(LECTURA_DE_SOPORTE, targets) === true;
      if (!soloConsulta) {
        if (!escritura) throw new ForbiddenException({ message: MENSAJE_SOPORTE_SOLO_LECTURA, code: SOPORTE_SOLO_LECTURA });
        // Se anota antes de ejecutar: si no se puede anotar, la escritura no pasa.
        await anotarEscrituraDeSoporte(this.prisma, user.id, accountId, metodo, String(req.originalUrl ?? req.url ?? '').split('?')[0]!);
      }
    }

    const basico = await enVersionBasica(this.prisma, accountId);
    // Solo al asesor le cambia lo que ve: a los demás roles no hace falta preguntarlo.
    // Quien no puede responder no toma chats.
    const veSinAsignar = role === 'ADVISOR' && (!permisos || permisos.acciones.includes('responder')) ? await this.tomaSinResponsable(accountId, user.id) : undefined;
    const deSusEquipos = permisos?.ve === 'equipos' ? await this.susEquipos(accountId, user.id) : undefined;
    TenantContext.set({ userId: user.id, accountId, role, isPlatformAdmin: user.isPlatformAdmin, bloqueada, basico, ...(veSinAsignar ? { veSinAsignar } : {}), ...(permisos ? { permisos } : {}), ...(deSusEquipos ? { deSusEquipos } : {}), ...(canales ? { canales } : {}), ...(soporte ? { soporte: { escritura } } : {}) });
    return true;
  }

  /**
   * «El primero que responde»: qué chats sin responsable puede tomar este asesor. Los de sus equipos, según las reglas de
   * cada uno, y los que no tienen equipo según las del negocio. A quien se quitó del reparto no se le muestran.
   */
  private async tomaSinResponsable(accountId: string, userId: string): Promise<{ sinEquipo: boolean; equipos: string[] } | undefined> {
    const [cuenta, suyos] = await Promise.all([
      this.prisma.account.findUnique({ where: { id: accountId }, select: { routingRules: true } }),
      this.prisma.team.findMany({ where: { accountId, members: { some: { membership: { userId } } } }, select: { id: true, routingRules: true } }),
    ]);
    const toma = (reglas: ReturnType<typeof leerReglas>) => reglas.modo === 'primero' && !reglas.noReciben.includes(userId);
    const sinEquipo = toma(leerReglas(cuenta?.routingRules));
    const equipos = suyos.filter((e) => toma(leerReglas(e.routingRules ?? cuenta?.routingRules))).map((e) => e.id);
    return sinEquipo || equipos.length ? { sinEquipo, equipos } : undefined;
  }

  private async susEquipos(accountId: string, userId: string): Promise<{ teamIds: string[]; userIds: string[] }> {
    const equipos = await this.prisma.team.findMany({
      where: { accountId, members: { some: { membership: { userId } } } },
      select: { id: true, members: { select: { membership: { select: { userId: true } } } } },
    });
    return { teamIds: equipos.map((e) => e.id), userIds: [...new Set(equipos.flatMap((e) => e.members.map((m) => m.membership.userId)))] };
  }

  private async estaBloqueada(accountId: string): Promise<boolean> {
    return estaBloqueada(this.prisma, accountId);
  }

  private async resolveRole(user: AuthUser, accountId: string): Promise<Acceso | null> {
    const membership = await this.prisma.membership.findUnique({
      where: { accountId_userId: { accountId, userId: user.id } },
      select: { role: true, permisos: true, channelIds: true, isActive: true, account: { select: { status: true } } },
    });
    if (membership?.isActive) {
      if (membership.account.status === 'SUSPENDED' && !user.isPlatformAdmin) {
        throw new ForbiddenException('Esta cuenta está suspendida. Contacta a tu agencia.');
      }
      return { role: membership.role, permisos: membership.role === 'ADVISOR' ? leerPermisos(membership.permisos) : null, canales: canalesDe(membership) };
    }
    if (user.isPlatformAdmin) {
      const exists = await this.prisma.account.count({ where: { id: accountId } });
      if (!exists) return null;
      // G3 · El operador que no es miembro entra a ver una cuenta solo si anotó el motivo (Empresas → Entrar): lo exige el servidor.
      const soporte = await sesionDeSoporte(this.prisma, user.id, accountId);
      if (!soporte.vigente) {
        throw new ForbiddenException({ message: MENSAJE_ENTRADA_SIN_MOTIVO, code: ENTRADA_SIN_MOTIVO });
      }
      // Ve la cuenta completa (como el propietario); lo que puede cambiar lo decide la sesión de soporte, no el rol.
      return { role: 'OWNER', soporte };
    }
    // X5 · Quien es del equipo de la plataforma nunca entra por la puerta de agencia, lleve o no poderes de operador esta sesión: esa puerta
    // lo dejaría escribir en cuentas de clientes sin motivo, sin permiso y sin anotación. Entra desde el administrador, con su motivo.
    if (user.esDelEquipoDeLaPlataforma) {
      throw new ForbiddenException('Para entrar a esta cuenta usa el administrador e indica el motivo (Empresas → Entrar).');
    }
    // Un administrador de agencia entra a las cuentas de su agencia como ADMIN.
    const agencyAccess = await this.prisma.account.count({
      where: { id: accountId, agency: { members: { some: { userId: user.id } } } },
    });
    return agencyAccess ? { role: 'ADMIN' } : null;
  }
}
