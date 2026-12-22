/**
 * P2 · Pasar las cuentas que ya existen al cobro por calendario. Las fechas de corte del sistema anterior (30 días desde el pago)
 * se cambian por la del calendario (día 6 a las 00:00 de Colombia) sin acortarle el plazo a nadie.
 *
 * Son tres pasos y los corre una persona con `pnpm cobro:calendario` (ver `deploy/README.md`):
 *   1. mostrar  — arma la tabla y un código de aprobación; no escribe nada.
 *   2. aplicar  — solo con ese código: si alguna cuenta cambió desde que se miró la tabla, se niega. Anota cada cambio en la auditoría.
 *   3. revertir — devuelve las fechas anteriores leyéndolas de la auditoría.
 *
 * La regla de bloqueo (`planVencido`) no cambia; aquí solo se decide qué fecha se escribe, con la misma lectura que usa el cobro (P1).
 */
import { createHash, randomBytes } from 'node:crypto';
import { fechaPorCalendario } from './cobro-calendario.js';
import { planVencido } from './cuenta-bloqueada.js';
import { esPlanDemo } from './suscripcion.js';

export const ACCION_PASO_AL_CALENDARIO = 'account.plan_due_calendar';
export const ACCION_PASO_REVERTIDO = 'account.plan_due_calendar_reverted';

export interface CuentaDelPaso {
  id: string;
  name: string;
  plan: string;
  planVenceEl: Date | null;
  internalTeam: boolean;
  status: string;
}

export type MotivoDelPaso = 'SE_ALARGA' | 'YA_EN_CALENDARIO' | 'EN_PRUEBA' | 'PRUEBA_VENCIDA' | 'YA_BLOQUEADA' | 'SIN_FECHA' | 'INTERNA';

export interface FilaDelPaso {
  id: string;
  nombre: string;
  plan: string;
  interna: boolean;
  estado: string;
  /** La fecha de corte que tiene hoy. */
  actual: Date | null;
  /** La que le queda: la mayor entre la actual y la del calendario. */
  nueva: Date | null;
  cambia: boolean;
  motivo: MotivoDelPaso;
}

const EN_PALABRAS: Record<MotivoDelPaso, string> = {
  SE_ALARGA: 'Se alarga hasta el corte del calendario',
  YA_EN_CALENDARIO: 'Ya está en fecha de calendario: no cambia',
  EN_PRUEBA: 'En prueba: conserva sus días',
  PRUEBA_VENCIDA: 'Prueba terminada, ya estaba bloqueada: no cambia',
  YA_BLOQUEADA: 'Ya estaba bloqueada por falta de pago: no cambia',
  SIN_FECHA: 'Sin fecha, nunca se bloquea: no cambia (revisar si debería pagar)',
  INTERNA: 'Interna del equipo: no se toca',
};

function filaDe(c: CuentaDelPaso, ahora: Date): FilaDelPaso {
  const actual = c.planVenceEl;
  const quieta = (motivo: MotivoDelPaso): FilaDelPaso => ({ id: c.id, nombre: c.name, plan: c.plan, interna: c.internalTeam, estado: c.status, actual, nueva: actual, cambia: false, motivo });
  if (c.internalTeam) return quieta('INTERNA');
  if (!actual) return quieta('SIN_FECHA');
  const vencida = actual.getTime() <= ahora.getTime();
  if (esPlanDemo(c.plan)) return quieta(vencida ? 'PRUEBA_VENCIDA' : 'EN_PRUEBA');
  if (vencida) return quieta('YA_BLOQUEADA');
  // Regla de seguridad: a nadie se le acorta el plazo. La fecha nueva es la mayor entre la actual y la del calendario.
  const calendario = fechaPorCalendario(actual, ahora);
  if (!calendario || calendario.getTime() <= actual.getTime()) return quieta('YA_EN_CALENDARIO');
  return { ...quieta('SE_ALARGA'), nueva: calendario, cambia: true };
}

/** La tabla: una fila por cuenta con su fecha actual y la nueva. Primero las que cambian, luego por nombre. No toca la base. */
export function planDelPaso(cuentas: CuentaDelPaso[], ahora: Date): FilaDelPaso[] {
  return cuentas
    .map((c) => filaDe(c, ahora))
    .sort((a, b) => Number(b.cambia) - Number(a.cambia) || a.nombre.localeCompare(b.nombre, 'es') || a.id.localeCompare(b.id));
}

/**
 * Código corto que identifica una tabla: sale de cada cuenta con su fecha actual y su fecha nueva. «Aplicar» lo pide, así solo
 * se aplica exactamente la tabla que la persona vio; si una cuenta pagó, llegó una nueva o venció una fecha, el código ya no coincide.
 */
