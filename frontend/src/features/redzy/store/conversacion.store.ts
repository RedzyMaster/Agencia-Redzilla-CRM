"use client";

import { create } from "zustand";
import { useSession } from "@/features/auth/store/session.store";
import { mensajeDeError } from "@/features/auth/mensaje-de-error";
import { ApiError } from "@/lib/api/client";
import { redzyService, type AtajoRedzy, type ConsultaResuelta, type PlanRedzy, type RespuestaRedzy, type ResultadoRedzy, type VistaPreviaItem } from "../api/redzy.service";

/** `usuario:cuenta`: de quién es el hilo. */
export type DuenoDelHilo = `${string}:${string}`;

/** Lo que se preguntó, para volver a mandarlo igual y por el mismo camino. */
export type PeticionRedzy = { camino: "pedir"; texto: string; context?: ConsultaResuelta } | { camino: "consultar"; query: ConsultaResuelta };

export type ContenidoRedzy =
  | { tipo: "respuesta"; peticion: PeticionRedzy; respuesta: RespuestaRedzy; cargandoMas: boolean; errorMas: string | null }
  | { tipo: "propuesta"; peticion: PeticionRedzy; mensaje: string; items: VistaPreviaItem[] }
  | { tipo: "pregunta"; peticion: PeticionRedzy; mensaje: string; opciones: AtajoRedzy[] }
  | { tipo: "no-sabe"; peticion: PeticionRedzy; mensaje: string; ejemplos: string[] }
  | { tipo: "negada"; peticion: PeticionRedzy; mensaje: string }
  | { tipo: "hecho"; hechos: ResultadoRedzy[] }
  /** Sin `peticion` no hay «Reintentar» (un fallo al ejecutar se reintenta desde su propuesta). */
  | { tipo: "error"; peticion?: PeticionRedzy; mensaje: string };

export interface TurnoPersona {
  id: string;
  de: "persona";
  texto: string;
}

export type TurnoRedzy = {
  id: string;
  de: "redzy";
  /** Si sigue esperando respuesta. El almacén lo apaga en las propuestas (vale la última) y «Cancelar», en la que se canceló. */
  viva: boolean;
  /** «La otra pregunta mándamela aparte.» */
  aviso?: string;
} & ContenidoRedzy;

export type Turno = TurnoPersona | TurnoRedzy;

/** La pregunta que se espera. Su `id` es el del turno de la respuesta: si ese turno ya está, es un reintento. */
export interface EnVuelo {
  id: string;
  peticion: PeticionRedzy;
}

export interface ConversacionRedzy {
  dueno: DuenoDelHilo | null;
  turnos: Turno[];
  /** La consulta de la última respuesta: la hereda la pregunta siguiente. */
  contexto: ConsultaResuelta | null;
  /** Mientras no sea `null`, enviar está apagado. */
  enVuelo: EnVuelo | null;
  /** Pregunta escrita o dictada. `completo` es lo que se manda, si difiere de lo que se muestra. `false` si no salió. */
  enviar: (texto: string, completo?: string) => boolean;
  /** Atajo, sugerida u opción de aclaración (sin IA). `false` si no salió. */
  consultar: (texto: string, query: ConsultaResuelta) => boolean;
  /** Repite un turno de error por su mismo camino. `false` si no salió. */
  reintentar: (turnoId: string) => boolean;
  /** Trae la página siguiente de la lista de una respuesta y la suma a ese turno. */
  verMas: (turnoId: string) => Promise<void>;
  /** Agrega un turno de Redzy a raíz de `tras`; `false` si ese turno ya no está (hilo limpiado o de otra persona o cuenta). */
  agregar: (contenido: ContenidoRedzy, tras: string) => boolean;
  actualizar: (turnoId: string, cambiar: (turno: TurnoRedzy) => TurnoRedzy) => void;
  /** «Nueva conversación». */
  nueva: () => void;
  /** Lo borra todo, también de quién era. */
  limpiar: () => void;
}

