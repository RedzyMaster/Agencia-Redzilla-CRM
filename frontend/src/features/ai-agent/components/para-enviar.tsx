"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, MapPin, Pencil, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/primitives";
import { Dialog } from "@/components/ui/overlays";
import { useSession } from "@/features/auth/store/session.store";
import { cn } from "@/lib/utils";
import { agentesService, type ArchivoDelAgente } from "../api/agentes.service";
import { ICONO } from "./archivos-del-agente";
import { coordenadas } from "./coordenadas";

const MAXIMO = 10;
const ACEPTA = ".pdf,.jpg,.jpeg,.png,.mp4,.3gp,.ogg,.mp3,.m4a,.aac,.amr,application/pdf,image/jpeg,image/png,video/mp4,video/3gpp,audio/ogg,audio/mpeg,audio/mp4,audio/aac,audio/amr";
const VACIO = { name: "", punto: "", address: "", whenToSend: "" };
const REPETIDO = "Ya hay algo con ese nombre";
const SIGNOS = /[<>:"|?*\\/]/;

/** Recorta un nombre largo sin quitarle la extensión. */
const recortar = (nombre: string) => (nombre.length <= 100 ? nombre : nombre.slice(0, 100 - (nombre.length - nombre.lastIndexOf("."))) + nombre.slice(nombre.lastIndexOf("."))).slice(0, 100);
const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Archivos y ubicaciones que el agente puede mandar a los clientes. Se guardan solos, sin «Guardar cambios». */
export function ParaEnviar({ agenteId, canEdit }: { agenteId: string; canEdit: boolean }) {
  const acc = useSession((s) => s.activeAccountId);
  const qc = useQueryClient();
  const { data: todos = [], isError } = useQuery({ queryKey: ["ai", acc, "archivos", agenteId], queryFn: () => agentesService.files(agenteId), enabled: !!acc });
  const lista = todos.filter((a) => a.use === "SEND");
  const [subiendo, setSubiendo] = useState<string[]>([]);
  const [quitar, setQuitar] = useState<ArchivoDelAgente | null>(null);
  const [lugar, setLugar] = useState<typeof VACIO | null>(null);
  const [encima, setEncima] = useState(false);
  const [porSubir, setPorSubir] = useState<{ file: File; name: string }[]>([]);
  const [renombrar, setRenombrar] = useState<{ id: string; name: string } | null>(null);
  const releer = () => qc.invalidateQueries({ queryKey: ["ai", acc, "archivos", agenteId] });
  const onError = (e: Error) => toast.error(e.message);
  const guardarCuando = useMutation({
    mutationFn: (v: { id: string; whenToSend: string }) => agentesService.editFile(agenteId, v.id, { whenToSend: v.whenToSend }),
    onSuccess: () => toast.success("Guardado"),
    onError,
    onSettled: releer,
  });
  const cambiarNombre = useMutation({
    mutationFn: (v: { id: string; name: string }) => agentesService.editFile(agenteId, v.id, { name: v.name.trim() }),
    onSuccess: () => setRenombrar(null),
    onError,
    onSettled: releer,
  });
  const errorDe = (nombre: string, otros: string[], esArchivo = true) =>
    !nombre.trim() ? "Ponle un nombre" : esArchivo && SIGNOS.test(nombre) ? 'Sin estos signos: / \\ : ? * " < > |' : otros.some((o) => igual(o, nombre)) ? REPETIDO : null;
  const errores = porSubir.map((p, i) => errorDe(p.name, [...lista.map((a) => a.name), ...porSubir.slice(0, i).map((x) => x.name)]));
  const errorNuevo = renombrar ? errorDe(renombrar.name, lista.filter((a) => a.id !== renombrar.id).map((a) => a.name), lista.find((a) => a.id === renombrar.id)?.kind !== "LOCATION") : null;
  const borrar = useMutation({ mutationFn: (id: string) => agentesService.removeFile(agenteId, id), onSuccess: () => setQuitar(null), onError, onSettled: releer });
  const punto = coordenadas(lugar?.punto ?? "");
  const agregarLugar = useMutation({
    mutationFn: () => agentesService.addLocation(agenteId, { name: lugar!.name.trim(), ...punto!, address: lugar!.address.trim() || undefined, whenToSend: lugar!.whenToSend.trim() }),
    onSuccess: () => setLugar(null),
    onError,
    onSettled: releer,
  });

  /** Antes de subir se pide el nombre de cada uno: es con el que se le menciona en las instrucciones. */
  const elegir = (archivos: FileList | null) => {
    if (!subiendo.length) setPorSubir([...(archivos ?? [])].map((file) => ({ file, name: recortar(file.name) })));
  };

  const subir = async () => {
    const elegidos = porSubir.map((p) => new File([p.file], p.name.trim(), { type: p.file.type }));
    setPorSubir([]);
    setSubiendo(elegidos.map((f) => f.name));
    for (const f of elegidos) {
      try {
        await agentesService.uploadFile(agenteId, f, "SEND");
      } catch (e) {
        toast.error(`${f.name}: ${(e as Error).message}`);
      }
      setSubiendo((s) => s.slice(1));
      await releer();
    }
  };

  const lleno = lista.length >= MAXIMO;

  return (
    <div className="space-y-2" data-testid="para-enviar">
      <p className="text-[13px] text-muted">El agente los manda solo cuando pasa lo que escribas en «¿Cuándo enviarlo?». En «Con revisión» primero los apruebas tú.</p>
      {canEdit ? (
        <>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setEncima(true);
            }}
            onDragLeave={() => setEncima(false)}
            onDrop={(e) => {
              e.preventDefault();
              setEncima(false);
              elegir(e.dataTransfer.files);
            }}
            className={cn(
              "flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-2 border-dashed border-border-input p-4 text-center focus-within:ring-2 focus-within:ring-brand hover:bg-surface-2",
              encima && "border-brand bg-surface-2",
            )}
          >
            <Upload className="size-5 text-brand" aria-hidden />
            <span className="text-sm font-medium">Arrastra o elige lo que puede enviar</span>
            <span className="text-xs text-muted">PDF, fotos, videos o audios</span>
            <input
              type="file"
              multiple
              accept={ACEPTA}
              aria-label="Subir cosas para enviar"
              className="sr-only"
              disabled={!!subiendo.length || lleno}
              onChange={(e) => {
                elegir(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <Button size="sm" variant="secondary" onClick={() => setLugar(VACIO)} disabled={lleno}>
            <MapPin /> Agregar ubicación
          </Button>
        </>
      ) : null}
      {isError ? <p className="text-[13px] text-danger">No pudimos cargar la lista.</p> : null}
      <ul className="space-y-2">
        {lista.map((a) => {
          const Icono = ICONO[a.kind];
          return (
            <li key={a.id} data-testid="para-enviar-fila" className="space-y-2 rounded-xl border border-border p-2 pl-3">
              <div className="flex items-center gap-3">
                <Icono className="size-5 shrink-0 text-muted" aria-hidden />
                <span className="min-w-0 flex-1 text-sm break-words">{a.name}</span>
                {canEdit ? (
                  <Button size="icon" variant="ghost" className="size-11" aria-label={`Cambiar el nombre de ${a.name}`} onClick={() => setRenombrar({ id: a.id, name: a.name })}>
                    <Pencil />
                  </Button>
                ) : null}
                {canEdit ? (
                  <Button size="icon" variant="ghost" className="size-11" aria-label={`Quitar ${a.name}`} onClick={() => setQuitar(a)}>
                    <Trash2 />
                  </Button>
                ) : null}
              </div>
              <Input
                key={a.whenToSend ?? ""}
                aria-label={`Cuándo enviar ${a.name}`}
                defaultValue={a.whenToSend ?? ""}
                placeholder="¿Cuándo enviarlo? Ej.: cuando pidan el catálogo"
                maxLength={300}
                disabled={!canEdit}
                onBlur={(e) => {
                  const whenToSend = e.target.value.trim();
                  if (whenToSend !== (a.whenToSend ?? "")) guardarCuando.mutate({ id: a.id, whenToSend });
                }}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              />
              {!a.whenToSend ? <p className="text-xs text-warning">Sin esta frase, no lo envía.</p> : null}
            </li>
          );
        })}
        {subiendo.map((nombre, i) => (
          <li key={`${nombre}-${i}`} role="status" className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm">
            <Loader2 className="size-5 shrink-0 animate-spin text-muted" aria-hidden />
            <span className="min-w-0 flex-1 break-words">{nombre}</span>
            <span className="text-xs text-warning">{i === 0 ? "Subiendo…" : "En espera"}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">{lista.length} de {MAXIMO}</p>

      <Dialog
        open={!!porSubir.length}
        onOpenChange={(x) => !x && setPorSubir([])}
        title="Ponle nombre"
        description="Con este nombre lo puedes mencionar en las instrucciones."
        footer={
          <Button variant="primary" disabled={errores.some(Boolean)} onClick={() => void subir()}>
            Subir
          </Button>
        }
      >
        <div className="space-y-3">
          {porSubir.map((p, i) => (
            <Field key={i} label={porSubir.length > 1 ? `Nombre del archivo ${i + 1}` : "Nombre del archivo"} hint={p.file.name}>
              <Input aria-label={`Nombre para ${p.file.name}`} value={p.name} maxLength={100} onChange={(e) => setPorSubir((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              {errores[i] ? <span className="text-xs text-danger">{errores[i]}</span> : null}
            </Field>
          ))}
        </div>
      </Dialog>
      <Dialog
        open={!!renombrar}
        onOpenChange={(x) => !x && setRenombrar(null)}
        title="Cambiar el nombre"
        description="Si lo mencionas en las instrucciones, cámbialo también ahí."
        footer={
          <Button variant="primary" loading={cambiarNombre.isPending} disabled={!!errorNuevo} onClick={() => renombrar && cambiarNombre.mutate(renombrar)}>
            Guardar nombre
          </Button>
        }
      >
        {renombrar ? (
          <Field label="Nombre">
            <Input aria-label="Nombre nuevo" value={renombrar.name} maxLength={100} onChange={(e) => setRenombrar({ ...renombrar, name: e.target.value })} autoFocus />
            {errorNuevo ? <span className="text-xs text-danger">{errorNuevo}</span> : null}
          </Field>
        ) : null}
      </Dialog>
      <Dialog
        open={!!lugar}
        onOpenChange={(x) => !x && setLugar(null)}
        title="Agregar ubicación"
        description="El punto del mapa que el agente puede mandar."
        footer={
          <Button variant="primary" loading={agregarLugar.isPending} disabled={!lugar?.name.trim() || !punto || !lugar.whenToSend.trim()} onClick={() => agregarLugar.mutate()}>
            Agregar
          </Button>
        }
      >
        {lugar ? (
          <div className="space-y-3">
            <Field label="Nombre del lugar">
              <Input aria-label="Nombre del lugar" value={lugar.name} maxLength={100} onChange={(e) => setLugar({ ...lugar, name: e.target.value })} autoFocus />
            </Field>
            <Field label="Coordenadas" hint="En Google Maps, toca un punto y copia los dos números. Ejemplo: 1.2136, -77.2811">
              <Input aria-label="Coordenadas del lugar" value={lugar.punto} onChange={(e) => setLugar({ ...lugar, punto: e.target.value })} />
            </Field>
            <Field label="Dirección (opcional)">
              <Input aria-label="Dirección del lugar" value={lugar.address} maxLength={200} onChange={(e) => setLugar({ ...lugar, address: e.target.value })} />
            </Field>
            <Field label="¿Cuándo enviarlo?">
              <Input aria-label="Cuándo enviar la ubicación" value={lugar.whenToSend} maxLength={300} placeholder="Cuando pregunten dónde quedan" onChange={(e) => setLugar({ ...lugar, whenToSend: e.target.value })} />
            </Field>
          </div>
        ) : null}
      </Dialog>
      <Dialog
        open={!!quitar}
        onOpenChange={(x) => !x && setQuitar(null)}
        title={`¿Quitar ${quitar?.name ?? ""}?`}
        description="Ya no lo enviará. Lo que se envió sigue en sus chats."
        footer={
          <>
            <Button variant="ghost" onClick={() => setQuitar(null)}>
              Cancelar
            </Button>
            <Button variant="primary" loading={borrar.isPending} onClick={() => quitar && borrar.mutate(quitar.id)}>
              Quitar
            </Button>
          </>
        }
      />
    </div>
  );
}