export function codigoDeAprobacion(filas: FilaDelPaso[]): string {
  const lineas = filas.map((f) => `${f.id}|${f.actual?.toISOString() ?? '-'}|${f.nueva?.toISOString() ?? '-'}`).sort();
  return createHash('sha256').update(lineas.join('\n')).digest('hex').slice(0, 10).toUpperCase();
}

const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const dos = (n: number) => String(n).padStart(2, '0');

/** La fecha como la lee una persona en Colombia (UTC-5): «6 feb 2027 00:00». */
export function fechaEnColombia(fecha: Date | null): string {
  if (!fecha) return 'sin fecha';
  const c = new Date(fecha.getTime() - 5 * 3_600_000);
  return `${c.getUTCDate()} ${MES_CORTO[c.getUTCMonth()]} ${c.getUTCFullYear()} ${dos(c.getUTCHours())}:${dos(c.getUTCMinutes())}`;
}

/** La tabla en texto, para leerla en la terminal. Las fechas van en hora de Colombia. */
export function tablaDelPaso(filas: FilaDelPaso[]): string {
  const titulos = ['Cuenta', 'Plan', 'Estado', 'Corte actual', 'Corte nuevo', 'Qué pasa'];
  const celdas = filas.map((f) => [
    f.nombre,
    f.plan,
    f.estado === 'ACTIVE' ? 'Activa' : f.estado === 'SUSPENDED' ? 'Suspendida' : f.estado,
    fechaEnColombia(f.actual),
    fechaEnColombia(f.nueva),
    EN_PALABRAS[f.motivo],
  ]);
  const anchos = titulos.map((t, i) => Math.max(t.length, ...celdas.map((c) => c[i].length)));
  const linea = (c: string[]) => c.map((v, i) => v.padEnd(anchos[i])).join('  ').trimEnd();
  return [linea(titulos), anchos.map((a) => '-'.repeat(a)).join('  '), ...celdas.map(linea)].join('\n');
}

/** Cuántas cuentas hay de cada tipo, en palabras, para el resumen al pie de la tabla. */
export function resumenDelPaso(filas: FilaDelPaso[]): string[] {
  return (Object.keys(EN_PALABRAS) as MotivoDelPaso[])
    .map((m) => ({ m, n: filas.filter((f) => f.motivo === m).length }))
    .filter((x) => x.n > 0)
    .map((x) => `${String(x.n).padStart(4)}  ${EN_PALABRAS[x.m]}`);
}

// ─────────────────────────────────────────────── Con la base ───────────────────────────────────────────────

interface AnotacionDelPaso {
  id: string;
  entityId: string | null;
  diff: unknown;
}

/** Lo mínimo de la base que estos pasos necesitan: lo cumple el cliente de Prisma y también el de una transacción. */
interface Escritura {
  account: {
    findMany(args: { select: { id: true; name: true; plan: true; planVenceEl: true; internalTeam: true; status: true } }): PromiseLike<CuentaDelPaso[]>;
    updateMany(args: { where: { id: string; planVenceEl: Date | null }; data: { planVenceEl: Date | null } }): PromiseLike<{ count: number }>;
  };
  auditLog: {
    create(args: { data: { accountId: null; actorId: null; actorKind: 'PLATFORM'; action: string; entity: 'Account'; entityId: string; diff: Record<string, string | null> } }): PromiseLike<unknown>;
    findMany(args: { where: { action: string; diff: { path: string[]; equals: string } }; orderBy: { createdAt: 'asc' } }): PromiseLike<AnotacionDelPaso[]>;
  };
}
export interface BaseDelPaso extends Escritura {
  $transaction<T>(fn: (tx: Escritura) => Promise<T>, opciones?: { maxWait: number; timeout: number }): Promise<T>;
}

/** Con muchas cuentas la transacción pasa de los 5 s que Prisma da por defecto: se le da tiempo de sobra, igual a aplicar que a revertir. */
const SIN_PRISA = { maxWait: 15_000, timeout: 10 * 60_000 };

const CAMPOS = { id: true, name: true, plan: true, planVenceEl: true, internalTeam: true, status: true } as const;

/** Paso 1 · La tabla de todas las cuentas y su código. Solo lee. */
export async function mostrarPaso(db: Escritura, ahora = new Date()) {
  const filas = planDelPaso(await db.account.findMany({ select: CAMPOS }), ahora);
  return { filas, codigo: codigoDeAprobacion(filas), cambian: filas.filter((f) => f.cambia).length };
}

export class TablaCambioError extends Error {
  constructor() {
    super('El código no es el de la tabla de ahora: está mal escrito o las cuentas cambiaron desde que se miró (alguien pagó, llegó una cuenta nueva o venció una fecha). No se aplicó nada: vuelve a mostrar la tabla y revísala.');
  }
}

