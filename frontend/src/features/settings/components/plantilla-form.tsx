"use client";

import { useActiveAccount } from "@/features/auth/store/session.store";
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Eye, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { VistaPlantilla } from "@/features/inbox/components/vista-plantilla";
import { useTemplateMutations } from "@/features/inbox/hooks/use-inbox";
import {
  ARCHIVOS,
  IDIOMAS,
  LIMITES,
  borradorVacio,
  conEjemplos,
  datosDelCuerpo,
  desdePlantilla,
  normalizarNombre,
  paraEnviar,
  revisarArchivo,
  revisarCampos,
  siguienteDato,
  type Borrador,
  type BotonBorrador,
  type CampoBorrador,
  type ErrorDeCampo,
  type TipoEncabezado,
} from "@/features/inbox/lib/plantilla-borrador";
import type { MessageTemplate, TemplateManagement } from "@/features/inbox/types";
import { Bloque, Elegir, RedzyDeDifusion } from "@/features/broadcasts/components/piezas";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Con plantilla: editar. Sin ella: crear. */
  template?: MessageTemplate | null;
  accounts: TemplateManagement["accounts"];
  /** Con qué categoría y tipo empieza una plantilla nueva. */
  inicial?: Partial<Pick<Borrador, "category" | "headerType">>;
}

/** Crear una plantilla o editar una que ya existe, con la vista previa de lo que verá el cliente. */
export function PlantillaForm({ open, onOpenChange, template, accounts, inicial }: Props) {
  const [estado, setEstado] = useState<EstadoDelFormulario>("limpio");
  const [preguntando, setPreguntando] = useState(false);
  const cerrar = () => {
    setEstado("limpio");
    setPreguntando(false);
    onOpenChange(false);
  };
  // Con algo escrito no se cierra sin preguntar: un toque fuera o la tecla Escape no deben borrar el trabajo.
  // Mientras se guarda no se cierra: la respuesta de Meta está por llegar y su aviso se perdería.
  const intentarCerrar = () => (estado === "guardando" ? undefined : estado === "sucio" ? setPreguntando(true) : cerrar());
  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => (v ? onOpenChange(true) : intentarCerrar())}
        title={template ? "Editar plantilla" : "Nueva plantilla"}
        description={template ? "Al guardar, Meta la revisa otra vez antes de que se pueda enviar." : "Meta la revisa antes de que se pueda enviar. Suele tardar unos minutos."}
        className="max-w-2xl lg:max-w-4xl"
      >
        {/* El contenido se desmonta al cerrar: cada apertura empieza de cero. */}
        <Formulario template={template ?? null} accounts={accounts} inicial={inicial} alTerminar={cerrar} alCancelar={intentarCerrar} alCambiar={setEstado} />
      </Dialog>
      <Dialog
        open={open && preguntando}
        onOpenChange={(v) => (v ? undefined : setPreguntando(false))}
        title="Descartar cambios"
        description="Lo que escribiste en esta plantilla se perderá."
        footer={
          <>
            <Button variant="ghost" onClick={() => setPreguntando(false)}>
              Seguir editando
            </Button>
            <Button variant="danger" onClick={cerrar}>
              Descartar
            </Button>
          </>
        }
      />
    </>
  );
}

type EstadoDelFormulario = "limpio" | "sucio" | "guardando";

const CATEGORIAS = [
  { valor: "MARKETING", dibujo: "📣", nombre: "Marketing", detalle: "Promociones y novedades" },
  { valor: "UTILITY", dibujo: "🧾", nombre: "Utilidad", detalle: "Avisos. Sin promociones" },
] as const;

/** «Solo texto» puede llevar además un título corto: por eso cubre los encabezados NONE y TEXT. */
const TIPOS: { valor: TipoEncabezado; dibujo: string; nombre: string }[] = [
  { valor: "NONE", dibujo: "💬", nombre: "Solo texto" },
  { valor: "IMAGE", dibujo: "🖼️", nombre: "Con imagen" },
  { valor: "VIDEO", dibujo: "🎬", nombre: "Con video" },
  { valor: "DOCUMENT", dibujo: "📄", nombre: "Con documento" },
];

const BOTON_NUEVO: Record<BotonBorrador["type"], BotonBorrador> = {
  QUICK_REPLY: { type: "QUICK_REPLY", text: "" },
  URL: { type: "URL", text: "", url: "https://" },
  PHONE_NUMBER: { type: "PHONE_NUMBER", text: "", phone: "+57" },
};
const BOTON_NOMBRE: Record<BotonBorrador["type"], string> = { QUICK_REPLY: "Respuesta rápida", URL: "Enlace", PHONE_NUMBER: "Llamada" };

