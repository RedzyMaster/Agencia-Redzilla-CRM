import { puede, type PermisosPropios } from '../../common/context/permisos.js';
import { z } from 'zod';
import { ChannelType, type AccountRole } from '../../generated/prisma/client.js';
import type { Periodo } from '../analytics/period.js';

const ESTADOS = ['NEW', 'INTERESTED', 'CUSTOMER', 'LOST'] as const;

const TIPOS_DE_CONSULTA = ['CONVERSATIONS', 'REPORT', 'TEAM', 'CONTACTS', 'FOLLOWUPS', 'AI_ACTIVITY', 'TEAM_ACTIVITY', 'DAY_SUMMARY'] as const;
const PERIODOS_SIN_DATOS = ['TODAY', 'YESTERDAY', 'THIS_WEEK', 'LAST_WEEK', 'THIS_MONTH', 'LAST_MONTH'] as const;
const ESTADOS_DE_CHAT = ['UNANSWERED', 'UNREAD', 'OVERDUE', 'UNASSIGNED', 'HANDOFF'] as const;
const TRAMOS_DE_SEGUIMIENTO = ['OVERDUE', 'TODAY', 'UPCOMING'] as const;
/** Lo único que la IA dice cuando no le alcanza: qué falta. La pregunta la escribe la plataforma. */
const FALTAS = ['TOPIC', 'CONTACT', 'DATE_TIME', 'TAG', 'STAGE', 'TEMPLATE', 'MESSAGE_TEXT'] as const;

/** Los días que caben en `LAST_N_DAYS`: muy por encima del tope de 12 meses, que avisa quien resuelve. */
const MAX_DIAS = 3660;

/**
 * El periodo dicho con palabras (el tipo es de `analytics`). Acepta periodos largos a propósito: quien decide que son
 * demasiados es quien resuelve la consulta, para poder avisar el máximo.
 */
export const periodoSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.enum(PERIODOS_SIN_DATOS) }),
  z.strictObject({ kind: z.literal('LAST_N_DAYS'), days: z.number().int().min(1).max(MAX_DIAS) }),
  z.strictObject({ kind: z.literal('RANGE'), from: z.iso.date(), to: z.iso.date() }),
]) satisfies z.ZodType<Periodo>;

const nombre = z.string().trim().min(1).max(60);
const periodo = periodoSchema.optional();
/** Una búsqueda vacía, o de solo «@», no es un filtro (Contactos la ignora y saldrían todos): aquí no vale. */
const busqueda = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .refine((texto) => !/^[@\s]+$/.test(texto))
  .optional();

/**
 * La consulta que la IA PROPONE, en nombres (nunca ids): lista cerrada y cada tipo admite solo sus campos, para no
 * responder a medias.
 */
export const consultaPropuestaSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('CONVERSATIONS'), period: periodo, state: z.enum(ESTADOS_DE_CHAT).optional(), advisorName: nombre.optional(), tagName: nombre.optional(), channel: z.enum(ChannelType).optional() }),
  z.strictObject({ type: z.literal('REPORT'), period: periodo }),
  z.strictObject({ type: z.literal('TEAM'), period: periodo, advisorName: nombre.optional() }),
  z.strictObject({ type: z.literal('CONTACTS'), tagName: nombre.optional(), status: z.enum(ESTADOS).optional(), search: busqueda }),
  z.strictObject({ type: z.literal('FOLLOWUPS'), bucket: z.enum(TRAMOS_DE_SEGUIMIENTO).optional() }),
  z.strictObject({ type: z.literal('AI_ACTIVITY'), period: periodo }),
  z.strictObject({ type: z.literal('TEAM_ACTIVITY'), period: periodo, advisorName: nombre.optional() }),
  z.strictObject({ type: z.literal('DAY_SUMMARY') }),
]);
export type ConsultaPropuesta = z.infer<typeof consultaPropuestaSchema>;
export type TipoConsulta = ConsultaPropuesta['type'];

const id = z.string().min(1).max(64);

