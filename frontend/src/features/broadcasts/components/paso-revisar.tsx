"use client";

import { Aviso, Field, Input, Skeleton } from "@/components/ui/primitives";
import { nombreLegible } from "@/features/inbox/lib/plantillas";
import type { MessageTemplate } from "@/features/inbox/types";
import { useOpcionesDeAudiencia } from "../hooks/use-opciones-audiencia";
import { destinoDe, hoyEnColombia, type ArchivoConfirmado, type Borrador } from "../lib/borrador";
import { esCargaPerdida, TEXTO_CARGA_PERDIDA, textoDeTope } from "../lib/errores";
import { type FaltaDeDifusion, type VistaPreviaDeDifusion } from "../types";
import { motivosDeFuera } from "./paso-audiencia";
import { cn } from "@/lib/utils";
import { Bloque, dolares, Elegir, entero, personas, RedzyDeDifusion } from "./piezas";

export const TEXTO_CASILLA = "Confirmo que tengo permiso de estas personas para escribirles y que soy responsable de este envío";

const FALTA: Partial<Record<FaltaDeDifusion, string>> = {
  TEMPLATE: "La plantilla ya no está aprobada por Meta. Vuelve al paso 1 y elige otra.",
  VARIABLES: "Falta de dónde sale algún dato de la plantilla. Vuelve al paso 2.",
  MEDIA: "Falta el archivo que pide la plantilla. Vuelve al paso 2.",
  AUDIENCE: "La audiencia aún no está lista. Vuelve al paso 3.",
};

/** Por qué no se puede enviar todavía, con las cifras del servidor; `null` si se puede. */
export function impedimento(vista: VistaPreviaDeDifusion): string | null {
  if (vista.over > 0) return textoDeTope(vista.cap, vista.over);
  const falta = vista.missing.find((m) => FALTA[m]);
  if (falta) return FALTA[falta]!;
  if (vista.recipients === 0) return "La audiencia no tiene a nadie a quien enviar. Ajusta los filtros.";
  return null;
}

export type Cuando = "AHORA" | "PROGRAMAR";

interface Props {
  borrador: Borrador;
  plantilla: MessageTemplate;
  nombreDelCanal: string;
  vista: VistaPreviaDeDifusion | undefined;
  error: Error | null;
  onReintentar: () => void;
  consentimiento: boolean;
  onConsentimiento: (v: boolean) => void;
  avisoDeCasilla: boolean;
  cuando: Cuando;
  onCuando: (v: Cuando) => void;
  fecha: string;
  hora: string;
  onFecha: (v: string) => void;
  onHora: (v: string) => void;
  errorDeEnvio: string | null;
  /** El envío falló porque la carga del archivo ya no existe: se ofrece quitar el archivo ahí mismo. */
  cargaPerdida: boolean;
  onQuitarArchivo: () => void;
  errorDeHora: string | null;
}

/** A quién va: los contactos aceptados del archivo (con el nombre aislado), los de los filtros, o los dos sumados. */
function Destino({ filtros, archivo }: { filtros: string; archivo: ArchivoConfirmado | null }) {
  if (!archivo) return <>Contactos con {filtros}</>;
  const n = archivo.accepted;
  return (
    <>
      {n === 1 ? "El contacto aceptado" : `Los ${entero(n)} contactos aceptados`} del archivo «<bdi>{archivo.fileName}</bdi>»{filtros ? ` y los contactos con ${filtros}, sin repetir personas` : ""}
    </>
  );
}

function Dato({ dibujo, titulo, testId, grande, roja, ancha, children }: { dibujo: string; titulo: string; testId?: string; grande?: boolean; roja?: boolean; ancha?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("flex min-w-0 items-start gap-3 rounded-2xl border p-3", roja ? "border-transparent bg-linear-to-br from-[#ee3a3f] to-[#a50f14] text-white" : "border-border", ancha && "sm:col-span-2")}>
      <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-xl text-lg", roja ? "bg-white/15" : "bg-surface-2")}>
        {dibujo}
      </span>
      <div className="min-w-0">
        <dt className={cn("text-[12px]", roja ? "text-[#ffd9da]" : "text-muted")}>{titulo}</dt>
        <dd data-testid={testId} className={cn("break-words", grande ? "font-display text-2xl font-extrabold tabular" : "text-[14px] font-bold")}>
          {children}
        </dd>
      </div>
    </div>
  );
}

