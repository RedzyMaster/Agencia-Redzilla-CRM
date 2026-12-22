import type { IncomingMessage, ServerResponse } from 'node:http';

/** La API solo responde datos: el navegador no debe cargar ni mostrar nada a partir de una respuesta suya. */
const CSP_API = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
/** Las páginas de documentación (Swagger) sí son páginas: cargan sus propios archivos, nada de fuera. */
const CSP_DOCS = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
const RUTA_DE_DOCS = /^\/api\/(v1\/)?docs($|[/?])/;

const CABECERAS: Record<string, string> = {
  // Sin `includeSubDomains` ni `preload`: solo compromete a este dominio. El navegador la ignora si llega por http.
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(self), geolocation=(self), payment=(), usb=()',
};

/** Va antes que las rutas: una ruta que ponga su propia cabecera (los archivos de los chats) manda. */
export function securityHeaders(req: IncomingMessage, res: ServerResponse, next: () => void): void {
  for (const [nombre, valor] of Object.entries(CABECERAS)) res.setHeader(nombre, valor);
  res.setHeader('Content-Security-Policy', RUTA_DE_DOCS.test(req.url ?? '') ? CSP_DOCS : CSP_API);
  next();
}

export function applySecurityHeaders(app: { use(middleware: typeof securityHeaders): unknown; disable(setting: string): unknown }): void {
  app.disable('x-powered-by');
  app.use(securityHeaders);
}
