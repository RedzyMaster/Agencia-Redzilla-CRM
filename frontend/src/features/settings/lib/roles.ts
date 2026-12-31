import type { AccountRole } from "@/features/auth/types";

/** Lo que se le entrega a alguien al invitarlo, dicho en una frase. */
export const ROLES_PARA_INVITAR: { rol: AccountRole; puede: string }[] = [
  { rol: "ADMIN", puede: "Todo, incluido equipo, canales y pagos" },
  { rol: "MANAGER", puede: "Ve todos los chats y ordena el trabajo" },
  { rol: "ADVISOR", puede: "Atiende solo sus chats y contactos" },
  { rol: "VIEWER", puede: "Solo mira, no escribe" },
];

/** Propietario y administrador ya pueden todo; el observador no escribe. */
export const conPermisosExtra = (rol: AccountRole) => rol === "MANAGER" || rol === "ADVISOR";

/** Tabla «Qué puede hacer cada rol», en el orden administrador, gerente, asesor, observador. */
export const COMPARACION: { que: string; roles: (string | boolean)[] }[] = [
  { que: "Ver chats y contactos", roles: ["Todos", "Todos", "Solo los suyos", "Solo lee"] },
  { que: "Responder clientes", roles: [true, true, true, false] },
  { que: "Crear etiquetas", roles: [true, true, false, false] },
  { que: "Plantillas y difusiones", roles: [true, "Sí (se puede quitar)", "Sí (se puede quitar)", false] },
  { que: "Invitar y cambiar roles", roles: [true, false, false, false] },
  { que: "Conectar canales y pagar el plan", roles: [true, false, false, false] },
  { que: "Ver la auditoría", roles: [true, false, false, false] },
];
