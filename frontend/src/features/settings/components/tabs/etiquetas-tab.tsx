"use client";

import { useState } from "react";
import { Pencil, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Badge, Card, Field, Input, Select } from "@/components/ui/primitives";
import { useTags } from "@/features/contacts/hooks/use-contacts";
import { puede } from "@/features/auth/permisos";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { EnEncabezado } from "@/features/shell/components/encabezado";
import { Cabecera } from "@/features/shell/components/piezas-cuenta";
import { cn } from "@/lib/utils";
import { useSettingsMutations } from "../../hooks/use-settings";
import { esDeFabrica, type Tag } from "../../api/settings.service";

const FILTROS = [
  { id: "todas", nombre: "Todas" },
  { id: "tuyas", nombre: "Tuyas" },
  { id: "sistema", nombre: "De Redzy" },
] as const;
const sinTildes = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const COLUMNAS = "md:grid md:grid-cols-[minmax(0,1.5fr)_8rem_7rem_6.5rem] md:items-center md:gap-3";

/** Cambiar el nombre o el color de una etiqueta. */
function EditarEtiqueta({ tag, onClose }: { tag: Tag; onClose: () => void }) {
  const { updateTag } = useSettingsMutations();
  const [name, setName] = useState(tag.name);
  const [color, setColor] = useState(tag.color);
  return (
    <Dialog
      open
      onOpenChange={(v) => (v ? undefined : onClose())}
      title="Editar etiqueta"
      footer={
        <>
          <Button variant="ghost" className="min-h-11" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" className="min-h-11" loading={updateTag.isPending} disabled={!name.trim()} onClick={() => updateTag.mutate({ id: tag.id, name: name.trim(), color }, { onSuccess: onClose })}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Nombre">
          <Input aria-label="Nombre de la etiqueta" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className="max-md:min-h-11 max-md:text-base" />
        </Field>
        <input type="color" aria-label="Color de la etiqueta" value={color} onChange={(e) => setColor(e.target.value)} className="h-11 w-14 rounded-lg border border-border" />
      </div>
    </Dialog>
  );
}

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
  const [delSistema, setDelSistema] = useState(false);
  const [editando, setEditando] = useState<Tag | null>(null);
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
          <div className="flex flex-wrap items-center gap-2 px-5 pt-5">
            <div role="group" aria-label="Tipo de etiqueta" className="flex gap-0.5 rounded-2xl bg-surface-2 p-1">
              {[false, true].map((sistema) => (
                <button key={String(sistema)} type="button" aria-pressed={delSistema === sistema} onClick={() => setDelSistema(sistema)} className={cn("min-h-11 cursor-pointer rounded-xl px-3 text-[13px] font-bold sm:min-h-9", delSistema === sistema ? "bg-surface text-foreground shadow-card" : "text-muted")}>
                  {sistema ? "Del sistema" : "De mi negocio"}
                </button>
              ))}
            </div>
            <Input aria-label="Nombre de la etiqueta nueva" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre" className="max-w-64 max-md:min-h-11 max-md:text-base" />
            <input type="color" aria-label="Color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-12 rounded-lg border border-border max-md:h-11" />
            <Select aria-label="Grupo" disabled={delSistema} value={category} onChange={(e) => setCategory(e.target.value)} className="w-40 max-md:min-h-11">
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
            <Button variant="primary" className="max-md:min-h-11" disabled={!name.trim()} onClick={() => createTag.mutate({ name: name.trim(), color, category, system: delSistema }, { onSuccess: () => setName("") })}>
              <Plus /> Agregar
            </Button>
          </div>
          <p className="px-5 pt-2 pb-5 text-[12.5px] text-muted">{delSistema ? "Redzy la pone sola al atender, y tu equipo también puede ponerla." : "La pone tu equipo a mano."}</p>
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
        {grupos.length ? (
          <div aria-hidden className={`hidden border-y border-border bg-surface-2/60 px-5 py-2.5 text-xs font-bold text-muted ${COLUMNAS}`}>
            <span>Etiqueta</span>
            <span>Grupo</span>
            <span>Contactos</span>
            <span />
          </div>
        ) : null}
        {grupos.map((grupo) => (
          <section key={grupo.id} aria-label={grupo.titulo}>
            <div className="border-b border-border bg-surface-2 px-5 py-1.5">
              <h3 className="text-xs font-extrabold">{grupo.titulo}</h3>
              {grupo.nota ? <p className="text-[12px] text-muted">{grupo.nota}</p> : null}
            </div>
            <ul>
              {grupo.lista.map((t) => (
                <li key={t.id} className={`flex flex-wrap items-center gap-3 border-b border-border px-5 py-2.5 hover:bg-surface-2/40 ${COLUMNAS}`}>
                  <span className="flex min-w-0 flex-1 basis-40 items-center gap-3">
                    {/* Las del sistema llevan las chispas, igual que en el chat. */}
                    {t.systemKey ? <Sparkles aria-hidden className="size-4 shrink-0" style={{ color: t.color }} /> : <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: t.color }} />}
                    <span className="min-w-0 text-sm font-semibold break-words">{t.name}</span>
                  </span>
                  <span>{t.category ? <Badge tone="neutral">{t.category}</Badge> : null}</span>
                  <span className="text-[13px] text-muted">{t.contactos === undefined ? "" : `${t.contactos} ${t.contactos === 1 ? "contacto" : "contactos"}`}</span>
                  <span className="ml-auto flex justify-end gap-1">
                    {!edita ? null : (
                      <>
                        <button type="button" onClick={() => setEditando(t)} className="grid size-11 cursor-pointer place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-foreground md:size-9" aria-label={`Editar ${t.name}`}>
                          <Pencil className="size-4" />
                        </button>
                        {esDeFabrica(t) ? (
                          <span className="size-11 md:size-9" />
                        ) : (
                          <button type="button" onClick={() => deleteTag.mutate(t.id)} className="grid size-11 cursor-pointer place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-danger md:size-9" aria-label={`Eliminar ${t.name}`}>
                            <Trash2 className="size-4" />
                          </button>
                        )}
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {editando ? <EditarEtiqueta tag={editando} onClose={() => setEditando(null)} /> : null}
      </Card>
    </div>
  );
}
