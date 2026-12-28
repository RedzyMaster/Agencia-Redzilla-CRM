"use client";

import { io, type Socket } from "socket.io-client";
import { origenDelTiempoReal } from "@/lib/modo-admin";

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000";

/** X6 · El tiempo real del administrador se conecta a su propia dirección (admin.…), no a la de clientes. */
const direccionDelTiempoReal = () => origenDelTiempoReal(SOCKET_URL, window.location.hostname);

let socket: Socket | null = null;
let key = "";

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
