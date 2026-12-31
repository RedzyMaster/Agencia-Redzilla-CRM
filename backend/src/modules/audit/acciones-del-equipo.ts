/**
 * G3 · Lo que hace el equipo de Redzy sobre las cuentas, con su nombre en palabras de la persona.
 * Estas anotaciones son del panel interno: se guardan sin `accountId` y la auditoría de la cuenta (G2) no las muestra.
 * Las anotaciones viejas sí traen `accountId`: quien consulta la auditoría de una cuenta debe dejar fuera `ACCIONES_DEL_EQUIPO`.
 */
export const ETIQUETAS_DEL_EQUIPO: Record<string, string> = {
  'account.created': 'Creó la empresa',
  'account.entered': 'Entró a ver la empresa',
  'account.write_granted': 'Pidió permiso para escribir en la empresa',
  'account.support_write': 'Escribió en la empresa (soporte)',
  'account.left': 'Salió de la empresa',
  'account.suspended': 'Suspendió la empresa',
  'account.activated': 'Activó la empresa',
  'account.trial_extended': 'Extendió la prueba',
  'account.plan_changed': 'Cambió el plan',
  'account.plan_due_changed': 'Cambió la fecha de renovación',
  'account.plan_period_changed': 'Cambió el periodo de renovación',
  'account.plan_due_calendar': 'Pasó la fecha de corte al calendario',
  'account.plan_due_calendar_reverted': 'Devolvió la fecha de corte anterior',
  'agency.created': 'Creó la agencia',
  'agency.status_changed': 'Cambió el estado de la agencia',
  'plan.updated': 'Cambió el precio o los topes de un plan',
  'support.group_created': 'Creó el grupo de soporte',
  'support.number_changed': 'Cambió el número de asistencia',
  'support.video_created': 'Agregó un video de capacitación',
  'support.video_updated': 'Cambió un video de capacitación',
  'support.video_deleted': 'Quitó un video de capacitación',
  'operador.2fa_activado': 'Activó su segundo factor',
  'operador.2fa_ingreso': 'Ingresó con código',
  'operador.2fa_recuperacion': 'Ingresó con un código de recuperación',
  'operador.2fa_reiniciado': 'Reinició un segundo factor',
};

export const ACCIONES_DEL_EQUIPO = Object.keys(ETIQUETAS_DEL_EQUIPO);

/** Las llaves de IA de la plataforma se anotan aparte (PlatformAiKeyChange): aquí solo se traducen a la misma lista. */
export const ETIQUETAS_DE_LLAVES: Record<string, string> = {
  'ia.llave_puesta': 'Puso una llave de IA de la plataforma',
  'ia.llave_quitada': 'Quitó una llave de IA de la plataforma',
  'ia.llave_probada': 'Probó una llave de IA de la plataforma',
  'ia.modelo_cambiado': 'Cambió el modelo de la IA de la plataforma',
};

export const ACCION_DE_LLAVE: Record<string, string> = { SET: 'ia.llave_puesta', REMOVE: 'ia.llave_quitada', TEST: 'ia.llave_probada', MODEL: 'ia.modelo_cambiado' };
export const LLAVE_DE_ACCION: Record<string, string> = Object.fromEntries(Object.entries(ACCION_DE_LLAVE).map(([k, v]) => [v, k]));

/** Todo lo que se puede filtrar por «tipo de acción», con su etiqueta. */
export const TIPOS_DE_ACCION: Record<string, string> = { ...ETIQUETAS_DEL_EQUIPO, ...ETIQUETAS_DE_LLAVES };

/** Entidades cuyo `entityId` es la cuenta afectada (las anotaciones viejas no traen `accountId`). */
export const ENTIDADES_DE_CUENTA = ['Account', 'SupportGroup'];

/** Cuánto vale un «Entrar» con motivo: pasado ese tiempo el operador vuelve a indicar el motivo. */
export const VIGENCIA_DE_ENTRADA_MS = 8 * 60 * 60 * 1000;

/** X5 · Cuánto vale el permiso de escritura de una sesión de soporte: pasado ese tiempo vuelve sola a solo lectura. */
export const VIGENCIA_DE_ESCRITURA_MS = 30 * 60 * 1000;
