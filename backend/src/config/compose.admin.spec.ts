import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** X3 · Sin estas líneas la dirección del administrador no existe en el servidor y el interruptor de Dokploy no hace nada. */
const compose = readFileSync(fileURLToPath(new URL('../../../docker-compose.prod.yml', import.meta.url)), 'utf8');

const regla = (router: string) => compose.match(new RegExp(`traefik\\.http\\.routers\\.${router}\\.rule=(.+)`))?.[1]?.trim();
const tiene = (etiqueta: string) => compose.includes(`- traefik.http.routers.${etiqueta}`);

describe('docker-compose.prod.yml · administrador (X3)', () => {
  it('la API recibe el interruptor, apagado si no se define', () => {
    expect(compose).toContain('ADMIN_AUDIENCE_ENFORCED: ${ADMIN_AUDIENCE_ENFORCED:-false}');
    expect(compose).toContain('ADMIN_LOGIN_PER_MINUTE: ${ADMIN_LOGIN_PER_MINUTE:-5}');
  });

  it('admin.<dominio> llega a la web y a la API con certificado', () => {
    expect(regla('redzilla-admin-web')).toBe('Host(`admin.${DOMAIN}`)');
    expect(regla('redzilla-admin-api')).toBe('Host(`admin.${DOMAIN}`) && (PathPrefix(`/api`) || PathPrefix(`/socket.io`))');
    for (const [router, servicio, prioridad] of [['redzilla-admin-web', 'redzilla-web', 1], ['redzilla-admin-api', 'redzilla-api', 20]] as const) {
      expect(tiene(`${router}.entrypoints=websecure`)).toBe(true);
      expect(tiene(`${router}.tls.certresolver=letsencrypt`)).toBe(true);
      expect(tiene(`${router}.priority=${prioridad}`)).toBe(true);
      expect(tiene(`${router}.service=${servicio}`)).toBe(true);
    }
  });

  it('http://admin.<dominio> pasa a https', () => {
    expect(regla('redzilla-admin-http')).toBe('Host(`admin.${DOMAIN}`)');
    expect(tiene('redzilla-admin-http.entrypoints=web')).toBe(true);
    expect(tiene('redzilla-admin-http.middlewares=redzilla-https')).toBe(true);
  });
});