const NO_SE_PUDO = "No pude consultarlo. Intenta de nuevo.";
/** El texto del servidor, salvo lo que llega en inglés: el límite de intentos se traduce y una caída dice la frase propia. */
const textoDelError = (e: unknown) => (!(e instanceof ApiError) || (e.status >= 500 && e.status !== 503) ? NO_SE_PUDO : mensajeDeError(e));
const VACIO: Pick<ConversacionRedzy, "turnos" | "contexto" | "enVuelo"> = { turnos: [], contexto: null, enVuelo: null };

/** No se reinicia nunca: un id viejo no vuelve a aparecer. */
let consecutivo = 0;
const nuevoId = () => `turno-${++consecutivo}`;

export function duenoActual(): DuenoDelHilo | null {
  const { user, activeAccountId } = useSession.getState();
  return user && activeAccountId ? `${user.id}:${activeAccountId}` : null;
}

/** Pone el turno donde ya está su `id` (reintento) o al final. De las propuestas pendientes solo sigue viva la de más abajo. */
function poner(turnos: Turno[], nuevo: TurnoRedzy): Turno[] {
  const lista = turnos.some((t) => t.id === nuevo.id) ? turnos.map((t) => (t.id === nuevo.id ? nuevo : t)) : [...turnos, nuevo];
  const ultima = lista.findLast((t) => t.de === "redzy" && t.tipo === "propuesta" && t.viva);
  return lista.map((t) => (t.de === "redzy" && t.tipo === "propuesta" && t !== ultima ? { ...t, viva: false } : t));
}

const respuestaNueva = (respuesta: RespuestaRedzy, peticion: PeticionRedzy): ContenidoRedzy => ({ tipo: "respuesta", peticion, respuesta, cargandoMas: false, errorMas: null });

function contenidoDelPlan(plan: PlanRedzy, peticion: PeticionRedzy): ContenidoRedzy {
  if (plan.answer) return respuestaNueva(plan.answer, peticion);
  if (plan.kind === "unsupported") return { tipo: "no-sabe", peticion, mensaje: plan.message, ejemplos: plan.examples ?? [] };
  if (plan.kind === "denied") return { tipo: "negada", peticion, mensaje: plan.message };
  if (plan.items.length) return { tipo: "propuesta", peticion, mensaje: plan.message, items: plan.items };
  return { tipo: "pregunta", peticion, mensaje: plan.message, opciones: plan.options ?? [] };
}

/** Manda la petición por su camino. Un fallo también es una respuesta: el turno de error. */
async function preguntar(peticion: PeticionRedzy): Promise<{ contenido: ContenidoRedzy; aviso?: string }> {
  try {
    if (peticion.camino === "consultar") return { contenido: respuestaNueva((await redzyService.consultar(peticion.query)).answer, peticion) };
    const plan = await redzyService.pedir(peticion.texto, peticion.context);
    return { contenido: contenidoDelPlan(plan, peticion), aviso: plan.notice };
  } catch (e) {
    return { contenido: { tipo: "error", peticion, mensaje: textoDelError(e) } };
  }
}

/** La página siguiente se suma a la lista; la frase y las cifras siguen siendo las de la primera. */
function conMasFilas(turno: TurnoRedzy, pagina: RespuestaRedzy): TurnoRedzy {
  if (turno.tipo !== "respuesta" || !turno.respuesta.list) return turno;
  const { list } = turno.respuesta;
  // Algunas listas se cortan por posición: una fila puede venir repetida.
  const vistas = new Set(list.items.map((i) => i.key));
  const items = [...list.items, ...(pagina.list?.items.filter((i) => !vistas.has(i.key)) ?? [])];
  return { ...turno, cargandoMas: false, respuesta: { ...turno.respuesta, list: { ...list, items, more: pagina.list?.more } } };
}

/**
 * El hilo del chat de Redzy. Vive solo en memoria (nunca en el navegador): sobrevive a cerrar el panel y a cambiar de
 * pantalla, y es de una persona en una cuenta. Lo que llega para otro dueño, o para un hilo ya limpiado, se descarta.
 */
