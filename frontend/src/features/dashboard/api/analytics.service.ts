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

export interface FiltrosDeInforme {
  asesor?: string[];
  canal?: string[];
  etiqueta?: string[];
  pais?: string[];
  origen?: string[];
  cliente?: string[];
  estado?: string[];
}

export interface OpcionesDeInforme {
  asesores: { id: string; nombre: string }[];
  canales: { id: string; nombre: string }[];
  etiquetas: { id: string; nombre: string }[];
  paises: string[];
}

interface Cifra {
  valor: number | null;
  antes: number | null;
  serie: { cubo: string; valor: number | null }[];
}
interface Conteo {
  nombre: string;
  n: number;
}
export interface Quien {
  ia: number;
  paso: number;
  equipo: number;
  sin: number;
}
export interface Embudo {
  recibidos: number;
  enviados: number;
  entregados: number;
  leidos: number;
}
export interface PersonaDelEquipo {
  userId: string;
  nombre: string;
  avatarUrl: string | null;
  contestadas: number;
  parte: number | null;
  mensajes: number;
  minutos: number | null;
  en5: number | null;
  cerradas: number;
  asignadas: number;
  esperando: number;
  reasignadas: number;
  conectadoMinutos: number | null;
  porDia: { cubo: string; valor: number }[];
  horas: number[];
}
export interface Informe {
  periodo: { desde: string; hasta: string; unidad: "day" | "week" };
  general: {
    conversaciones: Cifra;
    nuevos: Cifra;
    minutos: Cifra;
    en5: Cifra;
    sinVentana: number;
    porDia: { cubo: string; nuevos: number; antiguos: number }[];
    quien: Quien;
  };
  respuestas: {
    metas: { minutos: number; cumplidas: number | null }[];
    mediana: number | null;
    medianaAntes: number | null;
    lento: number | null;
    sinRespuesta: number;
    total: number;
    reparto: number[];
    calor: number[][];
    horario: { dentro: boolean; mensajes: number; minutos: number | null; en5: number | null; sinRespuesta: number }[];
    porDia: { cubo: string; valor: number | null }[];
  };
  clientes: { escribieron: number; nuevos: number; volvieron: number; quieren: number; deAnuncios: number; fuentes: Conteo[]; etiquetas: Conteo[]; paises: Conteo[] };
  mensajes: Embudo & {
    antes: Embudo;
    chatsEscritos: number;
    chatsQueContestaron: number;
    fallidos: { motivo: string; n: number }[];
    porDia: ({ cubo: string } & Embudo)[];
    difusiones: { id: string; name: string; startedAt: string | null; sentCount: number; deliveredCount: number; readCount: number; repliedCount: number; failedCount: number }[];
  };
  equipo: { personas: PersonaDelEquipo[]; sinAsignar: { asignadas: number; esperando: number }; conectadoDesde: string | null };
  /** Nulo para el asesor: lo de la IA es de toda la cuenta. */
  ia: { tareasRedzy: number; usoPorcentaje: number | null; quien: Quien; pasadasPorDia: { cubo: string; valor: number }[] } | null;
  seguimiento: {
    analizados: number;
    analizadoAl: string | null;
    porEscribir: number;
    lista: { conversationId: string; nombre: string | null; que: string; sugerencia: string | null; ultimo: string }[];
    problemas: { clave: string; n: number }[];
    animo: { contentos: number; neutros: number; molestos: number };
    promesas: { vencidas: number; pendientes: number; cumplidas: number; lista: { conversationId: string; nombre: string | null; promesa: string; vence: string | null; vencida: boolean }[] };
  };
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
  informe: (fechas: Fechas, filtros: FiltrosDeInforme) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...fechas, ...filtros })) if (v?.length) q.set(k, String(v));
    return api.get<Informe>(`/analytics/informe?${q}`);
  },
  opcionesDeInforme: () => api.get<OpcionesDeInforme>("/analytics/informe/opciones"),
  overview: (period: InformePeriodo) => api.get<Overview>("/analytics/overview", { query: { period } }),
  team: (period: InformePeriodo) => api.get<TeamRow[]>("/analytics/team", { query: { period } }),
  resumen: (fechas: Fechas = {}) => api.get<Resumen>("/analytics/resumen", { query: { ...fechas } }),
  attention: () => api.get<Attention>("/analytics/attention"),
};
