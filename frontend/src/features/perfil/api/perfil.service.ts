import { api } from "@/lib/api/client";
import { currentSubscription } from "@/features/push";
import { getSocket } from "@/lib/realtime/socket";

export const perfilService = {
  guardarNombre: (name: string) => api.patch<{ name: string }>("/perfil/nombre", { name }, { noAccount: true }),
  guardarFoto: (photo: string | null) => api.patch<{ avatarUrl: string | null }>("/perfil/foto", { photo }, { noAccount: true }),
  cerrarOtrasSesiones: async () => {
    // Este navegador conserva sus avisos y su conexión en vivo.
    const avisos = (await currentSubscription().catch(() => null))?.endpoint;
    return api.post<{ cerradas: number }>("/auth/sesiones/cerrar-otras", { avisos, conexion: getSocket()?.id }, { noAccount: true });
  },
  /** P4 · Guarda (o quita, con null) el WhatsApp de la persona. Es suyo, no de una cuenta. */
  guardarWhatsapp: (whatsapp: string | null) => api.patch<{ whatsapp: string | null }>("/perfil/whatsapp", { whatsapp }, { noAccount: true }),
};
