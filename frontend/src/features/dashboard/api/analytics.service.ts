import { api } from "@/lib/api/client";

export type InformePeriodo = "today" | "7d" | "30d";

export interface Overview {
  /** Clientes marcados con cada etiqueta del sistema en el periodo. */
  signals?: { tagId: string; name: string; color: string; people: number }[];
  period: { key: InformePeriodo; days: number; from: string; to: string };
  currency: string;
  kpis: {
    newContacts: { value: number; change: number };
    conversations: { value: number; change: number };
    firstResponseMinutes: { value: number | null; previous: number | null };
    wonValue: { value: number; count: number; change: number };
    conversionRate: { value: number };
  };
  goal: { target: number | null; achieved: number; expected: number };
  pipeline: { openValue: number; expectedValue: number; openCount: number };
  funnel: { stageId: string; name: string; kind: string; color: string | null; count: number; value: number }[];
  daily: { day: string; inbound: number; outbound: number }[];
  /** Nulo para el asesor: lo de la IA es de toda la cuenta. */
  ai: { resolvedWithoutHuman: number; handedOff: number; usage: { callsUsed: number; callsAllowed: number; percentOfPlan: number | null; ownKeys: boolean } } | null;
  /** Tareas hechas por Redzy en el periodo (registro de D2). Nulo para el asesor. */
  redzy: { tasksDone: number } | null;
  sources: { source: string; conversations: number }[];
}

/** Días «AAAA-MM-DD» del calendario de la cuenta. Sin ellos, el servidor usa los últimos 7. */
export interface Fechas {
  desde?: string;
  hasta?: string;
}

export interface Resumen {
  periodo: { desde: string; hasta: string; unidad: "day" | "week" };
  porResponder: {
    chats: { conversationId: string; name: string | null; preview: string | null; closesAt: string; urgent: boolean }[];
    waiting: number;
    closingSoon: number;
    closed: number;
  };
  compradores: { conversationId: string; name: string | null; tag: string }[];
  cifras: {
    escribieron: { value: number; change: number };
    esperando: number;
    respuesta: { minutes: number | null; previous: number | null; pronto: number | null; prontoAntes: number | null };
    contactosNuevos: { value: number; change: number };
    quieren: { value: number; previous: number };
  };
  /** Clientes a los que hoy se les puede escribir sin plantilla. */
  enVentana: number;
  /** 7 días (lunes primero) × mañana, mediodía, tarde y noche. */
  horas: number[][];
  /** Nulo para el asesor. */
  equipo: { personas: { userId: string; name: string; waiting: number; chats: number; minutos: number | null }[]; sinAsignar: number } | null;
  /** Lo de las pestañas Clientes, Atención y Mensajes. Nulo para el asesor. */
  detalle: {
    porDia: { dia: string; nuevos: number; recurrentes: number; recibidos: number; enviados: number; minutos: number | null; pronto: number | null; quieren: number; creados: number }[];
    /** Mensajes del periodo anterior. */
    antes: { recibidos: number; enviados: number };
    contactos: number;
    volvieron: number;
    interes: { escribieron: number; duda: number; precio: number; comprar: number; reclamo: number };
    origen: { fuente: string; chats: number }[];
    rapidez: { menos15: number; hasta60: number; mas60: number; sin: number };
    quien: { equipo: number; ia: number; automatico: number; sin: number };
    aPersona: number;
  } | null;
}

export interface TeamRow {
  userId: string;
  name: string;
  avatarUrl: string | null;
  presence: "ONLINE" | "BUSY" | "OFFLINE";
  attentionScore: number;
  conversations: number;
  firstResponseMinutes: number | null;
  wonCount: number;
  wonValue: number;
  slaBreaches: number;
}

export interface Attention {
  overdueConversations: { id: string; slaDueAt: string; person: { name: string | null }; assigneeId: string | null }[];
  unassigned: { id: string; lastMessageAt: string; person: { name: string | null } }[];
  overdueTasks: { id: string; title: string; dueAt: string; conversationId: string | null; personId: string | null; person: { name: string | null } | null }[];
  todayTasks: { id: string; title: string; dueAt: string; conversationId: string | null; personId: string | null; person: { name: string | null } | null }[];
  staleOpportunities: { id: string; title: string; days: number; stage: string }[];
  unansweredCount: number;
}

export const analyticsService = {
  overview: (period: InformePeriodo) => api.get<Overview>("/analytics/overview", { query: { period } }),
  team: (period: InformePeriodo) => api.get<TeamRow[]>("/analytics/team", { query: { period } }),
  resumen: (fechas: Fechas = {}) => api.get<Resumen>("/analytics/resumen", { query: { ...fechas } }),
  attention: () => api.get<Attention>("/analytics/attention"),
};