function Contador({ valor, max }: { valor: number; max: number }) {
  return <span className={valor > max ? "text-danger" : "text-muted"}>{valor}/{max}</span>;
}

function Formulario({ template, accounts, inicial, alTerminar, alCancelar, alCambiar }: { template: MessageTemplate | null; accounts: Props["accounts"]; inicial: Props["inicial"]; alTerminar: () => void; alCancelar: () => void; alCambiar: (estado: EstadoDelFormulario) => void }) {
  const uid = useId();
  const editando = Boolean(template);
  const [b, setB] = useState<Borrador>(() => (template ? desdePlantilla(template) : { ...borradorVacio(), ...inicial }));
  const [wabaId, setWabaId] = useState(template?.wabaId ?? accounts[0]?.wabaId ?? "");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [intentado, setIntentado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const cuerpo = useRef<HTMLTextAreaElement>(null);
  const formulario = useRef<HTMLFormElement>(null);
  const vistaPrevia = useRef<HTMLElement>(null);
  const { crear, editar } = useTemplateMutations();
  const basico = useActiveAccount()?.basico;
  const guardando = crear.isPending || editar.isPending;

  const cambiar = (cambios: Partial<Borrador>) => setB((actual) => ({ ...actual, ...cambios }));
  const llevaArchivo = b.headerType === "IMAGE" || b.headerType === "VIDEO" || b.headerType === "DOCUMENT";
  // La copia guardada sirve mientras el encabezado siga siendo del mismo tipo.
  const guardado = template?.media && template.media.kind === b.headerType ? template.media : null;
  const errorDeArchivo = archivo && llevaArchivo ? revisarArchivo(b.headerType as "IMAGE", archivo) : null;
  const campos = useMemo(() => {
    const lista: ErrorDeCampo[] = revisarCampos(b, { nuevo: !editando, tieneArchivo: Boolean(archivo || guardado) });
    if (!editando && !wabaId) lista.unshift({ campo: "wabaId", texto: "Elige la cuenta de WhatsApp" });
    if (errorDeArchivo) lista.push({ campo: "file", texto: errorDeArchivo });
    return lista;
  }, [b, editando, archivo, guardado, wabaId, errorDeArchivo]);
  const errores = campos.map((c) => c.texto);
  // El aviso de cada campo sale después del primer intento, junto a él, y el campo queda marcado.
  const falloDe = (campo: CampoBorrador) => (intentado ? campos.find((c) => c.campo === campo)?.texto : undefined);
  const marca = (campo: CampoBorrador) => (falloDe(campo) ? { "aria-invalid": true, "aria-describedby": `${uid}-${campo}` } : {});
  const aviso = (campo: CampoBorrador) =>
    falloDe(campo) ? (
      <p id={`${uid}-${campo}`} className="mt-1 text-[12px] text-danger">
        {falloDe(campo)}
      </p>
    ) : null;

  // Hay algo que perder si lo escrito ya no es lo que había al abrir.
  const [alAbrir] = useState(() => JSON.stringify([b, wabaId]));
  const sucio = archivo !== null || JSON.stringify([b, wabaId]) !== alAbrir;
  // Antes de pintar: así la tecla Escape que viene justo después ya encuentra el estado al día.
  useLayoutEffect(() => alCambiar(guardando ? "guardando" : sucio ? "sucio" : "limpio"), [guardando, sucio, alCambiar]);

  const datos = datosDelCuerpo(b.body);
  const aprobada = template?.status === "APPROVED";

  const teniaFijo = Boolean(template?.media) && !template?.structure.needsMedia;
  // Lo escrito, armado como una plantilla, para verlo con el mismo componente que usa la Bandeja.
  const vista: MessageTemplate = {
    id: template?.id ?? "",
    name: b.name,
    language: b.language,
    category: b.category,
    body: b.body,
    status: "PENDING",
    wabaId,
    media: guardado,
    structure: {
      header: b.headerType === "TEXT" && b.headerText.trim() ? conEjemplos(b.headerText, [b.headerExample]) : undefined,
      headerMedia: llevaArchivo ? (b.headerType as "IMAGE") : undefined,
      body: b.body.trim() ? conEjemplos(b.body, b.examples) : "",
      footer: b.footer.trim() || undefined,
      buttons: b.buttons.map((x) => x.text.trim()).filter(Boolean),
      slots: [],
    },
  };

  function agregarDato() {
    const dato = siguienteDato(b.body);
    const campo = cuerpo.current;
    const pos = campo?.selectionStart ?? b.body.length;
    cambiar({ body: b.body.slice(0, pos) + dato + b.body.slice(pos) });
    requestAnimationFrame(() => {
      campo?.focus();
      campo?.setSelectionRange(pos + dato.length, pos + dato.length);
    });
  }

  const cambiarBoton = (i: number, cambios: Partial<BotonBorrador>) => cambiar({ buttons: b.buttons.map((x, j) => (j === i ? ({ ...x, ...cambios } as BotonBorrador) : x)) });

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setIntentado(true);
    setFallo(null);
    if (errores.length) {
      // El foco va al primer campo con problema (ya marcado al terminar este clic).
      requestAnimationFrame(() => formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (guardando) return;
    const alFallar = (error: Error) => setFallo(error.message);
    const adjunto = llevaArchivo ? archivo : null;
    if (template) {
      editar.mutate({ id: template.id, datos: paraEnviar(b), archivo: adjunto }, { onSuccess: () => (toast.success("Cambios enviados a revisión de Meta"), alTerminar()), onError: alFallar });
    } else {
      crear.mutate(
        { datos: { wabaId, name: b.name.replace(/_+$/, ""), language: b.language, ...paraEnviar(b) }, archivo: adjunto },
        { onSuccess: () => (toast.success("Plantilla enviada a revisión de Meta"), alTerminar()), onError: alFallar },
      );
    }
  }

  if (!editando && !accounts.length) {
    return <p className="text-sm text-muted">Para crear plantillas hace falta un número real de WhatsApp conectado, con su ID de la cuenta de mensajes. Los números simulados usan las plantillas de ejemplo.</p>;
  }

  return (
    <form ref={formulario} className="grid gap-x-6 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]" onSubmit={enviar} noValidate>
      <div className="min-w-0 space-y-4">
      <Button type="button" size="sm" variant="secondary" className="lg:hidden" onClick={() => vistaPrevia.current?.scrollIntoView({ block: "center" })}>
        <Eye /> Ver vista previa
      </Button>
      <Bloque letra="A" titulo="Nombre">
      {!editando && accounts.length > 1 ? (
        <Field label="Cuenta de WhatsApp" className="mb-3">
          <Select aria-label="Cuenta de WhatsApp" value={wabaId} onChange={(e) => setWabaId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.wabaId} value={a.wabaId}>
                {a.channels.join(", ")}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre" hint={editando ? "No se puede cambiar" : "Minúsculas, números y guion bajo"}>
          <Input aria-label="Nombre" {...marca("name")} value={b.name} disabled={editando} maxLength={200} placeholder="pedido_enviado" onChange={(e) => cambiar({ name: normalizarNombre(e.target.value) })} />
          {aviso("name")}
        </Field>
        <Field label="Idioma">
          <Select aria-label="Idioma" value={b.language} disabled={editando} onChange={(e) => cambiar({ language: e.target.value })}>
            {/* Una plantilla traída de Meta puede estar en un idioma que no ofrecemos al crear. */}
            {(IDIOMAS.some((i) => i.code === b.language) ? IDIOMAS : [...IDIOMAS, { code: b.language, label: b.language }]).map((i) => (
              <option key={i.code} value={i.code}>
                {i.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      </Bloque>

      <Bloque letra="B" titulo="Categoría" aparte={aprobada ? "Meta no deja cambiarla en una aprobada" : undefined}>
        <div role="group" aria-label="Categoría" className="grid gap-2.5 sm:grid-cols-2">
          {CATEGORIAS.map((c) => (
            <Elegir key={c.valor} activa={b.category === c.valor} dibujo={c.dibujo} nombre={c.nombre} detalle={c.detalle} disabled={aprobada} onClick={() => cambiar({ category: c.valor })} />
          ))}
        </div>
      </Bloque>

      <Bloque letra="C" titulo="Tipo">
        <div role="group" aria-label="Tipo" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TIPOS.map((t) => {
            const activa = t.valor === "NONE" ? !llevaArchivo : b.headerType === t.valor;
            return <Elegir key={t.valor} activa={activa} dibujo={t.dibujo} nombre={t.nombre} onClick={() => !activa && (cambiar({ headerType: t.valor }), setArchivo(null))} />;
          })}
        </div>
      {!llevaArchivo ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Título (opcional)" hint={<Contador valor={b.headerText.trim().length} max={LIMITES.encabezado} />}>
            <Input aria-label="Texto del encabezado" {...marca("header")} value={b.headerType === "TEXT" ? b.headerText : ""} onChange={(e) => cambiar({ headerText: e.target.value, headerType: e.target.value ? "TEXT" : "NONE" })} placeholder="Pedido {{1}}" />
            {aviso("header")}
          </Field>
          {b.headerType === "TEXT" && b.headerText.includes("{{") ? (
            <Field label="Ejemplo del dato del título">
              <Input aria-label="Ejemplo del dato del encabezado" {...marca("headerExample")} value={b.headerExample} maxLength={60} onChange={(e) => cambiar({ headerExample: e.target.value })} placeholder="A-123" />
              {aviso("headerExample")}
            </Field>
          ) : null}
        </div>
      ) : null}
      {llevaArchivo ? (
        <div className="mt-3">
          <label className="flex cursor-pointer flex-wrap items-center gap-2 rounded-xl border border-dashed border-border px-3 py-2.5 text-[13px] hover:bg-surface-2/60">
            <Upload className="size-4 shrink-0" />
            <span className="font-medium">{archivo || guardado ? "Cambiar archivo" : "Subir archivo"}</span>
            <span className="text-muted">{ARCHIVOS[b.headerType as "IMAGE"].ayuda}</span>
            <input
              type="file"
              aria-label="Archivo del encabezado"
              {...(errorDeArchivo ? {} : marca("file"))}
              className="sr-only"
              accept={ARCHIVOS[b.headerType as "IMAGE"].tipos.join(",")}
              onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
            />
          </label>
          <p className="mt-1 text-[12px] break-all text-muted">
            {archivo ? `Elegido: ${archivo.name}` : guardado ? `Guardado: ${guardado.fileName}` : "Meta pide un archivo de muestra para revisar la plantilla."}
          </p>
          <fieldset className="mt-2 space-y-1.5 text-[13px]">
            <legend className="font-medium">Al enviar esta plantilla</legend>
            <label className="flex cursor-pointer items-start gap-2">
              <input type="radio" name="archivo-al-enviar" className="mt-1" checked={!b.fijo} onChange={() => cambiar({ fijo: false })} />
              <span>
                Elegir el archivo en cada envío
                <span className="block text-[12px] text-muted">Quien la envía sube el archivo de ese momento. No necesita nueva aprobación.</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2">
              <input type="radio" name="archivo-al-enviar" className="mt-1" checked={b.fijo} onChange={() => cambiar({ fijo: true })} />
              <span>
                Enviar siempre este archivo
                <span className="block text-[12px] text-muted">Queda fijo. Aun así, quien envía puede cambiarlo solo para un envío.</span>
              </span>
            </label>
          </fieldset>
          {teniaFijo && !b.fijo ? (
            <p role="status" className="mt-2 rounded-xl bg-warning/10 px-3 py-2 text-[12px] text-warning">
              Al guardar se quita el archivo fijo. {basico ? "Los mensajes programados" : "Las automatizaciones y los recordatorios"} que usen esta plantilla dejarán de enviarla.
            </p>
          ) : null}
          {errorDeArchivo ? <p role="alert" className="mt-1 text-[12px] text-danger">{errorDeArchivo}</p> : aviso("file")}
        </div>
      ) : null}

      </Bloque>

      <Bloque letra="D" titulo="Texto" aparte="Hasta 1.024 letras">
      <Field
        label="Mensaje"
        hint={
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span>Usa «Agregar variable» donde va algo que cambia, como el nombre.</span>
            <Contador valor={b.body.trim().length} max={LIMITES.cuerpo} />
          </span>
        }
      >
        <Textarea ref={cuerpo} aria-label="Mensaje" {...marca("body")} rows={5} value={b.body} onChange={(e) => cambiar({ body: e.target.value })} placeholder="Hola {{1}}, tu pedido ya va en camino." />
        {aviso("body")}
      </Field>
      <Button type="button" size="sm" variant="secondary" onClick={agregarDato}>
        <Plus /> Agregar variable {siguienteDato(b.body)}
      </Button>
      <Field label="Pie de página (opcional)" className="mt-3" hint={<Contador valor={b.footer.trim().length} max={LIMITES.pie} />}>
        <Input aria-label="Pie" {...marca("footer")} value={b.footer} onChange={(e) => cambiar({ footer: e.target.value })} placeholder="Escribe SALIR para no recibir más" />
        {aviso("footer")}
      </Field>
      </Bloque>

      <Bloque letra="E" titulo="Variables" aparte="Meta pide un ejemplo de cada una">
      {datos.cuantos === 0 || datos.error ? <p className="text-[13px] text-muted">El texto no tiene variables.</p> : null}
      {datos.cuantos > 0 && !datos.error ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: datos.cuantos }, (_, i) => (
            <Field key={i} label={`Ejemplo de {{${i + 1}}}`} hint={i === 0 ? "Meta lo pide para revisar; el cliente no lo ve" : undefined}>
              <Input
                aria-label={`Ejemplo de {{${i + 1}}}`}
                {...marca(`example:${i}`)}
                value={b.examples[i] ?? ""}
                maxLength={200}
                onChange={(e) => cambiar({ examples: Array.from({ length: datos.cuantos }, (_, j) => (j === i ? e.target.value : (b.examples[j] ?? ""))) })}
              />
              {aviso(`example:${i}`)}
            </Field>
          ))}
        </div>
      ) : null}

      </Bloque>

      <Bloque letra="F" titulo="Botones" aparte="Opcionales">
      <fieldset className="space-y-2">
        <legend className="sr-only">Botones (opcional)</legend>
        {b.buttons.map((boton, i) => (
          <div key={i} className="flex flex-wrap items-start gap-2 rounded-xl border border-border p-2">
            <span className="w-full text-[12px] text-muted">{BOTON_NOMBRE[boton.type]}</span>
            <Input aria-label={`Texto del botón ${i + 1}`} {...marca(`button:${i}`)} className="min-w-0 flex-1 basis-40" value={boton.text} maxLength={LIMITES.boton} placeholder="Texto del botón" onChange={(e) => cambiarBoton(i, { text: e.target.value })} />
            {boton.type === "URL" ? <Input aria-label={`Enlace del botón ${i + 1}`} className="min-w-0 flex-1 basis-52" value={boton.url} inputMode="url" onChange={(e) => cambiarBoton(i, { url: e.target.value })} /> : null}
            {boton.type === "PHONE_NUMBER" ? <Input aria-label={`Teléfono del botón ${i + 1}`} className="min-w-0 flex-1 basis-40" value={boton.phone} inputMode="tel" onChange={(e) => cambiarBoton(i, { phone: e.target.value })} /> : null}
            <Button type="button" size="sm" variant="ghost" aria-label={`Quitar botón ${i + 1}`} onClick={() => cambiar({ buttons: b.buttons.filter((_, j) => j !== i) })}>
              <Trash2 />
            </Button>
            <div className="w-full empty:hidden">{aviso(`button:${i}`)}</div>
          </div>
        ))}
        {b.buttons.length < LIMITES.botones ? (
          <div className="flex flex-wrap gap-2">
            {(Object.keys(BOTON_NUEVO) as BotonBorrador["type"][]).map((tipo) => (
              <Button key={tipo} type="button" size="sm" variant="secondary" onClick={() => cambiar({ buttons: [...b.buttons, { ...BOTON_NUEVO[tipo] }] })}>
                <Plus /> {BOTON_NOMBRE[tipo]}
              </Button>
            ))}
          </div>
        ) : null}
        {aviso("buttons")}
      </fieldset>
      </Bloque>
      </div>

      <aside ref={vistaPrevia} className="min-w-0 space-y-1.5 self-start lg:sticky lg:top-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-extrabold">Así se verá</h2>
          <RedzyDeDifusion pose="cartero" />
        </div>
        <VistaPlantilla template={vista} archivo={archivo} borrador />
        <p className="text-[12px] text-muted">Meta la revisa. Cuando quede <b>Aprobada</b> aparece en Difusiones.</p>
      </aside>

      <div className="min-w-0 space-y-3 lg:col-span-2">
      {intentado && errores.length ? (
        <ul role="alert" aria-label="Qué falta" className="list-disc space-y-0.5 rounded-xl bg-danger/10 py-2 pr-3 pl-7 text-[13px] text-danger">
          {errores.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      {fallo ? <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-[13px] break-words text-danger">{fallo}</p> : null}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" disabled={guardando} onClick={alCancelar}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={guardando}>
          {editando ? "Guardar y enviar a revisión" : "Enviar a revisión de Meta"}
        </Button>
      </div>
      </div>
    </form>
  );
}
