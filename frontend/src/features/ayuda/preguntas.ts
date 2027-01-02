/** Contenido fijo del Centro de ayuda: temas, preguntas frecuentes y novedades. Si cambia una pantalla, se actualiza aquí. */

export type TemaId = "empezar" | "chats" | "difusiones" | "redzy" | "pagos" | "cuenta";

export const TEMAS: { id: TemaId; nombre: string; detalle: string }[] = [
  { id: "empezar", nombre: "Primeros pasos", detalle: "Tu número de WhatsApp" },
  { id: "chats", nombre: "Bandeja y chats", detalle: "Responder a tus clientes" },
  { id: "difusiones", nombre: "Difusiones", detalle: "Plantillas y costos" },
  { id: "redzy", nombre: "Redzy (IA)", detalle: "Tu asistente" },
  { id: "pagos", nombre: "Plan y pagos", detalle: "Cobros y comprobantes" },
  { id: "cuenta", nombre: "Cuenta y acceso", detalle: "Ingreso y sesiones" },
];

export interface Pregunta {
  tema: TemaId;
  pregunta: string;
  respuesta: string;
}

export const PREGUNTAS: Pregunta[] = [
  { tema: "empezar", pregunta: "¿Cómo conecto mi WhatsApp?", respuesta: "En Ajustes, Canales, toca «Conectar WhatsApp». Se abre una ventana de Meta: inicia sesión, elige tu número y confirma el código. No copias ni pegas nada." },
  { tema: "chats", pregunta: "¿Por qué no puedo escribirle a un cliente?", respuesta: "Pasaron más de 24 horas desde su último mensaje. WhatsApp solo deja enviar una plantilla aprobada hasta que te vuelva a escribir." },
  { tema: "difusiones", pregunta: "¿Cuánto cuesta una difusión?", respuesta: "La cobra Meta (la empresa de WhatsApp), no Redzilla. Antes de enviar ves el valor aproximado." },
  { tema: "difusiones", pregunta: "¿Qué mensajes puedo enviar en una difusión?", respuesta: "Solo plantillas aprobadas por Meta. Puedes crearlas en Plantillas y esperar la aprobación." },
  { tema: "redzy", pregunta: "¿Redzy responde solo sin que yo sepa?", respuesta: "Tú decides cuánto hace Redzy y puedes revisar cada chat. Si algo no te gusta, escríbenos." },
  { tema: "pagos", pregunta: "¿Cuándo debo pagar?", respuesta: "Del 1 al 5 de cada mes, desde Suscripción. El pago se hace en la página de Bold y no hay cobro automático." },
  { tema: "pagos", pregunta: "¿Dónde está mi comprobante?", respuesta: "En Suscripción, en «Historial de pagos». Toca «Comprobante» para imprimirlo o guardarlo en PDF. No es una factura electrónica." },
  { tema: "cuenta", pregunta: "¿Necesito contraseña para entrar?", respuesta: "No. Entras con un código que llega a tu correo, o con Google o Facebook." },
  { tema: "cuenta", pregunta: "Entré en un computador que no es mío, ¿qué hago?", respuesta: "En Perfil, toca «Cerrar las demás sesiones». Tu sesión de este equipo sigue abierta." },
];

export const NOVEDADES = [
  { titulo: "Difusiones con filtros y gasto por periodo", fecha: "30 de diciembre de 2026" },
  { titulo: "Informes para descargar", fecha: "30 de diciembre de 2026" },
  { titulo: "Resumen con pestañas", fecha: "29 de diciembre de 2026" },
];

const limpio = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Filtra por tema y por palabras, sin importar tildes ni mayúsculas. */
export function buscarPreguntas(preguntas: Pregunta[], texto: string, tema: TemaId | null): Pregunta[] {
  const q = limpio(texto);
  return preguntas.filter((p) => (!tema || p.tema === tema) && (!q || limpio(`${p.pregunta} ${p.respuesta}`).includes(q)));
}
