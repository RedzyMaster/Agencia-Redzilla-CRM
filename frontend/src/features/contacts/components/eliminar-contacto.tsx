"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { useContactMutations } from "../hooks/use-contacts";

/** «Eliminar contacto» de la ficha: pide confirmar, porque se lleva sus chats y no se puede deshacer. */
export function EliminarContacto({ personId, nombre, onEliminado }: { personId: string; nombre: string | null; onEliminado?: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const { removeMany } = useContactMutations(personId);
  return (
    <>
      <Button variant="ghost" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setAbierto(true)}>
        <Trash2 /> Eliminar contacto
      </Button>
      <Dialog
        open={abierto}
        onOpenChange={(v) => !removeMany.isPending && setAbierto(v)}
        title={`¿Eliminar a ${nombre ?? "este contacto"}?`}
        description="Se elimina de verdad, con sus chats, mensajes, oportunidades, tareas, etiquetas y notas, para todo el equipo. No se puede deshacer. Si solo quieres limpiar el chat y conservar el contacto, usa «Vaciar chat» en la bandeja."
        footer={
          <>
            <Button variant="ghost" disabled={removeMany.isPending} onClick={() => setAbierto(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              loading={removeMany.isPending}
              onClick={() =>
                removeMany.mutate([personId], {
                  onSuccess: () => {
                    setAbierto(false);
                    onEliminado?.();
                  },
                })
              }
            >
              Eliminar definitivamente
            </Button>
          </>
        }
      />
    </>
  );
}
