import { TenantContext } from './tenant-context.js';
/**
 * Canales que puede ver cada miembro. Lista vacía = todos. Propietario y administrador ven todos siempre.
 * Un canal borrado que quede en la lista no amplía nada: la persona sigue limitada a los que quedan.
 */
export interface MiembroConCanales {
  role: string;
  channelIds?: string[] | null;
}

/** Los canales a los que está limitado, o `undefined` si no tiene límite. */
export function canalesDe(m: MiembroConCanales): string[] | undefined {
  if (m.role === 'OWNER' || m.role === 'ADMIN') return undefined;
  return m.channelIds?.length ? m.channelIds : undefined;
}

export function veElCanal(m: MiembroConCanales, channelId: string): boolean {
  const suyos = canalesDe(m);
  return !suyos || suyos.includes(channelId);
}

/** Para un filtro de conversaciones en la petición en curso: vacío si no hay límite. */
export function soloMisCanales(): { channelId?: { in: string[] } } {
  const canales = TenantContext.maybe()?.canales;
  return canales ? { channelId: { in: canales } } : {};
}
