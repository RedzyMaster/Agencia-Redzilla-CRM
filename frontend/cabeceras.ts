/**
 * S6 · Cabeceras de seguridad de la web. Las de la API están en `backend/src/common/security-headers.ts`.
 * Se calculan al compilar (`next build`). Si la app empieza a cargar algo de otro dominio, se añade aquí.
 */
import { origenAdmin } from "./src/lib/modo-admin";

const desarrollo = process.env.NODE_ENV !== "production";

/**
 * El tiempo real va a otro origen en local y al mismo dominio en producción.
 * X6 · En la dirección del administrador va a esa misma dirección (admin.…), y solo sus páginas pueden conectarse ahí.
 */
function origenesDelTiempoReal(deAdmin: boolean) {
  const base = new URL(process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000").origin;
  const origen = deAdmin ? origenAdmin(base) : base;
  return [origen, origen.replace(/^http/, "ws")];
}

const politica = (deAdmin: boolean): Record<string, string[]> => ({
  "default-src": ["'self'"],
  // 'unsafe-inline': Next escribe programas dentro de la página y, sin generar cada visita (nonce), no se pueden firmar.
  // connect.facebook.net: el asistente de Meta para conectar WhatsApp. 'unsafe-eval' solo al desarrollar (lo pide React).
  "script-src": ["'self'", "'unsafe-inline'", "https://connect.facebook.net", ...(desarrollo ? ["'unsafe-eval'"] : [])],
  "style-src": ["'self'", "'unsafe-inline'"],
  // Fotos de anuncios de Meta y logos de cada cuenta: llegan de cualquier dominio con https.
  "img-src": ["'self'", "data:", "blob:", "https:"],
  "media-src": ["'self'", "data:", "blob:"],
  "font-src": ["'self'", "data:"],
  "connect-src": ["'self'", "data:", "blob:", ...origenesDelTiempoReal(deAdmin), "https://*.facebook.com", "https://*.facebook.net"],
  // Videos de ayuda, mapa de las ubicaciones, asistente de Meta y archivos que se abren desde el navegador.
  "frame-src": ["'self'", "blob:", "https://www.youtube-nocookie.com", "https://player.vimeo.com", "https://maps.google.com", "https://www.google.com", "https://*.facebook.com"],
  // El visor de PDF del navegador.
  "object-src": ["'self'", "blob:"],
  "worker-src": ["'self'"],
  "manifest-src": ["'self'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
  "frame-ancestors": ["'none'"],
});

const contenido = (deAdmin: boolean) =>
  Object.entries(politica(deAdmin))
    .map(([directiva, origenes]) => `${directiva} ${origenes.join(" ")}`)
    .join("; ");

const cabeceras = (deAdmin: boolean) => [
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Micrófono (notas de voz y llamadas) y ubicación (enviarla en un chat) los usa la propia app.
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self), payment=(), usb=()" },
  { key: "Content-Security-Policy", value: contenido(deAdmin) },
];

/** Las de la app de clientes. */
export const CABECERAS_DE_SEGURIDAD = cabeceras(false);
/** X6 · Las de la dirección del administrador: iguales, salvo a dónde se conecta el tiempo real. */
export const CABECERAS_DE_SEGURIDAD_DEL_ADMIN = cabeceras(true);
/** Cómo reconoce Next la dirección del administrador al elegir cabeceras (nombre sin puerto, como `esHostAdmin`). */
export const HOST_DEL_ADMIN = "admin\\..*";
