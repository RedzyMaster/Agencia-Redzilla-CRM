"use client";

import { useChannels } from "@/features/settings/hooks/use-settings";

/** Qué canales ve alguien: lista vacía = todos. Con un solo canal no hay nada que elegir. */
export function SelectorDeCanales({ value, onChange, permitidos, disabled }: { value: string[]; onChange: (ids: string[]) => void; permitidos?: string[]; disabled?: boolean }) {
  const { data } = useChannels();
  const canales = (data ?? []).filter((c) => !permitidos?.length || permitidos.includes(c.id));
  if (canales.length < 2) return null;
  const todos = !value.length;
  const marcados = todos ? canales.map((c) => c.id) : value;
  const cambiar = (id: string, si: boolean) => {
    const nueva = si ? [...marcados, id] : marcados.filter((x) => x !== id);
    // Sin ninguno no hay acceso que dar: se deja el último marcado. Marcarlos todos vuelve a «todos», también los que se conecten después.
    if (nueva.length) onChange(!permitidos?.length && canales.every((c) => nueva.includes(c.id)) ? [] : nueva);
  };
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1 text-[13px] font-semibold">Canales que puede ver</legend>
      <p className="mb-1 text-[13px] text-muted">{todos ? "Todos, también los que conectes después." : "Solo los chats de los marcados."}</p>
      {canales.map((c) => (
        <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
          <input type="checkbox" className="size-5 shrink-0 accent-[var(--color-brand)]" checked={marcados.includes(c.id)} onChange={(e) => cambiar(c.id, e.target.checked)} />
          <span className="min-w-0 break-words">
            {c.name}
            {c.displayIdentifier ? <span className="text-muted"> · {c.displayIdentifier}</span> : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
