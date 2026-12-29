"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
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
      <ul className="grid gap-2 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-3">
        {data?.map((t) => (
          <li key={t.id} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2">
            <span className="size-3 rounded-full" style={{ background: t.color }} />
            <span className="flex-1 text-sm font-medium">{t.name}</span>
            <span className="text-[11px] text-muted">{t.category}</span>
            {esDeFabrica(t) ? null : (
              <button onClick={() => deleteTag.mutate(t.id)} className="text-muted hover:text-danger" aria-label={`Eliminar ${t.name}`}>
                <Trash2 className="size-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
