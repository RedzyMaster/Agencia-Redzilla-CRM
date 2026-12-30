"use client";

import { useActiveAccount } from "@/features/auth/store/session.store";
import { Aviso, Field, Input, Select, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { useBroadcasts, useResumen } from "../hooks/use-broadcasts";
import { useOpcionesDeAudiencia } from "../hooks/use-opciones-audiencia";
import { conArchivo, DIA_MAXIMO, DIA_MINIMO, errorDeFecha, type Borrador } from "../lib/borrador";
import { esCargaPerdida, TEXTO_CARGA_PERDIDA } from "../lib/errores";
import { MOTIVO_DE_EXCLUSION, type GrupoDeDifusion, type MotivoDeExclusion, type VistaPreviaDeDifusion } from "../types";
import { CargaDeArchivo } from "./carga-archivo";
import { Bloque } from "./piezas";

interface Opcion {
  id: string;
  nombre: string;
}

/** Varias opciones a la vez: basta con cumplir una de las marcadas (los filtros distintos, en cambio, se cruzan). */
function Opciones({ titulo, opciones, marcadas, onCambio, vacio }: { titulo: string; opciones: Opcion[]; marcadas: string[]; onCambio: (ids: string[]) => void; vacio: string }) {
  return (
    <div role="group" aria-label={titulo} className="space-y-1.5">
      <p className="text-[13px] font-medium">{titulo}</p>
      {opciones.length ? (
        <div className="flex flex-wrap gap-2">
          {opciones.map((o) => {
            const activa = marcadas.includes(o.id);
            return (
              <button
                key={o.id}
                type="button"
                aria-pressed={activa}
                onClick={() => onCambio(activa ? marcadas.filter((id) => id !== o.id) : [...marcadas, o.id])}
                className={cn("min-h-9 rounded-full border px-3.5 text-[13px] break-words transition", activa ? "border-foreground bg-foreground text-background" : "border-border bg-surface hover:bg-surface-2")}
              >
                {o.nombre}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-[12px] text-muted">{vacio}</p>
      )}
    </div>
  );
}

function ErrorDeFecha({ texto }: { texto: string | null }) {
  return texto ? <p role="alert" className="mt-1 text-[13px] text-danger">{texto}</p> : null;
}

export const motivosDeFuera = (excluded: VistaPreviaDeDifusion["excluded"]) => (Object.keys(MOTIVO_DE_EXCLUSION) as MotivoDeExclusion[]).filter((k) => (excluded[k] ?? 0) > 0).map((k) => MOTIVO_DE_EXCLUSION[k](excluded[k] ?? 0));

/** Cuántos la reciben, con lo que el servidor cuenta, y quiénes quedan fuera. */
export function Conteo({ vista, calculando, error, onReintentar, onQuitarArchivo }: { vista: VistaPreviaDeDifusion | undefined; calculando: boolean; error: Error | null; onReintentar: () => void; onQuitarArchivo?: () => void }) {
  // La carga del archivo venció o desapareció: reintentar no sirve; hay que quitar el archivo y subirlo otra vez.
  if (error && esCargaPerdida(error) && onQuitarArchivo) {
    return (
      <Aviso action={<button type="button" className="font-medium underline" onClick={onQuitarArchivo}>Quitar archivo</button>}>
        {TEXTO_CARGA_PERDIDA}
      </Aviso>
    );
  }
  if (error) {
    return (
      <Aviso action={<button type="button" className="font-medium underline" onClick={onReintentar}>Reintentar</button>}>
        No pudimos contar los contactos. Inténtalo de nuevo en un momento.
      </Aviso>
    );
  }
  const n = vista?.recipients;
  const fuera = vista ? motivosDeFuera(vista.excluded) : [];
  return (
    <div aria-live="polite" className={cn("rounded-2xl bg-surface-2 px-4 py-3", calculando && "opacity-70")}>
      {n === undefined ? (
        <p className="text-[13px] text-muted">Contando contactos…</p>
      ) : (
        <>
          <p data-testid="conteo">
            <b className="font-display text-3xl font-extrabold tabular">{new Intl.NumberFormat("es-CO").format(n)}</b> <span className="text-[14px] font-semibold">{n === 1 ? "la recibirá" : "la recibirán"}</span>
          </p>
          <p className="text-[12.5px] break-words text-muted">{calculando ? "Actualizando…" : fuera.length ? `Aparte quedan fuera: ${fuera.join(", ")}.` : "Nadie queda fuera."}</p>
        </>
      )}
    </div>
  );
}

const FORMAS: { modo: Borrador["modo"]; nombre: string; detalle: string }[] = [
  { modo: "FILTROS", nombre: "Por filtros", detalle: "Etiquetas, responsable, último mensaje" },
  { modo: "SEGUIMIENTO", nombre: "Seguimiento pendiente", detalle: "Lo detecta la IA" },
  { modo: "DIFUSION", nombre: "De otra difusión", detalle: "No leyeron o no respondieron" },
  { modo: "ARCHIVO", nombre: "Subir lista", detalle: "Excel o CSV" },
  { modo: "TODOS", nombre: "Todos", detalle: "Todos los contactos" },
];

/** A qué grupo de qué difusión se le vuelve a escribir. */
function DeOtraDifusion({ borrador, onCambio }: { borrador: Borrador; onCambio: (cambios: Partial<Borrador>) => void }) {
  const lista = useBroadcasts(true);
  const conEnvios = (lista.data ?? []).filter((b) => b.counters.sent > 0);
  if (lista.isPending) return <Skeleton className="h-20 rounded-xl" />;
  if (!conEnvios.length) return <p className="text-[13px] text-muted">Todavía no hay una difusión enviada de la que escoger.</p>;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="¿De cuál?">
        <Select aria-label="Difusión de origen" value={borrador.otraId} onChange={(e) => onCambio({ otraId: e.target.value })}>
          <option value="">Elige una difusión</option>
          {conEnvios.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="¿Quiénes?">
        <Select aria-label="Grupo de la difusión de origen" value={borrador.grupo} onChange={(e) => onCambio({ grupo: e.target.value as GrupoDeDifusion })}>
          <option value="UNREAD">No la han leído</option>
          <option value="UNANSWERED">La leyeron y no respondieron</option>
        </Select>
      </Field>
    </div>
  );
}

/** Paso 3: A a quién va y B sus filtros, con cuántos la reciben. */
export function PasoAudiencia({ borrador, onCambio, vista, calculando, error, onReintentar, hayAudiencia, ocupado, onOcupado, huecosConColumna, onQuitarArchivo }: { /** Hay una subida o confirmación del archivo en curso: no se puede cambiar de forma. */ ocupado: boolean; onOcupado: (ocupado: boolean) => void; /** Nombres de los datos del mensaje que salen de una columna del archivo. */ huecosConColumna: string[]; onQuitarArchivo: () => void; borrador: Borrador; onCambio: (cambios: Partial<Borrador>) => void; vista: VistaPreviaDeDifusion | undefined; calculando: boolean; error: Error | null; onReintentar: () => void; hayAudiencia: boolean }) {
  const basico = useActiveAccount()?.basico;
  const { cargando, error: falloOpciones, opciones } = useOpcionesDeAudiencia();
  const seguimiento = useResumen(true).data?.followUp;
  const { modo } = borrador;

  if (cargando) return <div role="status" aria-label="Cargando filtros"><Skeleton className="h-48 rounded-2xl" /></div>;
  if (falloOpciones) return <Aviso>No pudimos cargar los filtros. Recarga la página para intentarlo de nuevo.</Aviso>;

  const conLista = conArchivo(borrador);
  const hayFiltros = borrador.tagIds.length + borrador.stageIds.length + borrador.ownerIds.length + borrador.channelIds.length > 0 || !!borrador.antes || !!borrador.despues;

  return (
    <div className="grid gap-3.5">
      <Bloque letra="A" titulo="A quién">
        <div role="group" aria-label="Quién recibe" className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {FORMAS.map((f) => (
            <button
              key={f.modo}
              type="button"
              aria-pressed={modo === f.modo}
              disabled={ocupado}
              onClick={() => onCambio({ modo: f.modo })}
              className={cn("min-w-0 rounded-2xl border-[1.5px] p-3 text-left disabled:opacity-60", modo === f.modo ? "border-brand bg-brand-soft/50 ring-2 ring-brand/20" : "border-border hover:border-brand/40")}
            >
              <b className="block text-[13.5px] break-words">{f.nombre}</b>
              <span className="mt-0.5 block text-[12px] break-words text-muted">{f.modo === "SEGUIMIENTO" && seguimiento !== undefined ? `${f.detalle} · ${seguimiento}` : f.detalle}</span>
            </button>
          ))}
        </div>
      </Bloque>

      <Bloque letra="B" titulo={modo === "ARCHIVO" ? "Tu lista" : modo === "FILTROS" ? "Filtros" : "Quiénes"}>
        <div className="space-y-4">
          {modo === "FILTROS" ? (
            <>
              <p className="text-[12.5px] text-muted">Cada contacto debe cumplir todos los filtros que marques. Dentro de un mismo filtro, basta con una de las opciones.</p>
              <Opciones titulo="Etiquetas" opciones={opciones.etiquetas} marcadas={borrador.tagIds} onCambio={(tagIds) => onCambio({ tagIds })} vacio="Aún no hay etiquetas." />
              {basico ? null : <Opciones titulo="Etapa del embudo" opciones={opciones.etapas} marcadas={borrador.stageIds} onCambio={(stageIds) => onCambio({ stageIds })} vacio="Aún no hay etapas." />}
              <Opciones titulo="Responsable" opciones={opciones.responsables} marcadas={borrador.ownerIds} onCambio={(ownerIds) => onCambio({ ownerIds })} vacio="No hay personas del equipo." />
              <Opciones titulo="Número de WhatsApp por el que habló" opciones={opciones.numeros} marcadas={borrador.channelIds} onCambio={(channelIds) => onCambio({ channelIds })} vacio="No hay números de WhatsApp." />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Último mensaje antes de" hint="Antes de que empiece ese día (hora de Colombia).">
                  <Input type="date" aria-label="Último mensaje antes de" min={DIA_MINIMO} max={DIA_MAXIMO} value={borrador.antes} onChange={(e) => onCambio({ antes: e.target.value })} aria-invalid={!!errorDeFecha(borrador.antes)} />
                  <ErrorDeFecha texto={errorDeFecha(borrador.antes)} />
                </Field>
                <Field label="Último mensaje después de" hint="Desde que termina ese día (hora de Colombia).">
                  <Input type="date" aria-label="Último mensaje después de" min={DIA_MINIMO} max={DIA_MAXIMO} value={borrador.despues} onChange={(e) => onCambio({ despues: e.target.value })} aria-invalid={!!errorDeFecha(borrador.despues)} />
                  <ErrorDeFecha texto={errorDeFecha(borrador.despues)} />
                </Field>
              </div>
              {borrador.archivo ? <p className="text-[12.5px] break-words text-muted">También entran los contactos de la lista «{borrador.archivo.fileName}», sin repetir personas.</p> : null}
            </>
          ) : null}
          {modo === "ARCHIVO" ? (
            <>
              <CargaDeArchivo borrador={borrador} onCambio={onCambio} onOcupado={onOcupado} />
              {hayFiltros ? <p className="text-[12.5px] text-muted">También entran los contactos de los filtros que marcaste.</p> : null}
            </>
          ) : null}
          {modo === "SEGUIMIENTO" ? <p className="text-[13px] text-muted">Las personas cuyos chats la IA marcó con un seguimiento pendiente.</p> : null}
          {modo === "DIFUSION" ? <DeOtraDifusion borrador={borrador} onCambio={onCambio} /> : null}
          {modo === "TODOS" ? <p className="rounded-xl bg-warning/10 px-3 py-2 text-[13px] break-words text-foreground">Se le escribirá a todos los contactos que puedas ver, sin filtrar. Si no es lo que quieres, elige «Por filtros».</p> : null}
          {!conLista && huecosConColumna.length ? (
            <Aviso>
              {huecosConColumna.length === 1 ? `El dato «${huecosConColumna[0]}» del mensaje sale` : `Los datos ${huecosConColumna.map((h) => `«${h}»`).join(", ")} del mensaje salen`} de una columna del archivo. Así el archivo no se usa: vuelve a «Subir lista» o cambia {huecosConColumna.length === 1 ? "ese dato" : "esos datos"} en el paso Contenido.
            </Aviso>
          ) : null}

          <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px]">
            <input type="checkbox" className="size-[18px] shrink-0 accent-[var(--brand)]" checked={borrador.noRepetir} onChange={(e) => onCambio({ noRepetir: e.target.checked })} />
            No repetir a quien recibió una difusión en los últimos 3 días
          </label>

          {hayAudiencia && (conLista || !huecosConColumna.length) ? (
            <Conteo vista={vista} calculando={calculando} error={error} onReintentar={onReintentar} onQuitarArchivo={onQuitarArchivo} />
          ) : (
            <p className="text-[13px] text-muted">{!conLista && huecosConColumna.length ? "Resuelve el aviso de arriba para ver cuántos van." : modo === "ARCHIVO" ? "Sube tu lista y confirma las columnas para ver cuántos van." : modo === "DIFUSION" ? "Elige la difusión para ver cuántos van." : "Elige al menos un filtro, u otra forma de arriba, para ver cuántos van."}</p>
          )}
        </div>
      </Bloque>
    </div>
  );
}