/** La consulta ya resuelta con ids de la cuenta: viaja al navegador y vuelve. Sin nombres para mostrar. */
export const consultaResueltaSchema = z.strictObject({
  type: z.enum(TIPOS_DE_CONSULTA),
  period: periodo,
  state: z.enum(ESTADOS_DE_CHAT).optional(),
  assigneeId: id.optional(),
  tagId: id.optional(),
  channelIds: z.array(id).max(20).optional(),
  status: z.enum(ESTADOS).optional(),
  search: busqueda,
  bucket: z.enum(TRAMOS_DE_SEGUIMIENTO).optional(),
});
export type ConsultaResuelta = z.infer<typeof consultaResueltaSchema>;

/** Lo que pide la persona, en una frase, con la consulta anterior si la hay. */
export const pedirSchema = z.object({ text: z.string().trim().min(2).max(600), context: consultaResueltaSchema.optional() });
export type PedirInput = z.infer<typeof pedirSchema>;

/** Atajos, opciones de una aclaración y «Ver más»: una consulta ya resuelta, sin IA. */
export const consultarSchema = z.object({ query: consultaResueltaSchema, cursor: z.string().max(200).optional() });
export type ConsultarInput = z.infer<typeof consultarSchema>;

/**
 * Lo que la IA PROPONE, en nombres (no en ids): una lista cerrada. Nada de aquí se ejecuta; el servidor lo resuelve,
 * lo muestra en la vista previa y solo tras el «sí» de la persona lo ejecuta con sus permisos.
 */
export const propuestaAccionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('TAG_CONTACTS'), tagName: z.string().trim().min(1).max(60), fromTagName: z.string().trim().max(60).optional(), search: z.string().trim().max(80).optional(), statuses: z.array(z.enum(ESTADOS)).max(4).optional(), withinDays: z.number().int().min(1).max(365).optional() }),
  z.object({ type: z.literal('MOVE_STAGE'), fromStage: z.string().trim().min(1).max(60), toStage: z.string().trim().min(1).max(60) }),
  z.object({ type: z.literal('CREATE_FOLLOWUP'), title: z.string().trim().min(1).max(200), dueAt: z.string().datetime({ offset: true }), contactSearch: z.string().trim().max(80).optional() }),
  z.object({ type: z.literal('DAY_SUMMARY') }),
  z.object({ type: z.literal('OPEN_BROADCAST'), name: z.string().trim().max(80).optional(), tagName: z.string().trim().max(60).optional() }),
  z.object({ type: z.literal('OPEN_FLOW'), name: z.string().trim().max(80).optional() }),
  z.object({ type: z.literal('SCHEDULE_MESSAGE'), contactSearch: z.string().trim().min(1).max(80), body: z.string().trim().min(1).max(1000), sendAt: z.string().datetime({ offset: true }) }),
  z.object({ type: z.literal('SUGGEST_TEMPLATE'), templateName: z.string().trim().min(1).max(120), contactSearch: z.string().trim().max(80).optional() }),
]);
export type PropuestaAccion = z.infer<typeof propuestaAccionSchema>;

export const propuestaSchema = z.object({
  /** Nota de la IA sobre lo que entendió. No se le muestra nunca a la persona: por eso su largo no tumba una respuesta buena. */
  message: z.string().trim(),
  /** `true` si no entendió: Redzy pregunta, no adivina. */
  needsClarification: z.boolean(),
  actions: z.array(propuestaAccionSchema).max(3),
  /** Una pregunta sobre la cuenta. Si viene junto con acciones, manda la consulta. */
  query: consultaPropuestaSchema.nullable().optional(),
  /** La frase pide algo fuera de las dos listas. */
  unsupported: z.boolean().optional(),
  /** La frase traía una segunda pregunta que se dejó por fuera. */
  extra: z.boolean().optional(),
});
export type Propuesta = z.infer<typeof propuestaSchema>;

