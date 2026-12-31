"use client";

import { useRef, useState } from "react";
import { FileText, Film, Image as ImageIcon, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Aviso, Field, Input, Select, Skeleton } from "@/components/ui/primitives";
import { useBiblioteca, useMiniaturaDeBiblioteca, useSubirABiblioteca } from "@/features/inbox/hooks/use-inbox";
import { nombreParaMostrar, type ArchivoDeBiblioteca } from "@/features/inbox/lib/biblioteca";
import { ARCHIVOS, revisarArchivo } from "@/features/inbox/lib/plantilla-borrador";
import { slotLabel } from "@/features/inbox/lib/plantillas";
import type { MessageTemplate } from "@/features/inbox/types";
import { cn } from "@/lib/utils";
import { columnasDelArchivo, NOMBRE_ARCHIVO, type Borrador, type OrigenEditable, type TipoDeOrigen } from "../lib/borrador";
import { Bloque } from "./piezas";

// «Columna del archivo» no está aquí: solo se ofrece cuando hay un archivo confirmado (ver `COLUMNA`).
const OPCIONES: { valor: TipoDeOrigen; texto: string }[] = [
  { valor: "FIELD:firstName", texto: "Nombre del contacto" },
  { valor: "FIELD:name", texto: "Nombre completo" },
  { valor: "TEXT", texto: "Texto fijo" },
];

const COLUMNA: { valor: TipoDeOrigen; texto: string } = { valor: "COLUMN", texto: "Columna del archivo" };
const SIN_ORIGEN: OrigenEditable = { tipo: "", reserva: "", texto: "", columna: "" };
const ICONO = { IMAGE: ImageIcon, VIDEO: Film, DOCUMENT: FileText } as const;

function Miniatura({ archivo }: { archivo: ArchivoDeBiblioteca }) {
  const Icono = ICONO[archivo.kind as keyof typeof ICONO] ?? FileText;
  const foto = useMiniaturaDeBiblioteca(archivo.id, archivo.kind === "IMAGE");
  if (archivo.kind === "IMAGE" && foto.data) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={foto.data} alt="" className="size-10 shrink-0 rounded-lg border border-border object-cover" />;
  }
  return (
    <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted">
      <Icono className="size-5" />
    </span>
  );
}

