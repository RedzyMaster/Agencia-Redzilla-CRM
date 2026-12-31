/** Lo que dice la fila de la lista cuando el mensaje no trae texto: «Imagen», «Sticker», «Ubicación»… */
export function vistaPreviaDelTipo(type: string, payload?: Record<string, unknown>): string {
  if (type === 'IMAGE') return payload?.kind === 'sticker' ? 'Sticker' : 'Imagen';
  // Si se sabe cuánto dura el audio, la fila lo dice: «Audio 0:32».
  const segundos = payload?.seconds;
  if (type === 'AUDIO' && typeof segundos === 'number' && Number.isFinite(segundos) && segundos > 0) {
    const total = Math.round(segundos);
    return `Audio ${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  }
  const etiquetas: Record<string, string> = {
    AUDIO: 'Audio',
    VIDEO: 'Video',
    DOCUMENT: 'Documento',
    LOCATION: 'Ubicación',
    INTERACTIVE: 'Respuesta a un botón',
    UNSUPPORTED: 'Mensaje no compatible',
    CALL: 'Llamada',
  };
  return etiquetas[type] ?? 'Mensaje';
}
