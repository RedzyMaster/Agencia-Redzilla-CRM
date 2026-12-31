"use client";

import { Check, ChevronDown } from "lucide-react";
import { DropdownContent, DropdownItem, DropdownMenu } from "@/components/ui/overlays";
import { cn } from "@/lib/utils";
import { DropdownMenu as Menu } from "radix-ui";
import type { EstadoAgente } from "../api/agentes.service";
import { ESTADOS } from "./estados-de-agente";

/** El estado en un desplegable: cada opción con su símbolo y lo que significa. */
export function EstadoDelAgente({ valor, opciones, onChange, disabled }: { valor: EstadoAgente; opciones: EstadoAgente[]; onChange: (e: EstadoAgente) => void; disabled?: boolean }) {
  const actual = ESTADOS[valor];
  return (
    <DropdownMenu>
      <Menu.Trigger asChild disabled={disabled}>
        <button type="button" aria-label={`Estado del agente: ${actual.etiqueta}`} className="flex min-h-11 w-full max-w-sm items-center gap-3 rounded-lg border border-border-input bg-surface px-3 py-2 text-left hover:bg-surface-2 disabled:opacity-60">
          <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", actual.tono)}>
            <actual.icono className="size-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-muted">Estado</span>
            <span className="block text-sm font-semibold">{actual.etiqueta}</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden />
        </button>
      </Menu.Trigger>
      <DropdownContent align="start" className="w-[min(24rem,calc(100vw-2rem))]">
        {opciones.map((e) => {
          const o = ESTADOS[e];
          return (
            <DropdownItem key={e} onSelect={() => onChange(e)} className="h-auto items-start gap-3 py-2 whitespace-normal [&_svg]:text-current">
              <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", o.tono)}>
                <o.icono className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{o.etiqueta}</span>
                <span className="block text-[13px] text-muted">{o.que}</span>
              </span>
              {e === valor ? <Check className="mt-1 size-4 shrink-0 text-brand" aria-label="Elegido" /> : null}
            </DropdownItem>
          );
        })}
      </DropdownContent>
    </DropdownMenu>
  );
}
