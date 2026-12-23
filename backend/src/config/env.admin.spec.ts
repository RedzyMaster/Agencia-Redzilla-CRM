import { describe, expect, it } from 'vitest';

/** X3 · Sin configuración, el ingreso del administrador permite 5 intentos por minuto y la audiencia no se exige. */
describe('env · ingreso del administrador', () => {
  it('valores por defecto', async () => {
    Object.assign(process.env, {
      DATABASE_URL: 'postgresql://x:x@127.0.0.1:5999/x',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
    });
    delete process.env.ADMIN_LOGIN_PER_MINUTE;
    delete process.env.ADMIN_AUDIENCE_ENFORCED;
    const { env } = await import('./env.js');
    expect(env().ADMIN_LOGIN_PER_MINUTE).toBe(5);
    expect(env().ADMIN_AUDIENCE_ENFORCED).toBe(false);
  });
});