/** Paso 4: A cuándo sale y B el resumen con la casilla de responsabilidad. Los botones de enviar van en el pie. */
export function PasoRevisar(p: Props) {
  const { vista } = p;
  const { opciones } = useOpcionesDeAudiencia();
  const destino = destinoDe(p.borrador, opciones);
  const bloqueo = vista ? impedimento(vista) : null;
  const fuera = vista ? motivosDeFuera(vista.excluded) : [];

  return (
    <div className="grid gap-3.5">
      <Bloque letra="A" titulo="Cuándo sale">
        <div role="group" aria-label="Cuándo sale" className="grid gap-2.5 sm:grid-cols-2">
          <Elegir activa={p.cuando === "AHORA"} dibujo="⚡" nombre="Ahora" onClick={() => p.onCuando("AHORA")} />
          <Elegir activa={p.cuando === "PROGRAMAR"} dibujo="🗓️" nombre="Programar" detalle="Fecha y hora de Colombia" onClick={() => p.onCuando("PROGRAMAR")} />
        </div>
        {p.cuando === "PROGRAMAR" ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Fecha">
              <Input type="date" aria-label="Fecha" min={hoyEnColombia()} value={p.fecha} onChange={(e) => p.onFecha(e.target.value)} />
            </Field>
            <Field label="Hora (hora de Colombia)">
              <Input type="time" aria-label="Hora (hora de Colombia)" value={p.hora} onChange={(e) => p.onHora(e.target.value)} />
            </Field>
          </div>
        ) : null}
        {p.errorDeHora ? (
          <p role="alert" className="mt-2 text-[13px] text-danger">
            {p.errorDeHora}
          </p>
        ) : null}
      </Bloque>

      <Bloque letra="B" titulo="Resumen">
        <div className="space-y-3">
          {p.error && esCargaPerdida(p.error) ? (
            <Aviso action={<button type="button" className="font-medium underline" onClick={p.onQuitarArchivo}>Quitar archivo</button>}>{TEXTO_CARGA_PERDIDA}</Aviso>
          ) : p.error ? (
            <Aviso action={<button type="button" className="font-medium underline" onClick={p.onReintentar}>Reintentar</button>}>No pudimos contar a quién le llega. Inténtalo de nuevo en un momento.</Aviso>
          ) : null}
          <div className="flex items-center gap-3 rounded-[22px] bg-linear-to-r from-[#201417] from-45% to-[#8d1217] px-4 py-2 text-white">
            <RedzyDeDifusion pose="meta" />
            <p className="min-w-0 flex-1">
              <b className="block font-display text-base">Último vistazo antes de enviar</b>
              <span className="block text-[13px] text-[#f0cccc]">Revisa que todo esté como quieres.</span>
            </p>
          </div>
          <dl aria-label="Resumen" className="grid gap-2.5 sm:grid-cols-2">
            <Dato dibujo="👥" titulo="Personas" testId="destinatarios" grande roja>
              {vista ? personas(vista.recipients) : "…"}
            </Dato>
            <Dato dibujo="💵" titulo="Costo aproximado" grande>
              {vista?.cost ? dolares(vista.cost.usd) : "—"}
            </Dato>
            <Dato dibujo="🎯" titulo="Va a" testId="audiencia" ancha>
              {destino.todos ? <span className="rounded-lg bg-warning/15 px-2 py-0.5">Todos los contactos</span> : destino.grupo || <Destino filtros={destino.filtros} archivo={destino.archivo} />}
            </Dato>
            <Dato dibujo="📣" titulo="Difusión">
              {p.borrador.name.trim()}
            </Dato>
            <Dato dibujo="📱" titulo="Número">
              {p.nombreDelCanal}
            </Dato>
            <Dato dibujo="💬" titulo="Plantilla">
              {nombreLegible(p.plantilla.name)}
            </Dato>
            <Dato dibujo="🏷️" titulo="Categoría">
              {p.plantilla.category === "MARKETING" ? "Marketing" : "Utilidad"}
            </Dato>
            {vista ? (
              <Dato dibujo="🚫" titulo="Quedan fuera" testId="fuera" ancha>
                {fuera.length ? `${personas(Object.values(vista.excluded).reduce((n, x) => n + (x ?? 0), 0))}: ${fuera.join(", ")}` : "Nadie queda fuera"}
              </Dato>
            ) : null}
          </dl>
          {!vista && !p.error ? (
            <div role="status" aria-label="Contando">
              <Skeleton className="h-10 rounded-xl" />
            </div>
          ) : null}
          {bloqueo ? <Aviso tone="danger">{bloqueo}</Aviso> : null}

          <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-[13.5px]">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]" checked={p.consentimiento} onChange={(e) => p.onConsentimiento(e.target.checked)} />
            <span>{TEXTO_CASILLA}</span>
          </label>
          {p.avisoDeCasilla && !p.consentimiento ? (
            <p role="alert" className="text-[13px] text-danger">
              Marca la casilla de responsabilidad para continuar.
            </p>
          ) : null}
          {p.errorDeEnvio ? <Aviso action={p.cargaPerdida ? <button type="button" className="font-medium underline" onClick={p.onQuitarArchivo}>Quitar archivo</button> : undefined}>{p.errorDeEnvio}</Aviso> : null}
        </div>
      </Bloque>
    </div>
  );
}
