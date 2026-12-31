"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileText, Globe, ImageIcon, Loader2, MapPin, Mic, RotateCw, Trash2, Upload, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { AnadirSitio, PaginasDelSitio } from "./sitio-web-del-agente";
import { useSession } from "@/features/auth/store/session.store";
import { cn } from "@/lib/utils";
import { agentesService, type ArchivoDelAgente } from "../api/agentes.service";

const MAXIMO = 10;
const ACEPTA = ".docx,.xlsx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.pdf,.jpg,.jpeg,.png,.ogg,.mp3,.m4a,.aac,.txt,application/pdf,image/jpeg,image/png,audio/ogg,audio/mpeg,audio/mp4,audio/aac,text/plain";
/** Un equipo sin Office no dice de qué tipo es un Word o un Excel: se toma del nombre. */
const DE_OFFICE: Record<string, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
const conTipo = (f: File) => {
  const tipo = DE_OFFICE[f.name.split(".").pop()?.toLowerCase() ?? ""];
  return tipo && f.type !== tipo ? new File([f], f.name, { type: tipo }) : f;
};
const NO_CABE = { CUT: "Leído, pero no cabe entero: la IA usa solo una parte", OUT: "Leído, pero no cabe: la IA no lo usa. Quita otro archivo" } as const;
export const ICONO = { TEXT: FileText, DOCUMENT: FileText, IMAGE: ImageIcon, AUDIO: Mic, VIDEO: Video, LOCATION: MapPin, WEB: Globe } as const;

/** Los archivos que el agente sabe. Se guardan y se leen al subirlos: no esperan a «Guardar cambios». */
export function ArchivosDelAgente({ agenteId, canEdit }: { agenteId: string; canEdit: boolean }) {
  const acc = useSession((s) => s.activeAccountId);
  const qc = useQueryClient();
  const { data: todos = [], isError } = useQuery({ queryKey: ["ai", acc, "archivos", agenteId], queryFn: () => agentesService.files(agenteId), enabled: !!acc,
    // Un sitio web se lee por detrás: se pregunta hasta que termine.
    refetchInterval: (q) => (q.state.data?.some((a) => a.kind === "WEB" && a.status === "READING") ? 2000 : false) });
  const archivos = todos.filter((a) => a.use !== "SEND");
  const [subiendo, setSubiendo] = useState<string[]>([]);
  const [quitar, setQuitar] = useState<ArchivoDelAgente | null>(null);
  const [encima, setEncima] = useState(false);
  // También cambia lo que «falta» en el agente.
  const releer = () => qc.invalidateQueries({ queryKey: ["ai", acc] });
  const onError = (e: Error) => toast.error(e.message);
  const reintentar = useMutation({ mutationFn: (id: string) => agentesService.retryFile(agenteId, id), onError, onSettled: releer });
  const borrar = useMutation({
    mutationFn: (id: string) => agentesService.removeFile(agenteId, id),
    onSuccess: () => setQuitar(null),
    onError,
    onSettled: releer,
  });

  /** Uno tras otro: cada lectura gasta cupo y tarda. */
  const subir = async (lista: FileList | null) => {
    const elegidos = [...(lista ?? [])];
    if (!elegidos.length || subiendo.length) return;
    setSubiendo(elegidos.map((f) => f.name));
    for (const f of elegidos) {
      try {
        await agentesService.uploadFile(agenteId, conTipo(f));
      } catch (e) {
        toast.error(`${f.name}: ${(e as Error).message}`);
      }
      setSubiendo((s) => s.slice(1));
      await releer();
    }
  };

  return (
    <div className="space-y-2" data-testid="archivos-del-agente">
      <p className="text-sm font-medium">Archivos y sitios web que se sabe</p>
      {canEdit ? (
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setEncima(true);
          }}
          onDragLeave={() => setEncima(false)}
          onDrop={(e) => {
            e.preventDefault();
            setEncima(false);
            void subir(e.dataTransfer.files);
          }}
          className={cn(
            "flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-2 border-dashed border-border-input p-4 text-center focus-within:ring-2 focus-within:ring-brand hover:bg-surface-2",
            encima && "border-brand bg-surface-2",
          )}
        >
          <Upload className="size-5 text-brand" aria-hidden />
          <span className="text-sm font-medium">Arrastra o elige archivos</span>
          <span className="text-xs text-muted">PDF, Word, Excel, fotos, audios o texto · hasta 14 MB</span>
          <input
            type="file"
            multiple
            accept={ACEPTA}
            aria-label="Subir archivos"
            className="sr-only"
            disabled={!!subiendo.length}
            onChange={(e) => {
              void subir(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      ) : null}
      {canEdit ? <AnadirSitio agenteId={agenteId} onListo={releer} /> : null}
      {isError ? <p className="text-[13px] text-danger">No pudimos cargar los archivos.</p> : null}
      <ul className="space-y-2">
        {archivos.map((a) => {
          const Icono = ICONO[a.kind];
          const leyendo = a.status === "READING" || (reintentar.isPending && reintentar.variables === a.id);
          return (
            <li key={a.id} data-testid="archivo" className="flex items-center gap-3 rounded-xl border border-border p-2 pl-3">
              <Icono className="size-5 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-sm break-words">{a.name}</span>
                {leyendo ? (
                  <span className="text-xs text-warning">Leyendo…</span>
                ) : a.status === "READY" && a.left ? (
                  <span className="text-xs text-warning">{NO_CABE[a.left]}</span>
                ) : a.status === "READY" && a.readError ? (
                  <span className="text-xs text-warning">{a.readError}</span>
                ) : a.status === "READY" ? (
                  <span className="text-xs text-success">Leído</span>
                ) : (
                  <span className="text-xs text-danger">{a.readError ?? "No se pudo leer"}</span>
                )}
                {a.web && !leyendo ? <PaginasDelSitio web={a.web} /> : null}
              </span>
              {/* También uno que quedó «Leyendo» porque el servidor se reinició. */}
              {canEdit && (a.status !== "READY" || a.kind === "WEB") && !(a.kind === "WEB" && a.status === "READING") && !(reintentar.isPending && reintentar.variables === a.id) && !subiendo.length ? (
                <Button size="icon" variant="ghost" className="size-11" aria-label={`Volver a leer ${a.name}`} onClick={() => reintentar.mutate(a.id)}>
                  <RotateCw />
                </Button>
              ) : null}
              {canEdit ? (
                <Button size="icon" variant="ghost" className="size-11" aria-label={`Quitar ${a.name}`} onClick={() => setQuitar(a)}>
                  <Trash2 />
                </Button>
              ) : null}
            </li>
          );
        })}
        {subiendo.map((nombre, i) => (
          <li key={`${nombre}-${i}`} role="status" className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm">
            <Loader2 className="size-5 shrink-0 animate-spin text-muted" aria-hidden />
            <span className="min-w-0 flex-1 break-words">{nombre}</span>
            <span className="text-xs text-warning">{i === 0 ? "Leyendo…" : "En espera"}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">{archivos.length} de {MAXIMO} entre archivos y sitios</p>
      <Dialog
        open={!!quitar}
        onOpenChange={(x) => !x && setQuitar(null)}
        title={`¿Quitar ${quitar?.name ?? ""}?`}
        description="Desde la próxima respuesta, deja de saber lo que dice."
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