/*
 * Lo que se le pide a la IA. `propuestaSchema` no se envía: pasa del máximo de campos opcionales que admite Anthropic en
 * una salida estructurada. Aquí lo que no aplica va en `null`, sin uniones anidadas. Los topes de largo y de fechas no
 * van aquí: los pone la forma estricta al convertir. `query`, `unsupported` y `extra` se completan si faltan, porque hay
 * proveedores que no obligan el esquema. Por lo mismo `query` y `period` dejan pasar un campo desconocido, sin borrarlo:
 * lo rechaza la forma estricta, y así no se pierde una pregunta de vuelta que venga en la misma respuesta.
 */
/**
 * Para la IA el objeto va «cerrado» (se dice a todos los proveedores), pero al leer se conserva el campo de más: lo rechaza
 * la forma estricta, sin tumbar al proveedor. Se registra sin `.meta()`, que clona y rompe el formato de Anthropic.
 */
function cerradoParaLaIA<T extends z.ZodType>(objeto: T): T {
  z.globalRegistry.add(objeto, { additionalProperties: false });
  return objeto;
}

const periodoParaIA = cerradoParaLaIA(
  z.looseObject({
    kind: z.enum([...PERIODOS_SIN_DATOS, 'LAST_N_DAYS', 'RANGE']),
    days: z.number().nullable(),
    from: z.string().nullable(),
    to: z.string().nullable(),
  }),
);

export const propuestaParaIASchema = z.object({
  message: propuestaSchema.shape.message,
  needsClarification: z.boolean(),
  // `catch`: sin valor, en `null` o fuera de la lista es `TOPIC`, sin añadir una unión ni tumbar al proveedor.
  missing: z.enum(FALTAS).catch('TOPIC'),
  actions: propuestaSchema.shape.actions,
  unsupported: z.boolean().default(false),
  extra: z.boolean().default(false),
  query: cerradoParaLaIA(
    z.looseObject({
      type: z.enum(TIPOS_DE_CONSULTA),
      period: periodoParaIA.nullable(),
      state: z.enum(ESTADOS_DE_CHAT).nullable(),
      advisorName: z.string().nullable(),
      tagName: z.string().nullable(),
      channel: z.enum(ChannelType).nullable(),
      status: z.enum(ESTADOS).nullable(),
      search: z.string().nullable(),
      bucket: z.enum(TRAMOS_DE_SEGUIMIENTO).nullable(),
    }),
  )
    .nullable()
    .default(null),
});
export type PropuestaParaIA = z.infer<typeof propuestaParaIASchema>;

/** Quita los `null` de los campos del plano. Uno desconocido se queda, aunque venga en `null`, para que se rechace. */
const sinNulos = (o: Record<string, unknown>, conocidos: object) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== null || !Object.hasOwn(conocidos, k)));

/**
 * Pasa la respuesta plana de la IA a la forma estricta y la valida. `null` si no vale (quien llama la trata como algo
 * fuera de la lista). Si vienen consulta y acciones, manda la consulta. Si la IA pregunta o dice que no sabe, consulta y
 * acciones se descartan antes de validar: una consulta mal formada no puede tapar esa señal.
 */
export function aPropuestaEstricta(plana: PropuestaParaIA): Propuesta | null {
  const { query, actions, ...resto } = plana;
  const validar = (propuesta: unknown) => propuestaSchema.safeParse(propuesta).data ?? null;
  if (resto.needsClarification || resto.unsupported) return validar({ ...resto, actions: [] });
  const consulta = query && consultaDicha(query);
  // Otra semana o ayer en un tema que no los tiene no es una respuesta mala: es algo que todavía no se hace.
  if (consulta && SIN_PERIODO.includes(consulta.type as TipoConsulta) && periodoSchema.safeParse(consulta.period).success) return validar({ ...resto, actions: [], unsupported: true });
  return validar(consulta ? { ...resto, actions: [], query: consulta } : { ...resto, actions });
}

/** Temas sin periodo. El «hoy» del resumen y de los seguimientos ya lo quitó `consultaDicha`; en contactos ni «hoy» se admite. */
const SIN_PERIODO: TipoConsulta[] = ['CONTACTS', 'DAY_SUMMARY', 'FOLLOWUPS'];

