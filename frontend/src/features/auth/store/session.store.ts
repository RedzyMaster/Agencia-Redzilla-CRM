"use client";

import { create } from "zustand";
import type { SessionUser } from "../types";

const ACCOUNT_KEY = "redzy.activeAccountId";

interface SessionState {
  accessToken: string | null;
  user: SessionUser | null;
  activeAccountId: string | null;
  status: "loading" | "authenticated" | "anonymous";
  /** El servidor dijo «cuenta bloqueada» (A4): vale mientras la fecha de la cuenta siga siendo la misma; al pagar cambia y se levanta sola. */
  bloqueoDelServidor: { cuentaId: string; planVenceEl: string | null } | null;
  setBloqueoDelServidor: (b: { cuentaId: string; planVenceEl: string | null } | null) => void;
  setSession: (accessToken: string, user: SessionUser) => void;
  setAccessToken: (token: string) => void;
  setActiveAccount: (accountId: string) => void;
  /** La persona ya vio la bienvenida: no vuelve a salir (se anota también en el servidor). */
  marcarBienvenidaVista: () => void;
  /** La persona ya hizo (o saltó) el tour: se anota también en el servidor. */
  marcarTourVisto: () => void;
  /** P4 · El dueño dejó (o cambió) su WhatsApp. */
  setWhatsapp: (whatsapp: string | null) => void;
  setNombre: (name: string) => void;
  setFoto: (avatarUrl: string | null) => void;
  /** P4 · «Ahora no» en el pedido del WhatsApp: no se vuelve a pedir hasta el próximo ingreso. */
  whatsappPospuesto: boolean;
  posponerWhatsapp: () => void;
  clear: () => void;
}

/** J5 · La cuenta que pide la dirección (`?cuenta=`): la trae un aviso al celular de quien tiene varias. */
function cuentaDeLaDireccion() {
  return typeof window !== "undefined" ? new URLSearchParams(window.location?.search).get("cuenta") : null;
}

function readStoredAccount() {
  try {
    return typeof window !== "undefined" ? window.localStorage.getItem(ACCOUNT_KEY) : null;
  } catch {
    return null;
  }
}

/**
 * Sesión en memoria: el access token nunca va a localStorage (solo la cuenta activa,
 * que es una preferencia). El refresh token vive en una cookie httpOnly.
 */
export const useSession = create<SessionState>((set, get) => ({
  accessToken: null,
  user: null,
  activeAccountId: null,
  status: "loading",
  bloqueoDelServidor: null,
  setBloqueoDelServidor: (bloqueoDelServidor) => set({ bloqueoDelServidor }),
  setSession: (accessToken, usuario) => {
    // La bienvenida (C1) solo puede pasar de «sin ver» a «vista», nunca al revés: una renovación de sesión en vuelo trae lo que el
    // servidor sabía antes de anotarla y la volvería a abrir. Cada ingreso es otra persona o el mismo id: se compara por id.
    const previo = get().user;
    // El tour (C4) igual: solo pasa de «sin hacer» a «hecho».
    const mismaPersona = previo && previo.id === usuario.id;
    const user = mismaPersona
      ? { ...usuario, bienvenidaVista: usuario.bienvenidaVista || previo.bienvenidaVista, tourVisto: Boolean(usuario.tourVisto || previo.tourVisto) }
      : usuario;
    // X1 · Por defecto solo cuentan las propias: una ajena (porOperador) solo queda activa si ya lo estaba en esta sesión
    // (la eligió con «Entrar» y motivo), nunca por haberse guardado de otra vez ni por ser la primera de la lista.
    const actual = get().activeAccountId;
    const guardada = readStoredAccount();
    // J5 · Si se llegó desde un aviso, manda la cuenta del aviso: nada se llega a pedir con la anterior.
    const delAviso = cuentaDeLaDireccion();
    const valid =
      user.accounts.find((a) => a.id === delAviso && !a.porOperador) ??
      user.accounts.find((a) => a.id === actual) ?? user.accounts.find((a) => a.id === guardada && !a.porOperador);
    const primeraPropia = user.accounts.find((a) => !a.porOperador);
    set({ accessToken, user, status: "authenticated", activeAccountId: valid?.id ?? primeraPropia?.id ?? null });
  },
  setAccessToken: (accessToken) => set({ accessToken }),
  setActiveAccount: (accountId) => {
    try {
      window.localStorage.setItem(ACCOUNT_KEY, accountId);
    } catch {
      /* almacenamiento no disponible */
    }
    set({ activeAccountId: accountId });
  },
  marcarBienvenidaVista: () => set((s) => (s.user ? { user: { ...s.user, bienvenidaVista: true } } : s)),
  marcarTourVisto: () => set((s) => (s.user ? { user: { ...s.user, tourVisto: true } } : s)),
  setNombre: (name) => set((s) => (s.user ? { user: { ...s.user, name } } : s)),
  setFoto: (avatarUrl) => set((s) => (s.user ? { user: { ...s.user, avatarUrl } } : s)),
  setWhatsapp: (whatsapp) => set((s) => (s.user ? { user: { ...s.user, whatsapp } } : s)),
  whatsappPospuesto: false,
  posponerWhatsapp: () => set({ whatsappPospuesto: true }),
  // X1 · Al cerrar sesión no queda cuenta activa: una ajena abierta con «Entrar» no pasa a la siguiente persona que ingrese en la pestaña.
  clear: () => set({ accessToken: null, user: null, activeAccountId: null, status: "anonymous", whatsappPospuesto: false }),
}));

export function useActiveAccount() {
  return useSession((s) => s.user?.accounts.find((a) => a.id === s.activeAccountId) ?? null);
}
