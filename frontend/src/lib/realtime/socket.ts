"use client";

import { io, type Socket } from "socket.io-client";
import { refreshSession } from "@/lib/api/client";
import { useSession } from "@/features/auth/store/session.store";
import { origenDelTiempoReal } from "@/lib/modo-admin";

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000";

/** X6 · El tiempo real del administrador se conecta a su propia dirección (admin.…), no a la de clientes. */
const direccionDelTiempoReal = () => origenDelTiempoReal(SOCKET_URL, window.location.hostname);

let socket: Socket | null = null;
let key = "";
let ultimoReintento = 0;

/**
 * Cuando corta el servidor (p. ej. «Cerrar las demás sesiones» desde otra pestaña), socket.io no vuelve solo: se renueva la sesión y,
 * si sigue viva, se reconecta. Un aparato cerrado no puede renovar. Como máximo una vez cada 30 s, para no insistir si el servidor rechaza.
 */
function volverSiLaSesionSigue(s: Socket, accountId: string) {
  s.on("disconnect", async (motivo) => {
    if (motivo !== "io server disconnect" || Date.now() - ultimoReintento < 30_000) return;
    ultimoReintento = Date.now();
    if (!(await refreshSession()) || socket !== s) return;
    s.auth = { token: useSession.getState().accessToken, accountId };
    s.connect();
  });
}

/** Conexión Socket.IO autenticada para la cuenta activa (una por pestaña). */
export function connectRealtime(token: string, accountId: string): Socket {
  const nextKey = `${accountId}`;
  if (socket && key === nextKey) {
    socket.auth = { token, accountId };
    return socket;
  }
  socket?.disconnect();
  key = nextKey;
  socket = io(direccionDelTiempoReal(), { path: "/socket.io", transports: ["websocket"], auth: { token, accountId } });
  volverSiLaSesionSigue(socket, accountId);
  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectRealtime() {
  socket?.disconnect();
  socket = null;
  key = "";
}
