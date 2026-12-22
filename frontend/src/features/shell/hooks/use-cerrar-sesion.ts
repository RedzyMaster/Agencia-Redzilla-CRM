"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { authService } from "@/features/auth/api/auth.service";
import { useSession } from "@/features/auth/store/session.store";
import { detachDeviceFromServer } from "@/features/push";
import { disconnectRealtime } from "@/lib/realtime/socket";

/** Cierra la sesión: este dispositivo deja de recibir avisos, se corta el tiempo real y se vuelve al login. */
export function useCerrarSesion() {
  const clear = useSession((s) => s.clear);
  const router = useRouter();
  const qc = useQueryClient();
  return async function cerrarSesion() {
    // X5 · Quien cierra sesión estando en la cuenta de un cliente vuelve antes a la suya: ahí está registrado su dispositivo, y en la
    // ajena (solo lectura) el servidor no le dejaría quitarlo.
    const { user, activeAccountId } = useSession.getState();
    if (!user?.accounts.some((a) => a.id === activeAccountId && !a.porOperador)) {
      useSession.setState({ activeAccountId: user?.accounts.find((a) => !a.porOperador)?.id ?? null });
    }
    // Antes de cerrar la sesión (hace falta el token): este dispositivo deja de recibir los avisos de esta persona.
    await detachDeviceFromServer().catch(() => undefined);
    await authService.logout().catch(() => undefined);
    disconnectRealtime();
    qc.clear();
    clear();
    router.replace("/login");
  };
}
