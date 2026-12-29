import { BarChart3, CalendarCheck, MessageCircle, Sun, Users, type LucideIcon } from "lucide-react";
import type { AccountRole } from "@/features/auth/types";
import type { ConsultaResuelta } from "../api/redzy.service";

export interface Sugerida {
  titulo: string;
  detalle: string;
  icono: LucideIcon;
  query: ConsultaResuelta;
}

const SEMANA = { kind: "THIS_WEEK" } as const;
const SIN_RESPONDER: ConsultaResuelta = { type: "CONVERSATIONS", state: "UNANSWERED" };

const DIA: Sugerida = { titulo: "Cómo va el día", detalle: "Resumen de hoy", icono: Sun, query: { type: "DAY_SUMMARY" } };
const CHATS: Sugerida = { titulo: "Sin responder", detalle: "Chats que esperan", icono: MessageCircle, query: SIN_RESPONDER };
const INFORME: Sugerida = { titulo: "Esta semana", detalle: "De lunes a hoy", icono: BarChart3, query: { type: "REPORT", period: SEMANA } };
const EQUIPO_HOY: Sugerida = { titulo: "El equipo hoy", detalle: "Qué hizo y quién", icono: Users, query: { type: "TEAM_ACTIVITY", period: { kind: "TODAY" } } };
const EQUIPO_SEMANA: Sugerida = { titulo: "El equipo esta semana", detalle: "Cómo va cada uno", icono: Users, query: { type: "TEAM", period: SEMANA } };

const DE_ASESOR: Sugerida[] = [
  { ...DIA, titulo: "Cómo va mi día" },
  { ...CHATS, titulo: "Mis sin responder" },
  { ...INFORME, titulo: "Mi semana" },
  { titulo: "Mis seguimientos", detalle: "Vencidos y próximos", icono: CalendarCheck, query: { type: "FOLLOWUPS" } },
];

const DE_DUENO = [DIA, CHATS, INFORME, EQUIPO_HOY];

/** Lo que se ofrece preguntar al abrir, según el rol (plan §3). El observador no usa Redzy. */
export const SUGERIDAS: Record<AccountRole, Sugerida[]> = {
  OWNER: DE_DUENO,
  ADMIN: DE_DUENO,
  MANAGER: [DIA, CHATS, INFORME, EQUIPO_SEMANA],
  ADVISOR: DE_ASESOR,
  VIEWER: [],
};

/** R1 · En el Básico no hay seguimientos: en su lugar se ofrece ver quién escribió hoy. */
const QUIEN_ESCRIBIO: Sugerida = { titulo: "Quién me escribió", detalle: "Mis chats de hoy", icono: Users, query: { type: "CONVERSATIONS", period: { kind: "TODAY" } } };

export function sugeridasDe(rol: AccountRole, basico?: boolean): Sugerida[] {
  return basico ? SUGERIDAS[rol].map((s) => (s.query.type === "FOLLOWUPS" ? QUIEN_ESCRIBIO : s)) : SUGERIDAS[rol];
}

/** La tarea de ejemplo: al tocarla llena la caja, no se envía. */
export const EJEMPLO_DE_TAREA: Record<AccountRole, string> = {
  OWNER: "Etiqueta como interesados a los que preguntaron por precio esta semana",
  ADMIN: "Etiqueta como interesados a los que preguntaron por precio esta semana",
  MANAGER: "Etiqueta como interesados a los que preguntaron por precio esta semana",
  ADVISOR: "Programa un mensaje para Ana en una hora",
  VIEWER: "",
};
