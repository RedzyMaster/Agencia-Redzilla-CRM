import type { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { VIGENCIA_DE_ENTRADA_MS, VIGENCIA_DE_ESCRITURA_MS } from './acciones-del-equipo.js';

export const ENTRADA_SIN_MOTIVO = 'ENTRADA_SIN_MOTIVO';
export const MENSAJE_ENTRADA_SIN_MOTIVO = 'Para entrar a esta cuenta indica el motivo (Empresas → Entrar).';

/** X5 · El operador está en la cuenta de otro en solo lectura y quiso cambiar algo. */
export const SOPORTE_SOLO_LECTURA = 'SOPORTE_SOLO_LECTURA';
export const MENSAJE_SOPORTE_SOLO_LECTURA = 'Estás en solo lectura. Pide permiso para escribir.';

/** X5 · Evento interno: el operador salió de una cuenta; el tiempo real corta en el acto sus conexiones de soporte a ella. */
export const SOPORTE_TERMINADO = 'soporte.terminado';

const ENTRO = 'account.entered';
const SALIO = 'account.left';
const PERMISO = 'account.write_granted';
const ESCRIBIO = 'account.support_write';

/** X5 · Cómo está la sesión de soporte de un operador en una cuenta ajena. */
export interface SesionDeSoporte {
  /** Hay una entrada con motivo que sigue valiendo (no caducó ni se salió). */
  vigente: boolean;
  /** Cuándo caduca la entrada; `null` sin entrada vigente. */
  venceEl: Date | null;
  /** Hasta cuándo puede escribir; `null` = solo lectura. */
  escribeHasta: Date | null;
}

const SIN_SESION: SesionDeSoporte = { vigente: false, venceEl: null, escribeHasta: null };

/**
 * X5 · La sesión de soporte se lee de la auditoría, que ya guarda el motivo de entrada (G3): la última entrada dentro de la vigencia
 * vale mientras no haya una salida después, y el permiso de escritura vale si se pidió después de esa entrada y hace menos de 30 minutos.
 * El servidor decide con esto en cada petición: nada depende de lo que diga la web.
 */
export async function sesionDeSoporte(prisma: Pick<PrismaService, 'auditLog'>, userId: string, accountId: string, ahora = new Date()): Promise<SesionDeSoporte> {
  const desde = new Date(ahora.getTime() - VIGENCIA_DE_ENTRADA_MS);
  const filas = await prisma.auditLog.findMany({
    where: { action: { in: [ENTRO, SALIO, PERMISO] }, actorId: userId, entity: 'Account', entityId: accountId, createdAt: { gte: desde } },
    orderBy: { createdAt: 'desc' },
    select: { action: true, createdAt: true },
    take: 100,
  });
  // De la más reciente hacia atrás, hasta la última entrada: una salida antes de encontrarla la anula; un permiso antes de encontrarla es suyo.
  let permiso: Date | null = null;
  for (const f of filas) {
    if (f.action === SALIO) return SIN_SESION;
    if (f.action === PERMISO) permiso ??= f.createdAt;
    if (f.action === ENTRO) {
      const venceEl = new Date(f.createdAt.getTime() + VIGENCIA_DE_ENTRADA_MS);
      const hasta = permiso ? new Date(Math.min(permiso.getTime() + VIGENCIA_DE_ESCRITURA_MS, venceEl.getTime())) : null;
      return { vigente: true, venceEl, escribeHasta: hasta && hasta.getTime() > ahora.getTime() ? hasta : null };
    }
  }
  return SIN_SESION;
}

/**
 * G3 · ¿El operador anotó el motivo de entrar a esta cuenta hace poco y no ha salido? Lo exige el servidor: sin esa anotación el operador
 * que no es miembro de la cuenta no pasa, aunque la web se lo saltara.
 */
export async function operadorEntroConMotivo(prisma: Pick<PrismaService, 'auditLog'>, userId: string, accountId: string, ahora = new Date()): Promise<boolean> {
  return (await sesionDeSoporte(prisma, userId, accountId, ahora)).vigente;
}

/** X5 · Cada escritura del operador en la cuenta de un cliente queda anotada como acción del equipo (se ve en G3, no en la auditoría de la cuenta). */
export async function anotarEscrituraDeSoporte(prisma: Pick<PrismaService, 'auditLog'>, userId: string, accountId: string, metodo: string, ruta: string) {
  await prisma.auditLog.create({ data: { accountId: null, actorId: userId, action: ESCRIBIO, entity: 'Account', entityId: accountId, diff: { metodo, ruta }, actorKind: 'PLATFORM' } });
}
