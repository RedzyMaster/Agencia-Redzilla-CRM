import { formatDistanceToNowStrict, isToday, isYesterday, format } from "date-fns";
import { es } from "date-fns/locale";

/** 573001234567 → «+57 300 123 4567» (chunking). */
export function formatPhone(value?: string | null) {
  if (!value) return "";
  const d = value.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("57")) return `+57 ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}`;
  return `+${d}`;
}

/** Montos con puntos de miles y la moneda de la cuenta. */
export function formatMoney(value: number | null | undefined, currency = "COP", compact = false) {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "COP" ? 0 : 2,
    notation: compact && Math.abs(n) >= 1_000_000 ? "compact" : "standard",
  }).format(n);
}

export function formatUsd(value: number | null | undefined, digits = 4) {
  return new Intl.NumberFormat("es-CO", { style: "currency", currency: "USD", maximumFractionDigits: digits, minimumFractionDigits: Math.min(2, digits) }).format(Number(value ?? 0));
}

export function formatNumber(value: number | null | undefined) {
  return new Intl.NumberFormat("es-CO").format(Number(value ?? 0));
}

/** Hora corta para la lista de chats: 10:42 · Ayer · 12 nov. */
export function chatTime(date?: string | Date | null) {
  if (!date) return "";
  const d = new Date(date);
  if (isToday(d)) return format(d, "HH:mm");
  if (isYesterday(d)) return "Ayer";
  return format(d, "d MMM", { locale: es });
}

/**
 * La hora de la fila de la lista: «ahora» y «hace 5 min» para lo reciente (menos de una hora) y la hora exacta, «Ayer» o la
 * fecha para lo demás. `ahora` es el reloj de la pantalla, para que se actualice solo.
 */
export function horaDeLista(date?: string | Date | null, ahora: number = Date.now()) {
  if (!date) return "";
  const minutos = Math.floor((ahora - new Date(date).getTime()) / 60_000);
  if (minutos < 1) return "ahora";
  if (minutos < 60) return `hace ${minutos} min`;
  return chatTime(date);
}

export function timeAgo(date?: string | Date | null) {
  if (!date) return "";
  return formatDistanceToNowStrict(new Date(date), { locale: es, addSuffix: true });
}

export function fullDate(date?: string | Date | null) {
  if (!date) return "";
  return format(new Date(date), "d 'de' MMM yyyy, HH:mm", { locale: es });
}

export function dayLabel(date: string | Date) {
  const d = new Date(date);
  if (isToday(d)) return "Hoy";
  if (isYesterday(d)) return "Ayer";
  return format(d, "EEEE d 'de' MMMM", { locale: es });
}
