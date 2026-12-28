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

/** X6 · La dirección del administrador que corresponde a una de clientes: el mismo nombre con «admin.» delante. */
export function origenAdmin(origen: string): string {
  const url = new URL(origen);
  if (!url.hostname.startsWith(PREFIJO)) url.hostname = `${PREFIJO}${url.hostname}`;
  return url.origin;
}

/**
 * X6 · A dónde conecta el tiempo real una página: la de la dirección del administrador (admin.…), a esa misma dirección;
 * cualquier otra, a la de siempre. `base` es NEXT_PUBLIC_SOCKET_URL y `nombre`, el de la página (sin puerto).
 */
export function origenDelTiempoReal(base: string, nombre: string): string {
  return nombre.toLowerCase().startsWith(PREFIJO) ? origenAdmin(base) : base;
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

/**
 * X6 · El interruptor ADMIN_AUDIENCE_ENFORCED tal como lo lee la API: solo el texto «true» lo enciende. Así la web y la API nunca
 * discrepan: con «false» (el valor por defecto del despliegue), vacío o sin definir, está apagado.
 */
export function interruptorEncendido(valor: string | undefined): boolean {
  return valor === "true";
}

/** Páginas de la app de clientes que no existen en la dirección del administrador (se vuelve a su ingreso). */
const SOLO_CLIENTES = ["/registro", "/invitacion", "/clave", "/ingreso"];

/** A dónde entra el administrador desde la portada de su dirección (la primera sección de su menú). */
const INICIO_DEL_ADMIN = "/admin/empresas";
const esPantallaDelAdmin = (ruta: string) => ruta === "/admin" || ruta.startsWith("/admin/");

export type Decision = { tipo: "pasar" } | { tipo: "reescribir"; a: string } | { tipo: "redirigir"; a: string };

/**
 * Decide qué hacer con una dirección según quién la pide. Es pura para poder probarla sin servidor.
 * X6 · `exclusivo` es el interruptor (ADMIN_AUDIENCE_ENFORCED): encendido, el administrador vive solo en su dirección.
 */
export function decidirRuta(host: string | null | undefined, ruta: string, exclusivo = false): Decision {
  if (esHostAdmin(host)) {
    if (ruta === "/login") return { tipo: "reescribir", a: "/ingreso-admin" };
    if (ruta === "/ingreso-admin" || SOLO_CLIENTES.some((p) => ruta === p || ruta.startsWith(`${p}/`))) return { tipo: "redirigir", a: "/login" };
    // La portada de esta dirección es el administrador, no la Bandeja de un cliente.
    if (exclusivo && ruta === "/") return { tipo: "redirigir", a: INICIO_DEL_ADMIN };
    return { tipo: "pasar" };
  }
  // En la app de clientes el ingreso del administrador no existe.
  if (ruta === "/ingreso-admin") return { tipo: "reescribir", a: "/no-existe" };
  // Ni sus pantallas, cuando vive solo en su dirección.
  if (exclusivo && esPantallaDelAdmin(ruta)) return { tipo: "reescribir", a: "/no-existe" };
  return { tipo: "pasar" };
}
