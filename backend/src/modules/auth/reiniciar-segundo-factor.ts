import type { PrismaClient } from '../../generated/prisma/client.js';

/**
 * X7 · Borra el segundo factor de un operador: la próxima vez que entre lo activa de nuevo. Cierra sus sesiones de
 * administrador y anula sus códigos de recuperación. Lo usan la API (otro operador, o la propia persona con un código
 * suyo) y el comando del servidor `pnpm operador:reiniciar-segundo-factor`.
 */
export async function borrarSegundoFactor(prisma: PrismaClient, userId: string, anotacion: { actorId: string | null; motivo: string }) {
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { totpSecreto: null, totpActivadoAt: null, totpUltimoPaso: null, totpIntentos: 0, totpBloqueadoHasta: null } }),
    prisma.codigoDeRecuperacion.deleteMany({ where: { userId } }),
    // Se borran, no solo se revocan: así no hay margen de gracia.
    prisma.refreshToken.deleteMany({ where: { userId, audience: 'admin' } }),
    prisma.auditLog.create({
      data: { accountId: null, actorId: anotacion.actorId, action: 'operador.2fa_reiniciado', entity: 'User', entityId: userId, diff: { motivo: anotacion.motivo }, actorKind: 'PLATFORM' },
    }),
  ]);
}
