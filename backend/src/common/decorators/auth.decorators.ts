import { createParamDecorator, ExecutionContext, SetMetadata, UseGuards, applyDecorators } from '@nestjs/common';
import type { AccountRole } from '../../generated/prisma/client.js';
import { AccountGuard } from '../guards/account.guard.js';
import type { Permiso as NombreDePermiso } from '../context/permisos.js';

export const PERMISO = 'redzy:permiso';
/**
 * Rol «Personalizado»: en esta ruta manda su interruptor y no la lista de roles. A los demás roles no les cambia nada.
 */
export const Permiso = (permiso: NombreDePermiso) => SetMetadata(PERMISO, permiso);

export const IS_PUBLIC = 'redzy:isPublic';
export const ROLES = 'redzy:roles';
export const PLATFORM_ADMIN = 'redzy:platformAdmin';
export const SESION_ADMIN = 'redzy:sesionAdmin';
export const PERSONA_PROPIA = 'redzy:personaPropia';
export const PERMITIDO_BLOQUEADA = 'redzy:permitidoBloqueada';
export const LECTURA_DE_SOPORTE = 'redzy:lecturaDeSoporte';

/**
 * X5 · Ruta que no es GET pero no cambia nada de la cuenta del cliente (una vista previa, o quitar el propio dispositivo de los avisos):
 * el operador en sesión de soporte la usa en solo lectura. Se marca una por una; lo que no esté marcado y no sea GET pide permiso de escritura.
 */
export const LecturaDeSoporte = () => SetMetadata(LECTURA_DE_SOPORTE, true);

/** Ruta que una cuenta bloqueada por falta de pago SÍ puede usar: ver su cuenta, pagar y desconectar el WhatsApp (A4). */
export const PermitidoBloqueada = () => SetMetadata(PERMITIDO_BLOQUEADA, true);

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  isPlatformAdmin: boolean;
  /**
   * X5 · La persona ES del equipo de la plataforma, lleve o no poderes de operador esta sesión (`isPlatformAdmin` puede ser falso con la
   * sesión de clientes). A quien es del equipo no le abre cuentas su membresía de agencia: entra con motivo, en solo lectura.
   */
  esDelEquipoDeLaPlataforma?: boolean;
}

/** Ruta abierta, sin sesión. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Ruta solo para el operador de la plataforma. */
export const PlatformAdmin = () => SetMetadata(PLATFORM_ADMIN, true);

/** X3 · Ruta de la persona (no de una cuenta) que solo toca su propia fila: la abren por igual la sesión de clientes y la del administrador. */
export const PersonaPropia = () => SetMetadata(PERSONA_PROPIA, true);

/** X3 · Ruta de la sesión propia del administrador (`/admin-auth/me`): solo la abre un token con audiencia «admin». */
export const SesionAdmin = () => SetMetadata(SESION_ADMIN, true);

/**
 * Ruta dentro de una cuenta (X-Account-Id). Sin roles = cualquier miembro.
 * Con roles = solo esos roles.
 */
export const AccountScoped = (...roles: AccountRole[]) =>
  applyDecorators(SetMetadata(ROLES, roles), UseGuards(AccountGuard));

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});