export const useConversacionRedzy = create<ConversacionRedzy>()((set, get) => {
  /** `true` si el hilo es de quien está ahora. */
  const esDeAhora = () => {
    const { dueno } = get();
    return !!dueno && dueno === duenoActual();
  };

  async function lanzar(enVuelo: EnVuelo) {
    const { contenido, aviso } = await preguntar(enVuelo.peticion);
    // Se limpió, se empezó otra conversación o ya es otra persona u otra cuenta.
    if (get().enVuelo !== enVuelo || !esDeAhora()) return;
    set((s) => {
      const turnos = poner(s.turnos, { id: enVuelo.id, de: "redzy", viva: true, aviso, ...contenido });
      // Reintentar uno de arriba no cambia de qué se venía hablando: cuenta si después no se preguntó nada más.
      const alFinal = !turnos.slice(turnos.findIndex((t) => t.id === enVuelo.id)).some((t) => t.de === "persona");
      return { enVuelo: null, contexto: alFinal && contenido.tipo === "respuesta" ? contenido.respuesta.query : s.contexto, turnos };
    });
  }

  /** Una pregunta nueva: el turno de la persona y su respuesta en vuelo. */
  function abrir(texto: string, peticion: () => PeticionRedzy) {
    const dueno = duenoActual();
    if (!dueno) return false;
    if (get().dueno !== dueno) set({ ...VACIO, dueno });
    if (get().enVuelo) return false;
    const enVuelo = { id: nuevoId(), peticion: peticion() };
    set((s) => ({ enVuelo, turnos: [...s.turnos, { id: nuevoId(), de: "persona", texto }] }));
    void lanzar(enVuelo);
    return true;
  }

  return {
    ...VACIO,
    dueno: null,
    enviar: (texto, completo = texto) => {
      const dicho = texto.trim();
      if (dicho.length < 2) return false;
      return abrir(dicho, () => ({ camino: "pedir", texto: completo.trim(), context: get().contexto ?? undefined }));
    },
    consultar: (texto, query) => abrir(texto, () => ({ camino: "consultar", query })),
    reintentar: (turnoId) => {
      if (!esDeAhora() || get().enVuelo) return false;
      const turno = get().turnos.find((t) => t.id === turnoId);
      if (turno?.de !== "redzy" || turno.tipo !== "error" || !turno.peticion) return false;
      const enVuelo = { id: turnoId, peticion: turno.peticion };
      set({ enVuelo });
      void lanzar(enVuelo);
      return true;
    },
    verMas: async (turnoId) => {
      if (!esDeAhora()) return;
      const turno = get().turnos.find((t) => t.id === turnoId);
      if (turno?.de !== "redzy" || turno.tipo !== "respuesta" || turno.cargandoMas) return;
      const mas = turno.respuesta.list?.more;
      if (mas?.kind !== "page") return;
      get().actualizar(turnoId, (t) => (t.tipo === "respuesta" ? { ...t, cargandoMas: true, errorMas: null } : t));
      // `actualizar` no hace nada si el hilo ya no tiene ese turno o es de otro: lo tardío se pierde solo.
      try {
        const { answer } = await redzyService.consultar(turno.respuesta.query, mas.cursor);
        get().actualizar(turnoId, (t) => conMasFilas(t, answer));
      } catch (e) {
        get().actualizar(turnoId, (t) => (t.tipo === "respuesta" ? { ...t, cargandoMas: false, errorMas: textoDelError(e) } : t));
      }
    },
    agregar: (contenido, tras) => {
      if (!esDeAhora() || !get().turnos.some((t) => t.id === tras)) return false;
      set((s) => ({ turnos: poner(s.turnos, { id: nuevoId(), de: "redzy", viva: true, ...contenido }) }));
      return true;
    },
    actualizar: (turnoId, cambiar) => {
      if (!esDeAhora()) return;
      set((s) => ({ turnos: s.turnos.map((t) => (t.id === turnoId && t.de === "redzy" ? cambiar(t) : t)) }));
    },
    nueva: () => set(VACIO),
    limpiar: () => set({ ...VACIO, dueno: null }),
  };
});

// El hilo es de una persona en una cuenta: en cuanto cambia cualquiera de las dos, o se cierra o vence la sesión, se borra.
useSession.subscribe(() => {
  const { dueno, limpiar } = useConversacionRedzy.getState();
  if (dueno && dueno !== duenoActual()) limpiar();
});