/** Elegir de la biblioteca (o subir uno nuevo, que queda guardado en ella) el archivo de la cabecera. Es el mismo para todos. */
function ElegirArchivo({ tipo, elegidoId, onElegir }: { tipo: "IMAGE" | "VIDEO" | "DOCUMENT"; elegidoId: string | null; onElegir: (id: string | null) => void }) {
  const biblioteca = useBiblioteca(true);
  const subir = useSubirABiblioteca();
  const entrada = useRef<HTMLInputElement>(null);
  const [errorDeArchivo, setErrorDeArchivo] = useState<string | null>(null);
  const nombre = NOMBRE_ARCHIVO[tipo];
  const plural = tipo === "IMAGE" ? "imágenes" : tipo === "VIDEO" ? "videos" : "documentos";
  const delTipo = (biblioteca.data ?? []).filter((a) => a.kind === tipo);

  return (
    <div className="space-y-2">
      <p className="text-[13px] font-medium">
        Esta plantilla lleva {tipo === "IMAGE" ? "una" : "un"} {nombre}. {tipo === "IMAGE" ? "Es la misma" : "Es el mismo"} para todos.
      </p>
      <p className="text-[12px] text-muted">Elige uno de tu biblioteca o sube uno nuevo. {ARCHIVOS[tipo].ayuda}.</p>
      {biblioteca.isPending ? (
        <div role="status" aria-label="Cargando la biblioteca"><Skeleton className="h-14 rounded-xl" /></div>
      ) : biblioteca.error ? (
        <Aviso action={<Button size="sm" variant="secondary" onClick={() => biblioteca.refetch()}>Reintentar</Button>}>No pudimos cargar tu biblioteca.</Aviso>
      ) : delTipo.length ? (
        <div role="group" aria-label="Archivos de la biblioteca" className="grid gap-2">
          {delTipo.map((a) => {
            const activo = a.id === elegidoId;
            return (
              <button
                key={a.id}
                type="button"
                aria-pressed={activo}
                onClick={() => onElegir(a.id)}
                className={cn("flex min-w-0 items-center gap-3 rounded-xl border p-2 text-left transition hover:bg-surface-2/60", activo ? "border-brand bg-brand-soft/40 ring-2 ring-brand/30" : "border-border")}
              >
                <Miniatura archivo={a} />
                <span className="min-w-0 text-[13px] font-medium break-all">{nombreParaMostrar(a)}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="rounded-xl bg-surface-2 px-4 py-4 text-center text-[13px] text-muted">No hay {plural} en tu biblioteca.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" size="sm" loading={subir.isPending} onClick={() => entrada.current?.click()}>
          <Upload /> Subir {tipo === "IMAGE" ? "una" : "un"} {nombre} nuev{tipo === "IMAGE" ? "a" : "o"}
        </Button>
        {elegidoId ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => onElegir(null)}>
            Quitar {tipo === "IMAGE" ? "la" : "el"} {nombre}
          </Button>
        ) : null}
        <input
          ref={entrada}
          type="file"
          aria-label="Subir un archivo nuevo"
          className="sr-only"
          accept={ARCHIVOS[tipo].tipos.join(",")}
          onChange={(e) => {
            const archivo = e.target.files?.[0];
            e.target.value = "";
            if (!archivo) return;
            const problema = revisarArchivo(tipo, archivo);
            setErrorDeArchivo(problema);
            if (problema) return;
            subir.mutate(archivo, { onSuccess: (guardado) => onElegir(guardado.id), onError: (err) => setErrorDeArchivo(err.message) });
          }}
        />
      </div>
      {errorDeArchivo ? (
        <p role="alert" className="text-[12px] text-danger">
          {errorDeArchivo}
        </p>
      ) : null}
    </div>
  );
}

/** La plantilla ya trae su archivo: se envía ese, salvo que se elija otro solo para esta difusión. */
function ArchivoDeLaPlantilla({ tipo, original, elegidoId, onElegir }: { tipo: "IMAGE" | "VIDEO" | "DOCUMENT"; original: string | null; elegidoId: string | null; onElegir: (id: string | null) => void }) {
  const [abierto, setAbierto] = useState(!!elegidoId);
  const nombre = NOMBRE_ARCHIVO[tipo];
  const femenino = tipo === "IMAGE";
  const Icono = ICONO[tipo];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface-2 p-3">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface text-muted">
          <Icono className="size-5" />
        </span>
        <p className="min-w-0 flex-1 text-[13px] break-words">
          {elegidoId ? `Vas a enviar ${femenino ? "otra" : "otro"} ${nombre} en lugar ${femenino ? "de la" : "del"} de la plantilla.` : `Se envía ${femenino ? "la" : "el"} ${nombre} de la plantilla${original ? `: ${original}` : ""}.`}
        </p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => {
            if (abierto) onElegir(null);
            setAbierto(!abierto);
          }}
        >
          {abierto ? (femenino ? "Usar la original" : "Usar el original") : `Cambiar ${nombre}`}
        </Button>
      </div>
      {abierto ? <ElegirArchivo tipo={tipo} elegidoId={elegidoId} onElegir={onElegir} /> : null}
    </div>
  );
}

interface BotonDeMeta {
  type?: string;
  text?: string;
  url?: string;
  phone_number?: string;
}

/** Los botones tal como vienen en la plantilla, con lo que hace cada uno. Sin el detalle de Meta, solo su texto. */
function botonesDe(t: MessageTemplate): { icono: string; texto: string; hace: string }[] {
  const partes = (t.components ?? []) as { type?: string; buttons?: BotonDeMeta[] }[];
  const detalle = partes.find((p) => p.type?.toUpperCase() === "BUTTONS")?.buttons ?? [];
  return t.structure.buttons.map((texto, i) => {
    const d = detalle.find((x) => x.text === texto) ?? detalle[i];
    if (d?.type === "QUICK_REPLY") return { icono: "↩", texto, hace: "Respuesta rápida · llega a tu bandeja" };
    if (d?.type === "URL") return { icono: "↗", texto, hace: `Abre un enlace${d.url ? ` · ${d.url}` : ""}` };
    if (d?.type === "PHONE_NUMBER") return { icono: "✆", texto, hace: `Llama${d.phone_number ? ` a ${d.phone_number}` : ""}` };
    return { icono: "▢", texto, hace: "Botón de la plantilla" };
  });
}

/** El texto aprobado, con cada dato variable marcado. */
function TextoConVariables({ texto }: { texto: string }) {
  return (
    <>
      {texto.split(/(\{\{[^{}]*\}\})/).map((p, i) =>
        p.startsWith("{{") ? (
          <mark key={i} className="rounded-md bg-brand-soft px-1.5 font-bold text-brand">
            {p}
          </mark>
        ) : (
          p
        ),
      )}
    </>
  );
}

const TITULO_DE_ARCHIVO = { IMAGE: "Imagen", VIDEO: "Video", DOCUMENT: "Documento" } as const;

/** Paso 2: A el archivo de la cabecera, B el texto aprobado, C de dónde sale cada variable y D los botones. */
export function PasoDatos({ plantilla, borrador, onCambio }: { plantilla: MessageTemplate; borrador: Borrador; onCambio: (cambios: Partial<Borrador>) => void }) {
  const { structure } = plantilla;
  const columnas = columnasDelArchivo(borrador);
  const botones = botonesDe(plantilla);
  const cambiar = (clave: string, cambios: Partial<OrigenEditable>) => onCambio({ origenes: { ...borrador.origenes, [clave]: { ...(borrador.origenes[clave] ?? SIN_ORIGEN), ...cambios } } });
  const media = structure.headerMedia;

  return (
    <div className="grid gap-3.5">
      <Bloque letra="A" titulo={media ? TITULO_DE_ARCHIVO[media] : "Encabezado"} aparte={media ? (structure.needsMedia ? "Obligatorio" : "Puedes cambiarlo") : "No lleva"}>
        {media && structure.needsMedia ? <ElegirArchivo tipo={media} elegidoId={borrador.archivoId} onElegir={(id) => onCambio({ archivoId: id })} /> : null}
        {media && !structure.needsMedia ? <ArchivoDeLaPlantilla key={plantilla.name} tipo={media} original={plantilla.media?.fileName ?? null} elegidoId={borrador.archivoId} onElegir={(id) => onCambio({ archivoId: id })} /> : null}
        {!media ? <p className="text-[13px] text-muted">Esta plantilla es solo texto: no tienes que subir nada.</p> : null}
      </Bloque>

      <Bloque letra="B" titulo="Texto" aparte="Aprobado por Meta, no se edita">
        <div data-testid="texto-aprobado" className="rounded-2xl bg-surface-2 p-3.5 text-[13.5px] leading-7 break-words whitespace-pre-wrap">
          {structure.header ? (
            <p className="font-semibold">
              <TextoConVariables texto={structure.header} />
            </p>
          ) : null}
          <p>
            <TextoConVariables texto={structure.body} />
          </p>
          {structure.footer ? <p className="text-[12px] text-muted">{structure.footer}</p> : null}
        </div>
      </Bloque>

      <Bloque letra="C" titulo="Variables" aparte={structure.slots.length ? `${structure.slots.length} por llenar` : "No pide datos"}>
        {!structure.slots.length ? <p className="text-[13px] text-muted">Esta plantilla no pide datos: sigue al siguiente paso.</p> : null}
        {structure.slots.map((slot) => {
          const guardado = borrador.origenes[slot.key] ?? SIN_ORIGEN;
          // Sin archivo confirmado una columna ya no existe: el hueco se ve como «sin elegir».
          const e = guardado.tipo === "COLUMN" && !columnas ? SIN_ORIGEN : guardado;
          const etiqueta = slotLabel(slot);
          return (
            <fieldset key={slot.key} className="mb-3 grid min-w-0 gap-2.5 rounded-2xl border border-border p-3 last:mb-0">
              <legend className="sr-only">{etiqueta}</legend>
              <p aria-hidden className="flex flex-wrap items-center gap-2 text-[13.5px] font-bold">
                <span className="rounded-md bg-brand-soft px-2.5 py-1 break-all text-brand">{`{{${slot.name}}}`}</span>
                {etiqueta}: ¿qué va aquí?
              </p>
              <div role="radiogroup" aria-label={`${etiqueta}: de dónde sale`} className="flex flex-wrap gap-2">
                {(columnas ? [...OPCIONES, COLUMNA] : OPCIONES).map((o) => (
                  <label key={o.valor} className={cn("flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border-[1.5px] px-3 text-[13px] font-medium", e.tipo === o.valor ? "border-brand bg-brand-soft/50 ring-2 ring-brand/20" : "border-border hover:border-brand/40")}>
                    <input type="radio" className="size-4 accent-[var(--brand)]" name={`origen-${slot.key}`} checked={e.tipo === o.valor} onChange={() => cambiar(slot.key, { tipo: o.valor })} />
                    {o.texto}
                  </label>
                ))}
              </div>
              {e.tipo === "COLUMN" && columnas ? (
                <Select aria-label={`${etiqueta}: columna del archivo`} value={columnas.includes(e.columna) ? e.columna : ""} onChange={(ev) => cambiar(slot.key, { columna: ev.target.value })}>
                  <option value="">Elige la columna</option>
                  {columnas.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              ) : null}
              {e.tipo === "COLUMN" && columnas ? (
                <Field label="Si la celda está vacía, usar" hint="Obligatorio. Por ejemplo: «cliente».">
                  <Input aria-label={`${etiqueta}: texto de respaldo`} value={e.reserva} maxLength={200} onChange={(ev) => cambiar(slot.key, { reserva: ev.target.value })} />
                </Field>
              ) : null}
              {e.tipo.startsWith("FIELD") ? (
                <Field label="Si está vacío, usar" hint="Obligatorio. Por ejemplo: «cliente».">
                  <Input aria-label={`${etiqueta}: texto de reserva`} value={e.reserva} maxLength={200} onChange={(ev) => cambiar(slot.key, { reserva: ev.target.value })} />
                </Field>
              ) : null}
              {e.tipo === "TEXT" ? (
                <Field label="Texto" hint="Es el mismo para todos.">
                  <Input aria-label={`${etiqueta}: texto fijo`} value={e.texto} maxLength={1000} onChange={(ev) => cambiar(slot.key, { texto: ev.target.value })} />
                </Field>
              ) : null}
            </fieldset>
          );
        })}
      </Bloque>

      <Bloque letra="D" titulo="Botones" aparte={botones.length ? `${botones.length} · vienen en la plantilla` : "No lleva"}>
        {botones.length ? (
          <ul aria-label="Botones de la plantilla" className="grid gap-2">
            {botones.map((b, i) => (
              <li key={i} className="flex items-center gap-3 rounded-2xl border border-border p-3">
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
                  {b.icono}
                </span>
                <span className="min-w-0">
                  <b className="block text-[13.5px] break-words">{b.texto}</b>
                  <span className="block text-[12px] break-all text-muted">{b.hace}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-muted">Esta plantilla no tiene botones.</p>
        )}
      </Bloque>
    </div>
  );
}
