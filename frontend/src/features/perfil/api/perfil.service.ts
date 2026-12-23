import { api } from "@/lib/api/client";

export const perfilService = {
  /** P4 · Guarda (o quita, con null) el WhatsApp de la persona. Es suyo, no de una cuenta. */
  guardarWhatsapp: (whatsapp: string | null) => api.patch<{ whatsapp: string | null }>("/perfil/whatsapp", { whatsapp }, { noAccount: true }),
};
