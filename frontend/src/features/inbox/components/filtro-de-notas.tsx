"use client";

import { Check, ChevronDown, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover } from "@/components/ui/overlays";
import { useVista } from "@/features/shell/store/vista.store";
import { cn } from "@/lib/utils";

function Casilla({ marcada, alCambiar, texto }: { marcada: boolean; alCambiar: (v: boolean) => void; texto: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={marcada} onClick={() => alCambiar(!marcada)} className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-surface-2">
      <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center rounded-md border-2 transition", marcada ? "border-brand bg-brand text-white" : "border-foreground/50 bg-surface-2")}>
        {marcada ? <Check className="size-3.5" strokeWidth={3} /> : null}
      </span>
      {texto}
    </button>
  );
}

/**
 * «Ocultar notas», a la izquierda de «Plantillas» en la barra de la caja de respuesta: despliega dos casillas que se pueden
 * marcar a la vez, una para las notas de los asesores y otra para las del sistema. Solo cambia lo que se ve en el chat; nada
 * se borra. Se recuerda en este navegador.
 */
export function OcultarNotas() {
  const verNotas = useVista((s) => s.verNotas);
  const verSistema = useVista((s) => s.verNotasDelSistema);
  const setVerNotas = useVista((s) => s.setVerNotas);
  const setVerSistema = useVista((s) => s.setVerNotasDelSistema);
  return (
    <Popover
      align="end"
      side="top"
      label="Notas que se ocultan en el chat"
      className="w-64 p-1.5"
      trigger={
        <Button size="sm" variant="ghost" aria-label="Ocultar Notas">
          <EyeOff /> <span className="hidden sm:inline">Ocultar Notas</span>
          <ChevronDown className="hidden size-3.5 text-muted sm:block" />
        </Button>
      }
    >
      <div role="group" aria-label="Notas que se ocultan en el chat" className="space-y-0.5">
        <Casilla marcada={!verNotas} alCambiar={(oculta) => setVerNotas(!oculta)} texto="Ocultar Notas de asesores" />
        <Casilla marcada={!verSistema} alCambiar={(oculta) => setVerSistema(!oculta)} texto="Ocultar Notas del sistema" />
      </div>
    </Popover>
  );
}
