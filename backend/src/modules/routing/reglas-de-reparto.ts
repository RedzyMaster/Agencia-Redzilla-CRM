import { z } from 'zod';

export const MODOS_DE_REPARTO = ['menos', 'turnos', 'primero', 'mano'] as const;
/** Cuánto se espera antes de pasar los chats de quien se desconectó: una recarga o un corte de señal no cuentan. */
export const ESPERA_POR_AUSENCIA_MS = 5 * 60_000;

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'La hora va como 08:00');

export const reglasSchema = z.object({
  modo: z.enum(MODOS_DE_REPARTO),
  soloConectados: z.boolean(),
  /** Máximo de chats sin resolver por persona; `null` = sin tope. */
  tope: z.number().int().min(1).max(500).nullable(),
  /** `null` = siempre. Días 1 (lunes) a 7 (domingo), en la zona horaria de la cuenta. */
  horario: z
    .object({ dias: z.array(z.number().int().min(1).max(7)).min(1).max(7), desde: hora, hasta: hora })
    .refine((h) => h.desde < h.hasta, 'La hora de inicio va antes que la de cierre')
    .nullable(),
  repartirNuevos: z.boolean(),
  alDesconectarse: z.enum(['conserva', 'pasa']),
  alVolver: z.enum(['misma', 'repartir']),
  noReciben: z.array(z.string().min(1).max(60)).max(200),
  /** Sin nadie disponible: a qué equipo pasa el chat; `null` = espera y avisa. */
  siNadie: z.string().min(1).max(60).nullable().default(null),
});

export type ReglasDeReparto = z.infer<typeof reglasSchema>;

/** Lo que hacía el reparto antes de poder elegirlo: así sigue quien no toque nada. */
export const REGLAS_POR_DEFECTO: ReglasDeReparto = {
  modo: 'menos',
  soloConectados: true,
  tope: null,
  horario: null,
  repartirNuevos: false,
  alDesconectarse: 'conserva',
  alVolver: 'misma',
  noReciben: [],
  siNadie: null,
};

/** Lo guardado, completado con los valores de siempre; si no se entiende, los de siempre. */
export function leerReglas(guardado: unknown): ReglasDeReparto {
  const leido = reglasSchema.safeParse({ ...REGLAS_POR_DEFECTO, ...(guardado && typeof guardado === 'object' ? guardado : {}) });
  return leido.success ? leido.data : REGLAS_POR_DEFECTO;
}

const DIA: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function enHorario(horario: ReglasDeReparto['horario'], ahora: Date, zona: string): boolean {
  if (!horario) return true;
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: zona, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(ahora)
      .map((p) => [p.type, p.value]),
  );
  const reloj = `${partes.hour}:${partes.minute}`;
  return horario.dias.includes(DIA[partes.weekday!]!) && reloj >= horario.desde && reloj < horario.hasta;
}
