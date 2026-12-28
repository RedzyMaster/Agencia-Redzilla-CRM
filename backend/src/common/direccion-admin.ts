import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * X6 · El administrador de la plataforma vive en su propia dirección (`admin.<dominio>`). Aquí se responde, en un solo sitio,
 * la pregunta «¿esta petición llegó por la dirección del administrador?», y con ella se cierra cada puerta en la dirección que no es la suya.
 * El nombre se reconoce igual que en la web (`frontend/src/lib/modo-admin.ts`): empieza por `admin.`.
 */
const PREFIJO = 'admin.';

type Cabeceras = Record<string, string | string[] | undefined>;

export function esHostAdmin(host: string | null | undefined): boolean {
  const nombre = (host ?? '').trim().toLowerCase().split(':')[0] ?? '';
  return nombre.startsWith(PREFIJO);
}

const primero = (valor: string | string[] | undefined): string => (Array.isArray(valor) ? valor[0] : valor)?.split(',')[0]?.trim() ?? '';

/**
 * El nombre por el que llegó la petición. En producción solo cuenta `Host`: Traefik lo entrega tal cual y un navegador no puede
 * falsificarlo, mientras que `X-Forwarded-Host` sí se puede escribir desde una página. Fuera de producción la web reenvía `/api`
 * por dentro (`next dev`) y el nombre original llega en `X-Forwarded-Host`.
 */
export function hostDeLaPeticion(cabeceras: Cabeceras, nodeEnv: string | undefined): string {
  const reenviado = nodeEnv === 'production' ? '' : primero(cabeceras['x-forwarded-host']);
  return reenviado || primero(cabeceras.host);
}

/** ¿Llegó por la dirección del administrador? Es lo que *abre* lo suyo: su ingreso, sus rutas y su sesión. */
export function llegoPorElAdmin(cabeceras: Cabeceras, nodeEnv: string | undefined): boolean {
  return esHostAdmin(hostDeLaPeticion(cabeceras, nodeEnv));
}

const todos = (valor: string | string[] | undefined): string[] => (Array.isArray(valor) ? valor : [valor ?? '']).flatMap((v) => v.split(','));

/**
 * ¿Pudo llegar por la dirección del administrador? Es lo que *cierra* lo de clientes, y para cerrar basta con que `Host` o
 * `X-Forwarded-Host` la nombren, en cualquier entorno. En producción una petición puede dar un rodeo: Traefik solo manda a la API lo
 * que empieza exactamente por `/api`; `/API/…` va a la web, que la reenvía con su nombre interno en `Host` y deja el original en
 * `X-Forwarded-Host`. Para abrir no sirve (eso lo decide `llegoPorElAdmin`): falsificar la cabecera solo le cierra puertas a quien lo hace.
 */
export function pudoLlegarPorElAdmin(cabeceras: Cabeceras): boolean {
  return [...todos(cabeceras.host), ...todos(cabeceras['x-forwarded-host'])].some(esHostAdmin);
}

/** Lo que solo existe en la dirección del administrador: su ingreso y sus rutas de operador. */
export const SOLO_EN_EL_ADMIN = ['/api/admin-auth', '/api/admin'];
/** Lo que es de clientes o de terceros y no existe en la dirección del administrador: ingreso, registro, avisos de Meta y Bold, webchat, API pública y simulador. */
export const NUNCA_EN_EL_ADMIN = ['/api/auth', '/api/webhooks', '/api/webchat', '/api/v1', '/api/dev'];

type Paso = (req: IncomingMessage, res: ServerResponse, next: () => void) => void;

function noExiste(res: ServerResponse): void {
  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ statusCode: 404, message: 'No existe', error: 'Not Found' }));
}

/**
 * Va antes que las rutas. Con el interruptor (`ADMIN_AUDIENCE_ENFORCED`) encendido, lo del administrador responde 404 fuera de su
 * dirección y lo de clientes responde 404 dentro de ella. Los prefijos los compara Express, igual que al enrutar (sin distinguir
 * mayúsculas y por segmento): una ruta que llegaría a un controlador no puede esquivar la puerta escribiéndose distinto.
 */
export function applyPuertaPorDireccion(app: { use(rutas: string[], paso: Paso): unknown }, o: { exigida: boolean; nodeEnv: string | undefined }): void {
  if (!o.exigida) return;
  const pasaSi = (permitida: (cabeceras: Cabeceras) => boolean): Paso => (req, res, next) => {
    if (permitida(req.headers)) next();
    else noExiste(res);
  };
  app.use(SOLO_EN_EL_ADMIN, pasaSi((cabeceras) => llegoPorElAdmin(cabeceras, o.nodeEnv)));
  app.use(NUNCA_EN_EL_ADMIN, pasaSi((cabeceras) => !pudoLlegarPorElAdmin(cabeceras)));
}

interface OpcionesDeCors {
  origin: string | boolean;
  credentials?: boolean;
}

/**
 * La dirección del administrador se usa solo desde su propia página: la API no le da permisos de CORS a ninguna otra, así la app de
 * clientes no puede leer nada de ella. No depende del interruptor, y como es cerrar, basta con que la petición haya podido llegar por
 * esa dirección. En la de clientes se da lo que diga `enClientes` (la API, su único origen; el tiempo real, lo de siempre).
 */
export function corsPorDireccion(enClientes: OpcionesDeCors) {
  return (req: { headers: Cabeceras }, responder: (error: Error | null, opciones: OpcionesDeCors) => void): void => {
    responder(null, pudoLlegarPorElAdmin(req.headers) ? { origin: false } : enClientes);
  };
}