/**
 * La consulta plana sin sus `null`, con dos arreglos a respuestas naturales que la forma estricta rechazaría: los días de
 * más se recortan (así se llega a avisar el tope), y el «hoy» del resumen y de los seguimientos, que no tienen periodo,
 * sobra; en seguimientos es su grupo de hoy, salvo que ya se dijera un grupo.
 */
function consultaDicha(query: NonNullable<PropuestaParaIA['query']>) {
  const period = query.period && sinNulos(query.period, periodoParaIA.shape);
  if (typeof period?.days === 'number') period.days = Math.min(period.days, MAX_DIAS);
  const dicha = sinNulos({ ...query, search: query.search?.trim() ? query.search : null, period }, propuestaParaIASchema.shape.query.unwrap().unwrap().shape);
  if ((dicha.type === 'DAY_SUMMARY' || dicha.type === 'FOLLOWUPS') && periodoSchema.safeParse(dicha.period).data?.kind === 'TODAY') {
    delete dicha.period;
    if (dicha.type === 'FOLLOWUPS') dicha.bucket ??= 'TODAY';
  }
  return dicha;
}

/** Lo que el servidor ya resolvió (con ids de la cuenta) y que la persona aprobó con «Sí, hazlo». Lista cerrada. */
export const ejecutarSchema = z.object({
  action: z.discriminatedUnion('type', [
    z.object({ type: z.literal('TAG_CONTACTS'), tagId: z.string().min(1).max(64), filter: z.object({ tagIds: z.array(z.string().min(1).max(64)).max(5).optional(), search: z.string().max(80).optional(), statuses: z.array(z.enum(ESTADOS)).max(4).optional(), from: z.string().datetime({ offset: true }).optional() }) }),
    z.object({ type: z.literal('MOVE_STAGE'), fromStageId: z.string().min(1).max(64), toStageId: z.string().min(1).max(64) }),
    z.object({ type: z.literal('CREATE_FOLLOWUP'), title: z.string().trim().min(1).max(200), dueAt: z.string().datetime({ offset: true }), personId: z.string().min(1).max(64).optional() }),
    z.object({ type: z.literal('SCHEDULE_MESSAGE'), conversationId: z.string().min(1).max(64), body: z.string().trim().min(1).max(1000), runAt: z.string().datetime({ offset: true }) }),
  ]),
});
export type EjecutarInput = z.infer<typeof ejecutarSchema>;
export type AccionAprobada = EjecutarInput['action'];

/** Quién puede hacer cada cosa a mano (mismos roles que las rutas de la plataforma): Redzy no da más permisos. */
export const ROLES_POR_ACCION: Record<string, readonly AccountRole[]> = {
  TAG_CONTACTS: ['OWNER', 'ADMIN', 'MANAGER'],
  MOVE_STAGE: ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'],
  CREATE_FOLLOWUP: ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'],
  DAY_SUMMARY: ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'],
  OPEN_BROADCAST: ['OWNER', 'ADMIN', 'MANAGER'],
  OPEN_FLOW: ['OWNER', 'ADMIN', 'MANAGER'],
  SCHEDULE_MESSAGE: ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'],
  SUGGEST_TEMPLATE: ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'],
};

/** El rol, y además el interruptor de «Personalizado» para lo que sale hacia el cliente. */
export function puedeAccion(quien: { role: AccountRole; permisos?: PermisosPropios }, tipo: string): boolean {
  if (!(ROLES_POR_ACCION[tipo] ?? []).includes(quien.role)) return false;
  return tipo !== 'SCHEDULE_MESSAGE' || puede(quien, 'responder', true);
}

/** Quién puede hacer cada consulta. Lo que depende del filtro lo decide `rolPermiteConsulta`. */
export const ROLES_POR_CONSULTA: Record<TipoConsulta, readonly AccountRole[]> = {
  CONVERSATIONS: ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'],
  REPORT: ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'],
  TEAM: ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'],
  CONTACTS: ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'],
  FOLLOWUPS: ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'],
  DAY_SUMMARY: ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR'],
  AI_ACTIVITY: ['OWNER', 'ADMIN', 'MANAGER'],
  TEAM_ACTIVITY: ['OWNER', 'ADMIN'],
};

