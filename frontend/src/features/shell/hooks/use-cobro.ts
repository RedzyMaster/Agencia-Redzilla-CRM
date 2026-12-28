"use client";

import { useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSession } from "@/features/auth/store/session.store";
import { billingService, type PagoDeSuscripcion } from "../api/billing.service";

/** Cada cuánto se vuelve a pedir el cobro con la app abierta: el total y los días de gracia cambian con el día. */
export const REFRESCAR_COBRO_MS = 10 * 60_000;

const DIA_MS = 86_400_000;
const DESFASE_COLOMBIA_MS = 5 * 3_600_000; // Colombia = UTC-5 todo el año
/** Margen tras la medianoche, para que el servidor ya esté contando el día nuevo cuando se le pregunta. */
export const MARGEN_CAMBIO_DE_DIA_MS = 5_000;

/** Cuánto falta para que cambie el día en Colombia (más el margen). Solo decide CUÁNDO volver a preguntar: el cobro lo calcula el servidor. */
export function msHastaElCambioDeDia(ahora = Date.now()): number {
  return DIA_MS - ((ahora - DESFASE_COLOMBIA_MS) % DIA_MS) + MARGEN_CAMBIO_DE_DIA_MS;
}

/**
 * Precio, comprobantes y lo que se cobraría hoy. Se vuelve a pedir al regresar a la pestaña, cada 10 minutos y justo al cambiar el
 * día en Colombia: así el total del botón y el aviso de gracia no se quedan con el dato de ayer en una app que nadie recargó.
 */
export function useResumenDeCobro() {
  const acc = useSession((s) => s.activeAccountId);
  const consulta = useQuery({ queryKey: ["billing", acc, "resumen"], queryFn: billingService.resumen, enabled: !!acc, refetchOnWindowFocus: "always", refetchInterval: REFRESCAR_COBRO_MS });
  const { refetch } = consulta;
  useEffect(() => {
    if (!acc) return;
    let reloj: ReturnType<typeof setTimeout>;
    const programar = () => {
      reloj = setTimeout(() => {
        // Varias partes de la pantalla usan este dato: si otra ya lo está pidiendo, no se pide dos veces.
        void refetch({ cancelRefetch: false });
        programar();
      }, msHastaElCambioDeDia());
    };
    programar();
    return () => clearTimeout(reloj);
  }, [acc, refetch]);
  return consulta;
}

/** A5 · Uso de cada límite del plan de la cuenta (números, personas y contactos activos). */
export function useUsoDelPlan() {
  const acc = useSession((s) => s.activeAccountId);
  return useQuery({ queryKey: ["billing", acc, "limites"], queryFn: billingService.limites, enabled: !!acc });
}

/** Cada cuántos milisegundos se pregunta si Bold ya confirmó el pago, y hasta cuándo se insiste. */
export const CADA_MS = 2_000;
export const HASTA_MS = 90_000;

/**
 * El pago al que vuelve la persona desde Bold. Se pregunta cada 2 s hasta que el aviso firmado de Bold lo confirme o lo rechace:
 * la vuelta del navegador solo muestra el estado, nunca activa la cuenta.
 */
export function usePagoDeVuelta(id: string | null) {
  const acc = useSession((s) => s.activeAccountId);
  return useQuery<PagoDeSuscripcion>({
    queryKey: ["billing", acc, "pago", id],
    queryFn: () => billingService.pago(id!),
    enabled: !!acc && !!id,
    refetchInterval: (q) => (q.state.data && q.state.data.status !== "PENDING" ? false : CADA_MS),
    retry: false,
  });
}

/** «Pagar»: pide el pago a Bold y lleva a la persona a su página. */
export function usePagar() {
  return useMutation({
    mutationFn: billingService.pagar,
    onSuccess: ({ url }) => window.location.assign(url),
  });
}
