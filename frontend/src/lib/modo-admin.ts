/**
 * X3 · El administrador de la plataforma vive en su propia dirección (admin.redzy.app): otro origen, así que su sesión
 * (memoria de la página y cookie) no se mezcla con la de la app de clientes aunque estén abiertas en el mismo navegador.
 */
const PREFIJO = "admin.";

/** ¿Este nombre de dirección es el del administrador? (`admin.…`, o el que se fije en NEXT_PUBLIC_ADMIN_HOST.) */
export function esHostAdmin(host: string | null | undefined): boolean {
  const nombre = (host ?? "").split(":")[0].toLowerCase();
  if (!nombre) return false;
  const fijo = (process.env.NEXT_PUBLIC_ADMIN_HOST ?? "").trim().toLowerCase();
  return nombre.startsWith(PREFIJO) || (fijo !== "" && nombre === fijo);
}

/** En el navegador: ¿esta página es la del administrador? */
export function modoAdmin(): boolean {
  return typeof window !== "undefined" && esHostAdmin(window.location.hostname);
}

/** La dirección de la app de clientes: un enlace que se le manda a un cliente nunca puede salir con «admin.». */
export function origenClientes(origen: string): string {
  const url = new URL(origen);
  if (url.hostname.startsWith(PREFIJO)) url.hostname = url.hostname.slice(PREFIJO.length);
  return url.origin;
}

/** Dónde vive el ingreso y la sesión: la ruta de clientes o la propia del administrador. */
export function rutaAuth(): "/auth" | "/admin-auth" {
  return modoAdmin() ? "/admin-auth" : "/auth";
}

/**
 * Vuelve solo a una página propia: se resuelve la dirección como lo hace el navegador (que ignora tabuladores y saltos de línea)
 * y se exige que siga en el mismo origen. Cualquier otra cosa cae en `porDefecto`.
 */
export function destinoSeguro(next: string | null | undefined, porDefecto: string): string {
  if (!next || !next.startsWith("/")) return porDefecto;
  try {
    const base = "http://origen.interno";
    const url = new URL(next, base);
    return url.origin === base ? `${url.pathname}${url.search}${url.hash}` : porDefecto;
  } catch {
    return porDefecto;
  }
}

/** Páginas de la app de clientes que no existen en la dirección del administrador (se vuelve a su ingreso). */
const SOLO_CLIENTES = ["/registro", "/invitacion", "/clave", "/ingreso"];

export type Decision = { tipo: "pasar" } | { tipo: "reescribir"; a: string } | { tipo: "redirigir"; a: string };

/** Decide qué hacer con una dirección según quién la pide. Es pura para poder probarla sin servidor. */
export function decidirRuta(host: string | null | undefined, ruta: string): Decision {
  if (esHostAdmin(host)) {
    if (ruta === "/login") return { tipo: "reescribir", a: "/ingreso-admin" };
    if (ruta === "/ingreso-admin" || SOLO_CLIENTES.some((p) => ruta === p || ruta.startsWith(`${p}/`))) return { tipo: "redirigir", a: "/login" };
    return { tipo: "pasar" };
  }
  // En la app de clientes el ingreso del administrador no existe.
  if (ruta === "/ingreso-admin") return { tipo: "reescribir", a: "/no-existe" };
  return { tipo: "pasar" };
}
