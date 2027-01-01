/** Contestar como una persona en WhatsApp: a veces en varios mensajes y, de vez en cuando, con una reacción. */
export const MAX_MENSAJES = 3;
/** Así se ve en la propuesta dónde termina un mensaje y empieza otro. */
export const SEPARADOR = '\n\n---\n\n';
export const REACCIONES = ['👍', '❤️', '🙌', '🎉', '😊', '🙏', '😂', '😮', '😢'];

export const partirEnMensajes = (texto: string) =>
  texto
    .split(/\n[ \t]*---[ \t]*(?=\n)/)
    .map((p) => p.trim())
    .filter(Boolean);

/** La respuesta en los mensajes que van a salir. */
export const mensajesDe = (primero: string, otros?: string[] | null) =>
  [primero, ...(otros ?? [])]
    .map((m) => m.trim())
    .filter(Boolean)
    .slice(0, MAX_MENSAJES);

export const SECCION_NATURAL = [
  '',
  '## Conversación natural',
  'Escribe como una persona en WhatsApp. Casi siempre un solo mensaje, en `reply`. Si de verdad son dos ideas distintas (contestar dos cosas distintas que preguntó, por ejemplo), pon la siguiente en `more`: como mucho dos allí. No partas una lista ni una frase, y no repitas en `more` lo de `reply`.',
  `- \`reaction\`: muy de vez en cuando, un emoji para reaccionar al último mensaje del cliente cuando sale natural (un gracias, una buena noticia, una confirmación): ${REACCIONES.join(' ')}. Casi siempre null. Nunca ante una queja o un problema.`,
];
