import { AsyncLocalStorage } from 'node:async_hooks';
import { ForbiddenException } from '@nestjs/common';
import type { AccountRole } from '../../generated/prisma/client.js';
import type { PermisosPropios } from './permisos.js';

export interface TenantScope {
  userId: string;
  accountId: string;
  role: AccountRole;
  isPlatformAdmin: boolean;
  /** La cuenta venció sin pago (A4): solo pasan las rutas marcadas con @PermitidoBloqueada. Lo llena AccountGuard. */
  bloqueada?: boolean;
  /** R1 · La cuenta ve la versión recortada (Básico y prueba). Lo llena AccountGuard. */
  basico?: boolean;
  /** «El primero que responde»: este asesor también ve los chats sin responsable, para poder tomarlos. Lo llena AccountGuard. */
  veSinAsignar?: { sinEquipo: boolean; equipos: string[] };
  /** Rol «Personalizado»: sus interruptores y su alcance. Lo llena AccountGuard. */
  permisos?: PermisosPropios;
  /** Alcance «los de sus equipos»: sus equipos y la gente que hay en ellos. Lo llena AccountGuard. */
  deSusEquipos?: { teamIds: string[]; userIds: string[] };
  /** Canales a los que está limitado; sin valor ve todos. Lo llena AccountGuard. */
  canales?: string[];
  /** X5 · El operador está en una cuenta ajena (sesión de soporte): `escritura` dice si tiene el permiso vigente. Lo llena AccountGuard. */
  soporte?: { escritura: boolean };
}

interface Store {
  scope?: TenantScope;
}

const storage = new AsyncLocalStorage<Store>();

/**
 * Contexto de la cuenta activa para la petición en curso.
 * TenantContextMiddleware abre el almacén por petición, AccountGuard lo llena
 * y los servicios lo leen para filtrar siempre por accountId.
 * Los workers (colas) usan run() con el scope del trabajo.
 */
export const TenantContext = {
  /** Abre un almacén vacío (middleware HTTP). */
  open<T>(fn: () => T): T {
    return storage.run({}, fn);
  },
  run<T>(scope: TenantScope, fn: () => T): T {
    return storage.run({ scope }, fn);
  },
  set(scope: TenantScope) {
    const store = storage.getStore();
    if (!store) throw new Error('TenantContext sin abrir: falta TenantContextMiddleware');
    store.scope = scope;
  },
  current(): TenantScope {
    const scope = storage.getStore()?.scope;
    if (!scope) throw new ForbiddenException('Se requiere una cuenta activa (encabezado X-Account-Id)');
    return scope;
  },
  maybe(): TenantScope | undefined {
    return storage.getStore()?.scope;
  },
};

/** Roles con visión de equipo completo (no solo lo propio). */
export const TEAM_ROLES: AccountRole[] = ['OWNER', 'ADMIN', 'MANAGER', 'VIEWER'];
export const MANAGE_ROLES: AccountRole[] = ['OWNER', 'ADMIN', 'MANAGER'];
export const ADMIN_ROLES: AccountRole[] = ['OWNER', 'ADMIN'];
/** Roles que pueden escribir (el observador solo lee). */
export const WRITE_ROLES: AccountRole[] = ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'];

/**
 * Qué chats y contactos ve: 'todos', 'suyos', o lo suyo más lo de sus equipos. Solo vale para chats y contactos:
 * embudo, seguimientos, difusiones e informes siguen con la regla del rol (`isAdvisorScoped`).
 */
export function alcanceDeClientes(scope: TenantScope): 'todos' | 'suyos' | { teamIds: string[]; userIds: string[] } {
  if (!isAdvisorScoped(scope) || scope.permisos?.ve === 'todos') return 'todos';
  if (scope.permisos?.ve === 'equipos') return scope.deSusEquipos ?? 'suyos';
  return 'suyos';
}

/** El asesor ve solo lo suyo. */
export function isAdvisorScoped(scope: TenantScope) {
  return scope.role === 'ADVISOR';
}
