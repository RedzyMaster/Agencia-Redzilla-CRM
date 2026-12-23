"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useSession } from "@/features/auth/store/session.store";
import { ayudaService } from "@/features/ayuda/api/ayuda.service";
import { useTour } from "../store/tour.store";

/**
 * Cierra el tour. Solo si llegó hasta el final (`terminado`) se anota que la persona lo hizo: saltarlo no cuenta.
 * Se anota cuando el servidor lo confirma; si no responde, se vuelve a intentar la próxima vez que lo termine.
 */
export function useCerrarTour() {
  const cerrar = useTour((s) => s.cerrar);
  const marcar = useSession((s) => s.marcarTourVisto);
  const yaVisto = useSession((s) => s.user?.tourVisto ?? false);
  const qc = useQueryClient();
  return useCallback(
    (terminado: boolean) => {
      cerrar();
      if (!terminado || yaVisto) return;
      void ayudaService
        .tourVisto()
        .then(() => {
          marcar();
          // «Conocer a Redzy» de primeros pasos se marca con esto.
          return qc.invalidateQueries({ queryKey: ["primeros-pasos"] });
        })
        .catch(() => undefined);
    },
    [cerrar, marcar, yaVisto, qc],
  );
}