/**
 * Paso 2 · Aplica la tabla aprobada. Todo ocurre dentro de una sola transacción: la tabla se arma otra vez, se compara con el código
 * aprobado y cada fecha se escribe solo si la cuenta sigue con la fecha que se vio. Si algo no coincide, no queda nada escrito.
 * Cada cambio deja su anotación en la auditoría del equipo con la fecha anterior: de ahí sale «revertir».
 */
export async function aplicarPaso(db: BaseDelPaso, codigo: string, ahora = new Date()) {
  const corrida = `p2-${ahora.toISOString().slice(0, 10)}-${randomBytes(3).toString('hex')}`;
  return db.$transaction(async (tx) => {
    const { filas, codigo: actual } = await mostrarPaso(tx, ahora);
    if (actual !== codigo.trim().toUpperCase()) throw new TablaCambioError();
    const cambiadas = filas.filter((f) => f.cambia);
    for (const f of cambiadas) {
      const r = await tx.account.updateMany({ where: { id: f.id, planVenceEl: f.actual }, data: { planVenceEl: f.nueva } });
      if (r.count !== 1) throw new TablaCambioError();
      await tx.auditLog.create({
        data: {
          accountId: null,
          actorId: null,
          actorKind: 'PLATFORM',
          action: ACCION_PASO_AL_CALENDARIO,
          entity: 'Account',
          entityId: f.id,
          diff: { corrida, cuenta: f.nombre, antes: f.actual!.toISOString(), despues: f.nueva!.toISOString() },
        },
      });
    }
    return { corrida, cambiadas };
  }, SIN_PRISA);
}

export interface FilaDeReversa {
  id: string;
  nombre: string;
  /** La fecha que tenía antes del cambio: a la que vuelve. */
  antes: Date;
  /** La fecha que le puso el cambio. */
  despues: Date;
  /** Falso si la cuenta ya no tiene la fecha que le puso el cambio (pagó o la movió el equipo): no se toca. */
  vuelve: boolean;
  /** La fecha a la que vuelve ya pasó: al devolverla, la cuenta queda bloqueada en ese instante. */
  quedaBloqueada: boolean;
}

const textoDe = (diff: unknown, campo: string): string | null => {
  const v = (diff as Record<string, unknown> | null)?.[campo];
  return typeof v === 'string' ? v : null;
};

/**
 * Paso 3 · Volver atrás una corrida. Devuelve la fecha anterior solo a la cuenta que sigue con la fecha que el cambio le puso:
 * si después pagó (o el equipo le movió la fecha), no se le quita. Sin `confirmar` solo dice qué haría. No se revierte dos veces.
 * Si la fecha anterior ya pasó, la cuenta quedaría bloqueada al volver: cada fila lo dice (`quedaBloqueada`) para avisarlo antes.
 */
export async function revertirPaso(db: BaseDelPaso, corrida: string, confirmar: boolean, ahora = new Date()): Promise<FilaDeReversa[]> {
  return db.$transaction(async (tx) => {
    const de = (action: string) => tx.auditLog.findMany({ where: { action, diff: { path: ['corrida'], equals: corrida } }, orderBy: { createdAt: 'asc' } });
    const yaRevertidas = new Set((await de(ACCION_PASO_REVERTIDO)).map((a) => a.entityId));
    const cuentas = new Map((await tx.account.findMany({ select: CAMPOS })).map((c) => [c.id, c]));
    const filas: FilaDeReversa[] = [];
    for (const a of await de(ACCION_PASO_AL_CALENDARIO)) {
      const antes = textoDe(a.diff, 'antes');
      const despues = textoDe(a.diff, 'despues');
      const cuenta = a.entityId ? cuentas.get(a.entityId) : undefined;
      if (!a.entityId || !antes || !despues || !cuenta || yaRevertidas.has(a.entityId)) continue;
      const fila: FilaDeReversa = {
        id: a.entityId,
        nombre: cuenta.name,
        antes: new Date(antes),
        despues: new Date(despues),
        vuelve: cuenta.planVenceEl?.getTime() === new Date(despues).getTime(),
        quedaBloqueada: planVencido(new Date(antes), ahora),
      };
      if (confirmar && fila.vuelve) {
        const r = await tx.account.updateMany({ where: { id: fila.id, planVenceEl: fila.despues }, data: { planVenceEl: fila.antes } });
        fila.vuelve = r.count === 1;
        if (fila.vuelve) {
          await tx.auditLog.create({
            data: { accountId: null, actorId: null, actorKind: 'PLATFORM', action: ACCION_PASO_REVERTIDO, entity: 'Account', entityId: fila.id, diff: { corrida, cuenta: fila.nombre, antes: despues, despues: antes } },
          });
        }
      }
      filas.push(fila);
    }
    return filas;
  }, SIN_PRISA);
}
