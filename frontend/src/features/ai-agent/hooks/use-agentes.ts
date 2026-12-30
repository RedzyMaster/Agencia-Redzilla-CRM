"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSession } from "@/features/auth/store/session.store";
import { agentesService, type CambiosDeAgente } from "../api/agentes.service";

export function useAgentes() {
  const acc = useSession((s) => s.activeAccountId);
  return useQuery({ queryKey: ["ai", acc, "agentes"], queryFn: agentesService.list, enabled: !!acc });
}

export function useAccionesDeAgente() {
  const acc = useSession((s) => s.activeAccountId);
  const qc = useQueryClient();
  // Cambiar un agente también cambia el entrenamiento y la configuración del primero.
  const releer = () => qc.invalidateQueries({ queryKey: ["ai", acc] });
  const onError = (e: Error) => toast.error(e.message);
  return {
    crear: useMutation({ mutationFn: agentesService.create, onSuccess: releer, onError }),
    duplicar: useMutation({ mutationFn: agentesService.duplicate, onSuccess: releer, onError }),
    borrar: useMutation({ mutationFn: agentesService.remove, onSuccess: releer, onError }),
    guardar: useMutation({
      mutationFn: async (v: { id: string; cambios: CambiosDeAgente; channelIds?: string[] }) => {
        if (Object.keys(v.cambios).length) await agentesService.update(v.id, v.cambios);
        if (v.channelIds) await agentesService.setChannels(v.id, v.channelIds);
      },
      onSuccess: () => {
        toast.success("Agente guardado", { description: "Los cambios aplican desde el próximo mensaje." });
      },
      onError,
      // Aun si falla a medias, se vuelve a leer lo que quedó.
      onSettled: releer,
    }),
  };
}
