import { describe, expect, it, vi } from 'vitest';

vi.mock('../../config/env.js', () => ({ env: () => ({ NODE_ENV: 'production' }) }));
const { setAdminRefreshCookie, ADMIN_REFRESH_COOKIE, REFRESH_COOKIE } = await import('./refresh-cookie.js');

/** X3 · La cookie del administrador es propia, estricta y de 7 días. */
describe('cookie del administrador', () => {
  it('tiene su nombre, su ruta, httpOnly, sameSite estricta, secure en producción y 7 días', () => {
    const cookie = vi.fn();
    setAdminRefreshCookie({ cookie } as never, 'llave');
    expect(ADMIN_REFRESH_COOKIE).not.toBe(REFRESH_COOKIE);
    expect(cookie).toHaveBeenCalledWith(ADMIN_REFRESH_COOKIE, 'llave', { httpOnly: true, secure: true, sameSite: 'strict', path: '/api/admin-auth', maxAge: 7 * 86_400_000 });
  });
});
