"use client";

import { useState } from "react";
import { Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Input, Select } from "@/components/ui/primitives";
import { useTags } from "@/features/contacts/hooks/use-contacts";
import { puede } from "@/features/auth/permisos";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { EnEncabezado } from "@/features/shell/components/encabezado";
import { Cabecera } from "@/features/shell/components/piezas-cuenta";
import { cn } from "@/lib/utils";
import { useSettingsMutations } from "../../hooks/use-settings";
import { esDeFabrica } from "../../api/settings.service";

const FILTROS = [
  { id: "todas", nombre: "Todas" },
  { id: "tuyas", nombre: "Tuyas" },
  { id: "sistema", nombre: "De Redzy" },
] as const;
const sinTildes = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function TagsTab() {
  const { data } = useTags();
  const { createTag, deleteTag } = useSettingsMutations();
  // El servidor solo deja crear y borrar a propietario, administrador y gerente.
  const cuenta = useActiveAccount();
  const edita = puede(cuenta, "etiquetas", cuenta?.role === "OWNER" || cuenta?.role === "ADMIN" || cuenta?.role === "MANAGER");
  const [name, setName] = useState("");
  const [color, setColor] = useState("#3b82f6");
  const [category, setCategory] = useState("intención");
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["id"]>("todas");
  const [texto, setTexto] = useState("");
  const buscado = sinTildes(texto.trim());
  const todas = (data ?? []).filter((t) => !buscado || sinTildes(t.name).includes(buscado));
  // R1 · Las del sistema las pone sola la IA: van aparte para que se distingan de las del negocio.
  const grupos = [
    { id: "sistema", titulo: "Etiquetas del sistema", nota: "Las pone sola la IA al atender, y tu equipo también puede ponerlas.", lista: todas.filter((t) => !!t.systemKey) },
    { id: "tuyas", titulo: "Tus etiquetas", nota: null, lista: todas.filter((t) => !t.systemKey) },
  ].filter((g) => (filtro === "todas" || filtro === g.id) && g.lista.length);
  return (
    <div className="space-y-4">
      <EnEncabezado imagen="/redzy/informes/carpeta.webp">
        <h2 className="text-xl font-bold">Ordena tus clientes</h2>
        <p className="text-[13px] text-white/80">Redzy usa solo estos nombres, así los filtros y las difusiones hablan el mismo idioma.</p>
      </EnEncabezado>
      {edita ? (
        <Card>
          <Cabecera icono={<Plus />} titulo="Nueva etiqueta" detalle="Mira cómo quedará antes de guardarla." />
          <div className="flex flex-wrap items-center gap-2 p-5">
            <Input aria-label="Nombre de la etiqueta nueva" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre" className="max-w-64 max-md:min-h-11 max-md:text-base" />
            <input type="color" aria-label="Color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-12 rounded-lg border border-border max-md:h-11" />
            <Select aria-label="Grupo" value={category} onChange={(e) => setCategory(e.target.value)} className="w-40 max-md:min-h-11">
              {["servicio", "intención", "objeción", "origen", "ciudad"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
            {name.trim() ? (
              <span aria-hidden className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm font-semibold">
                <span className="size-3 shrink-0 rounded-full" style={{ background: color }} />
                <span className="min-w-0 break-words">{name.trim()}</span>
              </span>
            ) : null}
            <Button variant="primary" className="max-md:min-h-11" disabled={!name.trim()} onClick={() => createTag.mutate({ name: name.trim(), color, category }, { onSuccess: () => setName("") })}>
              <Plus /> Agregar
            </Button>
          </div>
        </Card>
      ) : null}
      <Card>
        <h2 className="sr-only">Catálogo de etiquetas</h2>
        <div className="flex flex-wrap items-center gap-2 p-5">
          <div role="group" aria-label="Qué etiquetas ver" className="flex flex-wrap gap-1.5">
            {FILTROS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filtro === f.id}
                onClick={() => setFiltro(f.id)}
                className={cn("min-h-11 rounded-full border px-4 text-[13px] font-semibold sm:min-h-9", filtro === f.id ? "border-transparent bg-foreground text-background" : "border-border bg-surface")}
              >
                {f.nombre}
              </button>
            ))}
          </div>
          <div className="relative min-w-0 flex-1 basis-56">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <Input type="search" aria-label="Buscar etiqueta" placeholder="Buscar etiqueta" value={texto} onChange={(e) => setTexto(e.target.value)} className="pl-9 max-md:min-h-11 max-md:text-base" />
          </div>
        </div>
        {data && !grupos.length ? <p className="px-5 pb-5 text-sm text-muted">{buscado ? "Ninguna etiqueta coincide con lo que buscas." : "Todavía no hay etiquetas aquí."}</p> : null}
        {grupos.map((grupo) => (
          <section key={grupo.id} aria-label={grupo.titulo} className="px-5 pb-5">
            <h3 className="text-sm font-semibold">{grupo.titulo}</h3>
            {grupo.nota ? <p className="text-[12.5px] text-muted">{grupo.nota}</p> : null}
            <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {grupo.lista.map((t) => (
                <li key={t.id} className="flex items-center gap-3 rounded-2xl border border-border px-3 py-3">
                  {/* Las del sistema llevan las chispas, igual que en el chat. */}
                  {t.systemKey ? <Sparkles aria-hidden className="size-4 shrink-0" style={{ color: t.color }} /> : <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: t.color }} />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold break-words">{t.name}</p>
                    <p className="text-[12px] text-muted">{[t.category, t.contactos === undefined ? null : `${t.contactos} ${t.contactos === 1 ? "contacto" : "contactos"}`].filter(Boolean).join(" · ")}</p>
                  </div>
                  {!edita || esDeFabrica(t) ? null : (
                    <button type="button" onClick={() => deleteTag.mutate(t.id)} className="grid shrink-0 place-items-center text-muted hover:text-danger max-md:size-11" aria-label={`Eliminar ${t.name}`}>
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </Card>
    </div>
  );
}
