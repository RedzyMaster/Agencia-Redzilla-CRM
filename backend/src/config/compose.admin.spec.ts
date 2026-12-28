import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** X3 · Sin estas líneas la dirección del administrador no existe en el servidor y el interruptor de Dokploy no hace nada. */
const compose = readFileSync(resolve(import.meta.dirname, '../../../docker-compose.prod.yml'), 'utf8');

/** Las líneas vivas (sin comentarios) de un servicio, exactas y sin sangría. */
function servicio(nombre: string): string[] {
  const lineas = compose.split(/\r?\n/);
  const inicio = lineas.indexOf(`  ${nombre}:`);
  const fin = lineas.findIndex((l, i) => i > inicio && /^ {0,2}[^\s#]/.test(l));
  expect(inicio, nombre).toBeGreaterThanOrEqual(0);
  return lineas.slice(inicio, fin === -1 ? undefined : fin).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}
const api = servicio('redzilla-backend');
const web = servicio('redzilla-web');
/** Todas las etiquetas de un router, tal cual: ni una de más, de menos ni parecida. */
const router = (lineas: string[], nombre: string) => lineas.filter((l) => l.startsWith(`- traefik.http.routers.${nombre}.`)).map((l) => l.slice(`- traefik.http.routers.${nombre}.`.length)).sort();
const seguro = (regla: string, prioridad: number, servicioDe: string) => ['entrypoints=websecure', `priority=${prioridad}`, `rule=${regla}`, `service=${servicioDe}`, 'tls.certresolver=letsencrypt'];
const RUTAS_API = '&& (PathPrefix(`/api`) || PathPrefix(`/socket.io`))';
const SIN_CORS = 'middlewares=redzilla-admin-sin-cors';

describe('docker-compose.prod.yml · administrador (X3)', () => {
  it('la API (y no otro servicio) recibe el interruptor, apagado si no se define', () => {
    expect(api).toContain('ADMIN_AUDIENCE_ENFORCED: ${ADMIN_AUDIENCE_ENFORCED:-false}');
    expect(api).toContain('ADMIN_LOGIN_PER_MINUTE: ${ADMIN_LOGIN_PER_MINUTE:-5}');
  });

  it('X6 · la web recibe el mismo interruptor que la API, apagado si no se define: sin él seguiría mostrando el administrador en la dirección de clientes', () => {
    expect(web).toContain('ADMIN_AUDIENCE_ENFORCED: ${ADMIN_AUDIENCE_ENFORCED:-false}');
    // Va en el entorno del contenedor (se lee al atender cada petición), no como argumento de compilación.
    const desde = web.indexOf('environment:');
    expect(desde).toBeGreaterThan(web.indexOf('args:'));
    expect(web.indexOf('ADMIN_AUDIENCE_ENFORCED: ${ADMIN_AUDIENCE_ENFORCED:-false}')).toBeGreaterThan(desde);
    expect(web.filter((l) => l.startsWith('ADMIN_AUDIENCE_ENFORCED'))).toHaveLength(1);
  });

  it('admin.<dominio> llega a la web y a la API con certificado', () => {
    expect(router(web, 'redzilla-admin-web')).toEqual([...seguro('Host(`admin.${DOMAIN}`)', 1, 'redzilla-web'), SIN_CORS].sort());
    expect(router(api, 'redzilla-admin-api')).toEqual([...seguro(`Host(\`admin.\${DOMAIN}\`) ${RUTAS_API}`, 20, 'redzilla-api'), SIN_CORS].sort());
  });

  it('en admin.<dominio> la app de clientes no puede leer respuestas: se quitan los permisos de CORS', () => {
    for (const lineas of [api, web]) {
      expect(lineas).toContain('- traefik.http.middlewares.redzilla-admin-sin-cors.headers.customresponseheaders.Access-Control-Allow-Origin=');
      expect(lineas).toContain('- traefik.http.middlewares.redzilla-admin-sin-cors.headers.customresponseheaders.Access-Control-Allow-Credentials=');
    }
  });

  it('http://admin.<dominio> pasa a https', () => {
    expect(router(web, 'redzilla-admin-http')).toEqual(['entrypoints=web', 'middlewares=redzilla-https', 'rule=Host(`admin.${DOMAIN}`)', 'service=noop@internal'].sort());
  });

  it('las reglas del dominio principal no cambian', () => {
    expect(router(api, 'redzilla-api')).toEqual(seguro(`Host(\`\${DOMAIN}\`) ${RUTAS_API}`, 20, 'redzilla-api').sort());
    expect(router(web, 'redzilla-web')).toEqual(seguro('Host(`${DOMAIN}`)', 1, 'redzilla-web').sort());
    expect(router(web, 'redzilla-http')).toEqual(['entrypoints=web', 'middlewares=redzilla-https', 'rule=Host(`${DOMAIN}`)', 'service=noop@internal'].sort());
  });
});
