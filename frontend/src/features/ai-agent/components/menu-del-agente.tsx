"use client";

import { useState } from "react";
import { Copy, MoreVertical, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger } from "@/components/ui/overlays";
import { useAccionesDeAgente } from "../hooks/use-agentes";
import { avisoDeBorrado } from "./estados-de-agente";

interface Props {
  agente: { id: string; name: string };
  /** Los canales que atiende, para decir cuáles se quedan sin agente al borrarlo. */
  canales: (string | undefined)[];
  unico: boolean;
  lleno: boolean;
  /** Con cambios sin guardar no se duplica: la copia saldría sin ellos. */
  antesDeDuplicar?: () => boolean;
  alDuplicar: (id: string) => void;
  alBorrar?: () => void;
}

/** Los tres puntos de un agente: duplicar y borrar, con su confirmación. */
export function MenuDelAgente({ agente, canales, unico, lleno, antesDeDuplicar, alDuplicar, alBorrar }: Props) {
  const { duplicar, borrar } = useAccionesDeAgente();
  const [confirmar, setConfirmar] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownTrigger asChild>
          <Button size="icon" variant="ghost" className="shrink-0" aria-label={`Opciones de ${agente.name}`} loading={duplicar.isPending}>
            <MoreVertical />
          </Button>
        </DropdownTrigger>
        <DropdownContent align="end">
          <DropdownItem disabled={lleno} onSelect={() => (antesDeDuplicar?.() ?? true) && duplicar.mutate(agente.id, { onSuccess: (a) => alDuplicar(a.id) })}>
            <Copy /> Duplicar
          </DropdownItem>
          <DropdownItem disabled={unico} onSelect={() => setConfirmar(true)}>
            <Trash2 /> Borrar agente
          </DropdownItem>
          {unico ? <p className="max-w-56 px-2.5 pb-2 text-xs text-muted">Es tu único agente: apágalo en vez de borrarlo.</p> : null}
        </DropdownContent>
      </DropdownMenu>
      <Dialog
        open={confirmar}
        onOpenChange={setConfirmar}
        title={`¿Borrar ${agente.name}?`}
        description={avisoDeBorrado(canales)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmar(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              loading={borrar.isPending}
              onClick={() =>
                void borrar.mutateAsync(agente.id).then(
                  () => {
                    setConfirmar(false);
                    alBorrar?.();
                  },
                  () => {},
                )
              }
            >
              Borrar
            </Button>
          </>
        }
      />
    </>
  );
}
