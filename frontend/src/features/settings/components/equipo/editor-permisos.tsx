"use client";

import { Switch } from "@/components/ui/primitives";
import { ALCANCES, GRUPOS_DE_PERMISOS, type PermisosPropios } from "@/features/auth/permisos";
import { cn } from "@/lib/utils";

const TOTAL = GRUPOS_DE_PERMISOS.reduce((n, g) => n + g.permisos.length, 0);

/** Qué chats ve y qué puede hacer una persona con rol Personalizado. */
export function EditorDePermisos({ value, onChange }: { value: PermisosPropios; onChange: (v: PermisosPropios) => void }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b className="text-sm">
          Puede {value.acciones.length} de {TOTAL} cosas
        </b>
        <span aria-hidden className="h-2 w-36 overflow-hidden rounded-full bg-surface-2">
          <span className="block h-full bg-brand" style={{ width: `${(value.acciones.length / TOTAL) * 100}%` }} />
        </span>
      </div>
      <div>
        <p className="mb-1.5 text-[13px] font-semibold">Qué chats y contactos ve</p>
        <div role="group" aria-label="Qué chats y contactos ve" className="flex flex-col gap-1 rounded-2xl bg-surface-2 p-1 sm:flex-row">
          {ALCANCES.map(([ve, nombre]) => (
            <button
              key={ve}
              type="button"
              aria-pressed={value.ve === ve}
              onClick={() => onChange({ ...value, ve })}
              className={cn("min-h-11 flex-1 cursor-pointer rounded-xl px-3 text-[13px] font-bold", value.ve === ve ? "bg-surface text-foreground shadow-card" : "text-muted")}
            >
              {nombre}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {GRUPOS_DE_PERMISOS.map((g) => (
          <fieldset key={g.titulo}>
            <legend className="text-[13px] font-bold text-muted">{g.titulo}</legend>
            {g.permisos.map(([permiso, nombre]) => (
              <div key={permiso} className="flex min-h-11 items-center justify-between gap-3 border-t border-border text-sm font-semibold">
                {nombre}
                <Switch
                  label={nombre}
                  checked={value.acciones.includes(permiso)}
                  onCheckedChange={(v) => onChange({ ...value, acciones: v ? [...value.acciones, permiso] : value.acciones.filter((p) => p !== permiso) })}
                />
              </div>
            ))}
          </fieldset>
        ))}
      </div>
    </div>
  );
}
