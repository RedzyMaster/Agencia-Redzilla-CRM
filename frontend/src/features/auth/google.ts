import type { SessionUser } from "./types";

/** Pantallas de Redzy a las que puede volver la persona desde Google: coinciden con las que acepta el servidor. */
export type OrigenGoogle = "login" | "registro";

/** Salir desde una invitación: con qué enlace, y qué versión de los términos aceptó (solo se le pide al propietario). */
export type DesdeInvitacion = { invitacion: string; terminos?: string };

export const consultaDeOrigen = (origen: OrigenGoogle | DesdeInvitacion) =>
  typeof origen === "string" ? `from=${origen}` : new URLSearchParams({ from: "invitacion", invitacion: origen.invitacion, ...(origen.terminos ? { terminos: origen.terminos } : {}) }).toString();

/** Dirección que abre el botón «Continuar con Google»: pasa por el servidor, que guarda lo que hay que recordar y manda a Google. */
export const urlDeGoogle = (origen: OrigenGoogle | DesdeInvitacion) => `/api/auth/google/start?${consultaDeOrigen(origen)}`;

/** Lo que solo puede pasar al unirse desde una invitación, igual para Google y Facebook. */
export const mensajesDeInvitacion = (proveedor: string): Record<string, string> => ({
  invitacion: "La invitación ya no es válida. Pide que te inviten otra vez.",
  "otro-correo": `Esa cuenta de ${proveedor} no es la del correo invitado. Usa la de ese correo o pide el código.`,
  "otra-cuenta": `Ese correo o esa cuenta de ${proveedor} ya están unidos a otra persona. Pide el código a tu correo.`,
  terminos: "Acepta los términos y vuelve a intentarlo.",
  "no-se-pudo": "No pudimos unirte al equipo. Avisa a quien te invitó.",
});

const MENSAJES: Record<string, string> = {
  denegado: "No diste permiso en Google. Intenta de nuevo o entra con tu correo.",
  "no-disponible": "El acceso con Google no está disponible por ahora. Entra con tu correo.",
  "intenta-de-nuevo": "No pudimos entrar con Google. Intenta de nuevo.",
  "correo-sin-verificar": "Google no tiene verificado ese correo. Entra con tu correo: te enviamos un código.",
  "otra-cuenta": "Ese correo ya está unido a otra cuenta de Google. Usa esa o entra con tu correo.",
};

/** El mensaje de un código `?google=` de la dirección; `null` si no hay o no se conoce. */
export function mensajeDeGoogle(codigo: string | null): string | null {
  return codigo ? (MENSAJES[codigo] ?? mensajesDeInvitacion("Google")[codigo] ?? MENSAJES["intenta-de-nuevo"]!) : null;
}

/** A dónde va quien acaba de entrar; `null` si su usuario no tiene ninguna cuenta a la que entrar. */
export function destinoDeEntrada(user: SessionUser): string | null {
  // X1 · Las cuentas que el operador ve «por ser del equipo» no son suyas: sin una propia, entra al administrador.
  if (user.accounts.some((a) => !a.porOperador)) return "/bandeja";
  if (user.isPlatformAdmin) return "/admin/empresas";
  // X2 · De una agencia y sin cuenta: aún no hay panel de agencias, y el administrador le daba un 403. Ve una pantalla neutra.
  if (user.agencies.length > 0) return "/sin-cuenta";
  return null;
}
