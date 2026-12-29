import { api } from "@/lib/api/client";

export type TipoDeAccion = "TAG_CONTACTS" | "MOVE_STAGE" | "CREATE_FOLLOWUP" | "DAY_SUMMARY" | "OPEN_BROADCAST" | "OPEN_FLOW" | "SCHEDULE_MESSAGE" | "SUGGEST_TEMPLATE";

/** Lo que el servidor ya resolvió y la persona aprueba con «Sí, hazlo». Se devuelve tal cual: el servidor lo vuelve a validar. */
export type AccionAprobada = { type: "TAG_CONTACTS" | "MOVE_STAGE" | "CREATE_FOLLOWUP" | "SCHEDULE_MESSAGE"; [campo: string]: unknown };

export interface VistaPreviaItem {
  type: TipoDeAccion;
  title: string;
  /** A cuántos afecta; `null` si solo informa o abre una pantalla. */
  count: number | null;
  examples: string[];
  warnings: string[];
  approved: AccionAprobada | null;
  /** Pantalla que se abre ya llenada (difusión, flujo). */
  href: string | null;
  /** Por qué no se puede, en palabras de la persona. */
  blocked: string | null;
  /** La negativa es definitiva (rol o plan): no queda esperando respuesta. */
  final?: boolean;
}

/** El periodo dicho con palabras; las fechas las calcula el servidor. */
export type PeriodoRedzy =
  | { kind: "TODAY" | "YESTERDAY" | "THIS_WEEK" | "LAST_WEEK" | "THIS_MONTH" | "LAST_MONTH" }
  | { kind: "LAST_N_DAYS"; days: number }
  | { kind: "RANGE"; from: string; to: string };

/** Una pregunta ya resuelta, con ids de la cuenta. La arma el servidor; vuelve tal cual como `context` o `query`. */
export interface ConsultaResuelta {
  type: "CONVERSATIONS" | "REPORT" | "TEAM" | "CONTACTS" | "FOLLOWUPS" | "AI_ACTIVITY" | "TEAM_ACTIVITY" | "DAY_SUMMARY";
  period?: PeriodoRedzy;
  state?: "UNANSWERED" | "UNREAD" | "OVERDUE" | "UNASSIGNED" | "HANDOFF";
  assigneeId?: string;
  tagId?: string;
  channelIds?: string[];
  status?: "NEW" | "INTERESTED" | "CUSTOMER" | "LOST";
  search?: string;
  bucket?: "OVERDUE" | "TODAY" | "UPCOMING";
}

/** Un atajo o una opción de aclaración: su texto y la consulta lista. */
export interface AtajoRedzy {
  label: string;
  query: ConsultaResuelta;
}

export interface FilaRedzy {
  key: string;
  kind: "chat" | "contact" | "followup" | "member" | "change" | "stage";
  title: string;
  detail?: string;
  href?: string;
}

export interface RespuestaRedzy {
  query: ConsultaResuelta;
  sentence: string;
  note?: string;
  periodLabel?: string;
  /** De 0 a 6. */
  figures: { label: string; value: number | string; tone?: "alert" }[];
  list?: {
    title: string;
    items: FilaRedzy[];
    total: number | null;
    /** `link`: la pantalla que muestra la misma lista. `page`: «Ver más» dentro del chat. */
    more?: { kind: "link"; label: string; href: string } | { kind: "page"; cursor: string };
  };
  link?: { label: string; href: string };
  /** De 0 a 3. */
  chips: AtajoRedzy[];
}

export interface PlanRedzy {
  kind: "plan" | "answer" | "clarify" | "unsupported" | "denied";
  message: string;
  needsClarification: boolean;
  items: VistaPreviaItem[];
  answer?: RespuestaRedzy;
  options?: AtajoRedzy[];
  examples?: string[];
  notice?: string;
}

export interface ResultadoRedzy {
  ok: true;
  changed: number;
  message: string;
  /** Lo que hizo, en pasado (para el aviso de «Deshacer»). */
  title: string;
  /** La acción quedó anotada (D2): con este id se deshace. */
  actionId: string;
  /** Si tiene vuelta atrás. */
  reversible: boolean;
  undoUntil: string;
}

/** Una fila de «Lo que hizo Redzy» (D2). */
export interface AccionDeRedzy {
  id: string;
  type: "TAG_CONTACTS" | "MOVE_STAGE" | "CREATE_FOLLOWUP" | "SCHEDULE_MESSAGE";
  /** Lo que hizo, en pasado («Etiquetó con «Interesados»»). */
  title: string;
  affected: number;
  approvedById: string;
  approvedByName: string;
  createdAt: string;
  status: "DONE" | "UNDONE";
  reversible: boolean;
  undoneAt: string | null;
  undoneByName: string | null;
  undoneCount: number | null;
  undoUntil: string;
  canUndo: boolean;
  /** Por qué no hay botón (si ya se hizo y no se puede). */
  cannotUndoReason: string | null;
}

export interface ResultadoDeshacer {
  ok: true;
  undone: number;
  message: string;
}

export const redzyService = {
  // Lo que va `undefined` no viaja: sin contexto el cuerpo es exactamente `{ text }`.
  pedir: (text: string, context?: ConsultaResuelta) => api.post<PlanRedzy>("/redzy/pedir", { text, context }),
  /** Atajos, opciones de una aclaración y «Ver más»: sin IA. */
  consultar: (query: ConsultaResuelta, cursor?: string) => api.post<{ answer: RespuestaRedzy }>("/redzy/consultar", { query, cursor }),
  ejecutar: (action: AccionAprobada) => api.post<ResultadoRedzy>("/redzy/ejecutar", { action }),
  acciones: () => api.get<{ items: AccionDeRedzy[] }>("/redzy/acciones"),
  deshacer: (id: string) => api.post<ResultadoDeshacer>(`/redzy/acciones/${id}/deshacer`),
};
