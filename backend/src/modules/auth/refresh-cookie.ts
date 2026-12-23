import type { Response } from 'express';
import { env } from '../../config/env.js';
import { ADMIN_REFRESH_TTL_DAYS, REFRESH_TTL_DAYS } from './auth.service.js';

export const REFRESH_COOKIE = 'redzy_rt';

export function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: env().NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: REFRESH_TTL_DAYS * 86_400_000,
  });
}

/** X3 · Cookie propia del administrador: otro nombre y otra ruta, no se mezcla con la de clientes. */
export const ADMIN_REFRESH_COOKIE = 'redzy_art';
export const ADMIN_COOKIE_PATH = '/api/admin-auth';

export function setAdminRefreshCookie(res: Response, token: string) {
  res.cookie(ADMIN_REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: env().NODE_ENV === 'production',
    sameSite: 'strict',
    path: ADMIN_COOKIE_PATH,
    maxAge: ADMIN_REFRESH_TTL_DAYS * 86_400_000,
  });
}
