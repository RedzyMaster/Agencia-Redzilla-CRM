import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import request from 'supertest';
import { applySecurityHeaders, securityHeaders } from './security-headers.js';

const server = createServer((req: IncomingMessage, res: ServerResponse) => {
  securityHeaders(req, res, () => {
    if (req.url === '/api/archivo') res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.end('ok');
  });
});

describe('cabeceras de seguridad de la API', () => {
  it('van en cada respuesta', async () => {
    const res = await request(server).get('/api/health');
    expect(res.headers['strict-transport-security']).toBe('max-age=31536000');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['permissions-policy']).toContain('camera=()');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
  });

  it('una ruta puede poner su propia política (archivos de los chats)', async () => {
    const res = await request(server).get('/api/archivo');
    expect(res.headers['content-security-policy']).toBe("default-src 'none'");
  });

  it('las páginas de documentación pueden cargar sus propios archivos, y nada de fuera', async () => {
    for (const path of ['/api/v1/docs', '/api/v1/docs/swagger-ui.css', '/api/docs/', '/api/v1/docs?x=1']) {
      const csp = (await request(server).get(path)).headers['content-security-policy'];
      expect(csp).toContain("script-src 'self'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).not.toContain('https:');
    }
    const otra = (await request(server).get('/api/v1/docsfalso')).headers['content-security-policy'];
    expect(otra).not.toContain('script-src');
  });

  it('se registran en la aplicación y se quita el anuncio de Express', () => {
    const app = { use: vi.fn(), disable: vi.fn() };
    applySecurityHeaders(app);
    expect(app.disable).toHaveBeenCalledWith('x-powered-by');
    expect(app.use).toHaveBeenCalledWith(securityHeaders);
  });
});
