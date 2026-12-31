/** Aviso dentro del servidor: alguien cambió su estado (conectado, ocupado o desconectado) en una cuenta. */
export const PRESENCIA_CAMBIADA = 'presencia.cambiada';

export interface CambioDePresencia {
  accountId: string;
  userId: string;
  presence: 'ONLINE' | 'BUSY' | 'OFFLINE';
}
