import { api } from "@/lib/api/client";
import { rutaAuth } from "@/lib/modo-admin";
import type { AuthResponse, SessionUser } from "../types";

/** X7 · Lo que responde el ingreso del operador tras la contraseña: falta el código, o falta activarlo. */
export type InicioDeSegundoFactor = { paso: "codigo"; desafio: string } | { paso: "activar"; desafio: string; secreto: string; url: string };

export const authService = {
  loginDeOperador: (email: string, password: string) => api.post<InicioDeSegundoFactor>("/admin-auth/login", { email, password }, { noAccount: true }),
  codigoDeIngreso: (desafio: string, codigo: string) => api.post<AuthResponse & { codigosRestantes?: number }>("/admin-auth/codigo", { desafio, codigo }, { noAccount: true }),
  activarSegundoFactor: (desafio: string, codigo: string) => api.post<AuthResponse & { codigosDeRecuperacion: string[] }>("/admin-auth/activar", { desafio, codigo }, { noAccount: true }),
  cambiarTelefono: (codigo: string) => api.post<InicioDeSegundoFactor>("/admin-auth/cambiar-telefono", { codigo }, { noAccount: true }),
  login: (email: string, password: string) => api.post<AuthResponse>(`${rutaAuth()}/login`, { email, password }, { noAccount: true }),
  logout: () => api.post<void>(`${rutaAuth()}/logout`, {}, { noAccount: true }),
  me: () => api.get<SessionUser>(`${rutaAuth()}/me`, { noAccount: true }),
  codigoDisponible: () => api.get<{ disponible: boolean; clave: boolean }>("/auth/codigo", { noAccount: true }),
  pedirCodigo: (email: string, solicitud?: string) => api.post<{ ok: true; solicitud: string }>("/auth/codigo", { email, solicitud }, { noAccount: true }),
  entrarConCodigo: (email: string, codigo: string, solicitud: string) => api.post<AuthResponse>("/auth/codigo/entrar", { email, codigo, solicitud }, { noAccount: true }),
  pedirCodigoDeInvitacion: (token: string) => api.post<{ ok: true }>("/auth/invitations/codigo", { token }, { noAccount: true }),
  invitationPreview: (token: string) => api.post<{ pideTerminos: boolean; conCodigo?: boolean; correo?: string }>("/auth/invitations/preview", { token }, { noAccount: true }),
  terminosDeInvitacion: (token: string, termsVersion: string) => api.post<void>("/auth/invitations/terminos", { token, termsVersion }, { noAccount: true }),
  acceptInvitation: (token: string, name: string, prueba: { codigo: string; facebook?: string } | { password: string }, termsVersion?: string, photo?: string) =>
    api.post<AuthResponse>("/auth/invitations/accept", { token, name, ...prueba, termsVersion, photo }, { noAccount: true }),
  register: (datos: { businessName: string; email: string; termsVersion: string }) => api.post<{ ok: true; registro: string }>("/auth/register", datos, { noAccount: true }),
  reenviarCodigoDeRegistro: (token: string) => api.post<{ ok: true }>("/auth/register/codigo", { token }, { noAccount: true }),
  verificarRegistro: (token: string, codigo: string) => api.post<AuthResponse>("/auth/register/verify", { token, codigo }, { noAccount: true }),
  verifyEmail: (token: string, password: string) => api.post<AuthResponse>("/auth/register/verify", { token, password }, { noAccount: true }),
  googlePending: (token: string) => api.post<{ name: string; email: string }>("/auth/google/pending", { token }, { noAccount: true }),
  googleComplete: (token: string, businessName: string, termsVersion: string) => api.post<AuthResponse>("/auth/google/complete", { token, businessName, termsVersion }, { noAccount: true }),
  facebookPending: (token: string) => api.post<{ name: string; email: string | null }>("/auth/facebook/pending", { token }, { noAccount: true }),
  facebookCode: (token: string, email: string, businessName: string) => api.post<{ ok: true }>("/auth/facebook/code", { token, email, businessName }, { noAccount: true }),
  facebookConfirm: (token: string, code: string, termsVersion: string) => api.post<AuthResponse>("/auth/facebook/confirm", { token, code, termsVersion }, { noAccount: true }),
  forgotPassword: (email: string) => api.post<{ ok: true }>("/auth/password/forgot", { email }, { noAccount: true }),
  resetPassword: (token: string, password: string) => api.post<AuthResponse | { accessToken: null }>("/auth/password/reset", { token, password }, { noAccount: true }),
};
