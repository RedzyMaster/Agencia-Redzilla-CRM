import type { NextConfig } from "next";
import { CABECERAS_DE_SEGURIDAD, CABECERAS_DE_SEGURIDAD_DEL_ADMIN, HOST_DEL_ADMIN } from "./cabeceras";

const API_URL = process.env.API_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  // La app tras el inicio de sesión es interactiva (client components + TanStack Query):
  // no usamos Cache Components ni prerender de datos.
  cacheComponents: false,
  // X3 · En desarrollo el administrador se abre en admin.localhost (otro origen que localhost).
  allowedDevOrigins: ["admin.localhost"],
  // El circulito "N" de Next que solo sale al desarrollar se pone abajo a la izquierda y, en el móvil, tapa botones de esa esquina (p. ej. «Cancelar» al reenviar).
  devIndicators: false,
  // No anunciar con qué está hecha la web.
  poweredByHeader: false,
  // Reenviar un video pesado lo comprime en el servidor y puede tardar minutos: por defecto Next corta la espera a los 30 s y la persona vería un error aunque el envío siga.
  experimental: { proxyTimeout: 12 * 60 * 1000 },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // El service worker nunca se cachea (si no, una versión vieja se queda pegada) y solo puede cargar código propio.
  async headers() {
    return [
      // S6 · Todo menos /api, que pone las suyas. Va primero: la regla de /sw.js de abajo gana con su CSP.
      { source: "/((?!api(?:/|$)).*)", missing: [{ type: "host", value: HOST_DEL_ADMIN }], headers: CABECERAS_DE_SEGURIDAD },
      // X6 · La dirección del administrador conecta su tiempo real a sí misma: solo sus páginas llevan ese permiso.
      { source: "/((?!api(?:/|$)).*)", has: [{ type: "host", value: HOST_DEL_ADMIN }], headers: CABECERAS_DE_SEGURIDAD_DEL_ADMIN },
      // Redzys, logos y fondos: el navegador los guarda un día y los renueva por detrás, en vez de preguntar en cada visita.
      {
        source: "/:carpeta(redzy|brand|iconos|fondos)/:archivo*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  // Mismo origen para la API: las cookies de sesión (refresh token) funcionan sin CORS.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;