/**
 * La tabla de roles completa. `filtraPorOtroAsesor` es `true` solo si la consulta mira a una persona distinta de quien
 * pregunta. Que el asesor vea «solo lo suyo» lo aplican además los servicios que traen los datos.
 */
export function rolPermiteConsulta(role: AccountRole, consulta: { type: TipoConsulta; state?: ConsultaResuelta['state'] }, opciones: { filtraPorOtroAsesor: boolean }): boolean {
  if (!ROLES_POR_CONSULTA[consulta.type].includes(role)) return false;
  if (role !== 'ADVISOR') return true;
  return !opciones.filtraPorOtroAsesor && !(consulta.type === 'CONVERSATIONS' && consulta.state === 'UNASSIGNED');
}

/** R1 · Lo que el plan Básico no incluye tampoco se alcanza pidiéndoselo a Redzy. Quien llama mira primero si la cuenta está en él. */
export const NO_EN_TU_PLAN = {
  seguimientos: 'Los seguimientos no están incluidos en tu plan.',
  embudo: 'El embudo no está incluido en tu plan.',
  flujos: 'Los flujos no están incluidos en tu plan.',
} as const;

/** El estado de un contacto es su etapa de venta: la pantalla también lo esconde con el Embudo. */
export function consultaFueraDelPlan(q: { type: string; status?: unknown }): string | null {
  if (q.type === 'FOLLOWUPS') return NO_EN_TU_PLAN.seguimientos;
  return q.status ? NO_EN_TU_PLAN.embudo : null;
}

export function accionFueraDelPlan(a: { type: string; statuses?: readonly unknown[]; filter?: { statuses?: readonly unknown[] } }): string | null {
  if (a.type === 'MOVE_STAGE' || a.statuses?.length || a.filter?.statuses?.length) return NO_EN_TU_PLAN.embudo;
  if (a.type === 'CREATE_FOLLOWUP') return NO_EN_TU_PLAN.seguimientos;
  return a.type === 'OPEN_FLOW' ? NO_EN_TU_PLAN.flujos : null;
}

export interface VistaPreviaItem {
  type: PropuestaAccion['type'];
  title: string;
  /** A cuántos afecta (solo las acciones que cambian algo). */
  count: number | null;
  examples: string[];
  /** Avisos que la persona debe leer antes del «sí». */
  warnings: string[];
  /** Lo que se ejecuta tras el «sí»; `null` si no se puede (falta algo o no tiene permiso). */
  approved: AccionAprobada | null;
  /** Para las que solo abren una pantalla ya llenada. */
  href: string | null;
  /** Por qué no se puede, en palabras de la persona. */
  blocked: string | null;
  /** La negativa es definitiva (rol o plan): no hay dato que la destrabe, así que no queda esperando respuesta. */
  final?: boolean;
}

/** La respuesta a una consulta. Las cifras y la frase las arma el servidor, nunca la IA. */
export interface RespuestaRedzy {
  query: ConsultaResuelta;
  sentence: string;
  note?: string;
  periodLabel?: string;
  /** De 0 a 6. */
  figures: { label: string; value: number | string; tone?: 'alert' }[];
  list?: {
    title: string;
    items: { key: string; kind: 'chat' | 'contact' | 'followup' | 'member' | 'change' | 'stage'; title: string; detail?: string; href?: string }[];
    total: number | null;
    more?: { kind: 'link'; label: string; href: string } | { kind: 'page'; cursor: string };
  };
  link?: { label: string; href: string };
  /** De 0 a 3, ya resueltos. */
  chips: { label: string; query: ConsultaResuelta }[];
}

export interface PlanRedzy {
  /** Opcional mientras el servicio no lo ponga. */
  kind?: 'plan' | 'answer' | 'clarify' | 'unsupported' | 'denied';
  message: string;
  needsClarification: boolean;
  items: VistaPreviaItem[];
  answer?: RespuestaRedzy;
  options?: { label: string; query: ConsultaResuelta }[];
  examples?: string[];
  notice?: string;
}
