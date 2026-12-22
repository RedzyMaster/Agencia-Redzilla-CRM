import { api } from "@/lib/api/client";
import { rutaAuth } from "@/lib/modo-admin";
import type { AuthResponse, SessionUser } from "../types";

export const authService = {
  login: (email: string, password: string) => api.post<AuthResponse>(`${rutaAuth()}/login`, { email, password }, { noAccount: true }),
  logout: () => api.post<void>(`${rutaAuth()}/logout`, {}, { noAccount: true }),
  me: () => api.get<SessionUser>(`${rutaAuth()}/me`, { noAccount: true }),
  invitationPreview: (token: string) => api.post<{ pideTerminos: boolean }>("/auth/invitations/preview", { token }, { noAccount: true }),
  acceptInvitation: (token: string, name: string, password: string, termsVersion?: string) =>
    api.post<AuthResponse>("/auth/invitations/accept", { token, name, password, termsVersion }, { noAccount: true }),
  register: (datos: { businessName: string; email: string; password: string; termsVersion: string }) => api.post<{ ok: true }>("/auth/register", datos, { noAccount: true }),
  verifyEmail: (token: string, password: string) => api.post<AuthResponse>("/auth/register/verify", { token, password }, { noAccount: true }),
  googlePending: (token: string) => api.post<{ name: string; email: string }>("/auth/google/pending", { token }, { noAccount: true }),
  googleComplete: (token: string, businessName: string, termsVersion: string) => api.post<AuthResponse>("/auth/google/complete", { token, businessName, termsVersion }, { noAccount: true }),
  facebookPending: (token: string) => api.post<{ name: string; email: string | null }>("/auth/facebook/pending", { token }, { noAccount: true }),
  facebookCode: (token: string, email: string, businessName: string) => api.post<{ ok: true }>("/auth/facebook/code", { token, email, businessName }, { noAccount: true }),
  facebookConfirm: (token: string, code: string, termsVersion: string) => api.post<AuthResponse>("/auth/facebook/confirm", { token, code, termsVersion }, { noAccount: true }),
  forgotPassword: (email: string) => api.post<{ ok: true }>("/auth/password/forgot", { email }, { noAccount: true }),
  resetPassword: (token: string, password: string) => api.post<AuthResponse>("/auth/password/reset", { token, password }, { noAccount: true }),
};
