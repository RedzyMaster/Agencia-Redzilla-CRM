import { api } from "@/lib/api/client";

export const perfilService = {
  guardarNombre: (name: string) => api.patch<{ name: string }>("/perfil/nombre", { name }, { noAccount: true }),
  cerrarOtrasSesiones: () => api.post<{ cerradas: number }>("/auth/sesiones/cerrar-otras", {}, { noAccount: true }),
  /** P4 · Guarda (o quita, con null) el WhatsApp de la persona. Es suyo, no de una cuenta. */
  guardarWhatsapp: (whatsapp: string | null) => api.patch<{ whatsapp: string | null }>("/perfil/whatsapp", { whatsapp }, { noAccount: true }),
};
