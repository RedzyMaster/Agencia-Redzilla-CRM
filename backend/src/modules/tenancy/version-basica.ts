/**
 * R1 · La versión recortada del plan Básico y de la prueba: sin seguimientos, flujos, secuencias, «Cuenta y marca», «API y
 * webhooks» ni canales distintos de WhatsApp. Es LA regla del servidor; la web la recibe en la sesión (`basico`).
 *
 * Nada se borra: lo encendido queda en pausa. Al volver a un plan completo, lo atrasado se cancela (`volver-de-plan.ts`).
 */

/** El único interruptor: en `false`, todas las cuentas vuelven a ver y a usar todo. */
const OCULTAR_EN_EL_BASICO = true;

const PLANES_RECORTADOS = ['basico', 'demo'];

const limpio = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function esVersionBasica(plan: string | null | undefined): boolean {
  return OCULTAR_EN_EL_BASICO && PLANES_RECORTADOS.includes(limpio(plan ?? ''));
}

interface ConCuenta {
  account: { findUnique(args: { where: { id: string }; select: { plan: true } }): PromiseLike<{ plan?: string } | null> };
}

export async function enVersionBasica(db: ConCuenta, accountId: string): Promise<boolean> {
  const cuenta = await db.account.findUnique({ where: { id: accountId }, select: { plan: true } });
  return esVersionBasica(cuenta?.plan);
}

interface ConCuentas {
  account: { findMany(args: { where: { id: { in: string[] } }; select: { id: true; plan: true } }): PromiseLike<{ id: string; plan?: string }[]> };
}

/** De las cuentas dadas, las que ven la versión recortada. */
export async function cuentasEnVersionBasica(db: ConCuentas, entre: string[]): Promise<string[]> {
  if (!entre.length) return [];
  return (await db.account.findMany({ where: { id: { in: entre } }, select: { id: true, plan: true } })).filter((a) => esVersionBasica(a.plan)).map((a) => a.id);
}
