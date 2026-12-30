"use client";

import { Aviso, Field, Input, Skeleton } from "@/components/ui/primitives";
import { nombreLegible } from "@/features/inbox/lib/plantillas";
import type { MessageTemplate } from "@/features/inbox/types";
import { useOpcionesDeAudiencia } from "../hooks/use-opciones-audiencia";
import { destinoDe, hoyEnColombia, type ArchivoConfirmado, type Borrador } from "../lib/borrador";
import { esCargaPerdida, TEXTO_CARGA_PERDIDA, textoDeTope } from "../lib/errores";
import { type FaltaDeDifusion, type VistaPreviaDeDifusion } from "../types";
import { motivosDeFuera } from "./paso-audiencia";
import { Bloque, dolares, Elegir, entero, linea, personas } from "./piezas";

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

function Fila({ titulo, testId, children }: { titulo: string; testId?: string; children: React.ReactNode }) {
  return (
    <div className={linea}>
      <dt className="shrink-0 text-muted">{titulo}</dt>
      <dd data-testid={testId} className="min-w-0 text-right font-semibold break-words">
        {children}
      </dd>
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
          <dl aria-label="Resumen">
            <Fila titulo="Difusión">{p.borrador.name.trim()}</Fila>
            <Fila titulo="Número">{p.nombreDelCanal}</Fila>
            <Fila titulo="Categoría">{p.plantilla.category === "MARKETING" ? "Marketing" : "Utilidad"}</Fila>
            <Fila titulo="Plantilla">{nombreLegible(p.plantilla.name)}</Fila>
            <Fila titulo="Va a" testId="audiencia">
              {destino.todos ? <span className="rounded-lg bg-warning/15 px-2 py-0.5">Todos los contactos</span> : destino.grupo || <Destino filtros={destino.filtros} archivo={destino.archivo} />}
            </Fila>
            <Fila titulo="Personas" testId="destinatarios">
              {vista ? personas(vista.recipients) : "…"}
            </Fila>
            {vista ? (
              <Fila titulo="Quedan fuera" testId="fuera">
                {fuera.length ? `${personas(Object.values(vista.excluded).reduce((n, x) => n + (x ?? 0), 0))}: ${fuera.join(", ")}` : "Nadie queda fuera"}
              </Fila>
            ) : null}
            <Fila titulo="Costo aproximado">{vista?.cost ? dolares(vista.cost.usd) : "—"}</Fila>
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
