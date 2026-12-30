/** El motivo de un fallo en palabras de la persona. Nunca se muestra el texto libre de Meta (puede llevar datos). */
const BY_CODE: Record<number, string> = {
  131026: 'El número no recibe WhatsApp o no se pudo entregar',
  131047: 'Pasaron más de 24 horas sin respuesta',
  131048: 'Meta frenó el envío por el límite del número',
  131049: 'Meta limitó las promociones a esta persona',
  131050: 'La persona dejó de recibir promociones',
  131053: 'El archivo del mensaje no se pudo entregar',
  130429: 'Meta frenó el envío por ir muy rápido',
  130472: 'Meta no lo entregó (prueba de Meta)',
};

export function failureLabel(metaCode: number | null, reason: string | null): string {
  if (metaCode !== null) {
    if (BY_CODE[metaCode]) return BY_CODE[metaCode]!;
    if (metaCode >= 132000 && metaCode < 133000) return 'La plantilla tuvo un problema en Meta';
    return `Meta lo rechazó (código ${metaCode})`;
  }
  if (reason === 'baja o bloqueo después de empezar') return 'Se dio de baja o se bloqueó';
  if (reason === 'sin identificador de WhatsApp después de empezar') return 'Ya no tiene número de WhatsApp';
  if (reason === 'sin confirmar tras un corte') return 'No se pudo confirmar tras un corte';
  return 'Otro motivo';
}
