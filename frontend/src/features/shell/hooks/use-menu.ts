"use client";

import { useMemo } from "react";
import { puede } from "@/features/auth/permisos";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { useBroadcastsAccess } from "@/features/broadcasts";
import { useInboxCounts } from "@/features/inbox/hooks/use-inbox";
import { useTaskCounts } from "@/features/tasks";
import { ajustesDePersonalizado, AJUSTES_NAV, contadoresDelMenu, entradasVisibles, gruposVisibles } from "../navigation";

/**
 * Todo lo que necesitan la barra lateral y la barra de abajo del celular, calculado una sola vez y solo cuando cambia
 * algo (cargo, permiso o contadores): los bloques visibles, Ajustes y los números de los globitos.
 */
export function useMenu() {
  const account = useActiveAccount();
  const role = account?.role;
  const { data: conteoBandeja } = useInboxCounts();
  const { data: conteoTareas } = useTaskCounts();
  const difusiones = useBroadcastsAccess().canSend;
  const basico = account?.basico;
  const redzy = puede(account, "bot", true);
  const conAjustes = ajustesDePersonalizado(account?.permisos).length > 0;
  const grupos = useMemo(() => gruposVisibles(role, { difusiones, basico, redzy }), [role, difusiones, basico, redzy]);
  const ajustes = useMemo(() => (conAjustes ? AJUSTES_NAV : entradasVisibles([AJUSTES_NAV], role, { difusiones })[0]), [role, difusiones, conAjustes]);
  const badges = useMemo(() => contadoresDelMenu(role, conteoBandeja, conteoTareas), [role, conteoBandeja, conteoTareas]);
  return { account, role, difusiones, grupos, ajustes, badges };
}
