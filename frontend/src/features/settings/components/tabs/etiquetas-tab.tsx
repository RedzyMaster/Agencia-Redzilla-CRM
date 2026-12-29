"use client";

import { useState } from "react";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Input, Select } from "@/components/ui/primitives";
import { useTags } from "@/features/contacts/hooks/use-contacts";
import { useSettingsMutations } from "../../hooks/use-settings";
import { esDeFabrica } from "../../api/settings.service";

export function TagsTab() {
  const { data } = useTags();
  const { createTag, deleteTag } = useSettingsMutations();
  const [name, setName] = useState("");
  const [color, setColor] = useState("#3b82f6");
  const [category, setCategory] = useState("intención");
  return (
    <Card>
      <CardHeader title="Catálogo de etiquetas" description="Catálogo cerrado: Redzy solo usa estos nombres, así filtros, reparto y difusiones hablan el mismo idioma." />
      <div className="flex flex-wrap gap-2 p-5">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre" className="max-w-56" />
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 max-md:h-11 w-12 rounded-lg border border-border" />
        <Select value={category} onChange={(e) => setCategory(e.target.value)} className="w-40">
          {["servicio", "intención", "objeción", "origen", "ciudad"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        <Button variant="primary" disabled={!name} onClick={() => createTag.mutate({ name, color, category }, { onSuccess: () => setName("") })}>
          <Plus /> Agregar
        </Button>
      </div>
      {/* R1 · Las del sistema las pone sola la IA: van aparte para que se distingan de las del negocio. */}
      {[
        { titulo: "Etiquetas del sistema", nota: "Las pone sola la IA al atender, y tu equipo también puede ponerlas.", lista: (data ?? []).filter((t) => !!t.systemKey) },
        { titulo: "Tus etiquetas", nota: null, lista: (data ?? []).filter((t) => !t.systemKey) },
      ].map((grupo) =>
        grupo.lista.length ? (
          <section key={grupo.titulo} aria-label={grupo.titulo} className="px-5 pb-5">
            <h3 className="text-sm font-semibold">{grupo.titulo}</h3>
            {grupo.nota ? <p className="text-[12.5px] text-muted">{grupo.nota}</p> : null}
            <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {grupo.lista.map((t) => (
                <li key={t.id} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2">
                  {/* Las del sistema llevan las chispas, igual que en el chat. */}
                  {t.systemKey ? <Sparkles aria-hidden className="size-4 shrink-0" style={{ color: t.color }} /> : <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: t.color }} />}
                  <span className="min-w-0 flex-1 text-sm font-medium break-words">{t.name}</span>
                  <span className="text-[11px] text-muted">{t.category}</span>
                  {esDeFabrica(t) ? null : (
                    <button onClick={() => deleteTag.mutate(t.id)} className="grid place-items-center text-muted hover:text-danger max-md:size-11" aria-label={`Eliminar ${t.name}`}>
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </Card>
  );
}
