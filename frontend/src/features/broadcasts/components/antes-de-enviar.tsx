"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Card, Field, Input } from "@/components/ui/primitives";
import { useBiblioteca } from "@/features/inbox/hooks/use-inbox";
import type { MessageTemplate } from "@/features/inbox/types";
import { cn } from "@/lib/utils";
import { useEnviarPrueba } from "../hooks/use-broadcasts";
import { columnasDelArchivo, faltasDeDatos, notasDeVista, origenListo, valoresDeVista, type Borrador } from "../lib/borrador";
import type { OrigenDeHueco, VistaPreviaDeDifusion } from "../types";
import { dolares, entero, linea, RedzyDeDifusion, tarjeta } from "./piezas";
import { VistaMensaje } from "./vista-mensaje";

/** Lo que se le manda al servidor para la prueba; `null` si a la plantilla todavía le falta algo. */
function pruebaDe(b: Borrador, t: MessageTemplate) {
  if (!b.channelId || faltasDeDatos(t, b).length) return null;
  const columnas = columnasDelArchivo(b);
  const variables: Record<string, OrigenDeHueco> = {};
  for (const slot of t.structure.slots) variables[slot.key] = origenListo(slot, b.origenes[slot.key], columnas)!;
  return { channelId: b.channelId, template: { name: t.name, language: t.language }, variables, ...(b.archivoId && t.structure.headerMedia ? { mediaFileId: b.archivoId } : {}) };
}

/** La columna de la derecha en los cuatro pasos: el costo, cómo le llega y enviarse una prueba. */
export function AntesDeEnviar({ borrador, plantilla, vista }: { borrador: Borrador; plantilla: MessageTemplate | undefined; vista: VistaPreviaDeDifusion | undefined }) {
  const biblioteca = useBiblioteca(!!plantilla?.structure.headerMedia && !!borrador.archivoId);
  const archivo = biblioteca.data?.find((a) => a.id === borrador.archivoId) ?? null;
  const prueba = useEnviarPrueba();
  const [pidiendo, setPidiendo] = useState(false);
  const [telefono, setTelefono] = useState("");
  const envio = plantilla ? pruebaDe(borrador, plantilla) : null;
  const costo = vista?.cost;

  return (
    <aside aria-label="Antes de enviar" className="grid min-w-0 content-start gap-3.5 lg:sticky lg:top-4">
      <Card data-testid="costo" className={cn(tarjeta, "p-4 md:p-[18px]")}>
        <header className="mb-2 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-extrabold">Antes de enviar</h2>
            <p className="text-[12.5px] text-muted">Todo en una mirada</p>
          </div>
          <RedzyDeDifusion pose="lista" className="-mt-2 -mr-1" />
        </header>
        <div className="mb-1.5 rounded-2xl bg-linear-to-br from-[#ee3a3f] to-[#a50f14] p-3.5 text-white">
          <p className="text-[12px] text-[#ffd9da]">Costo aproximado</p>
          <p className="font-display text-3xl font-extrabold break-words tabular">{costo ? dolares(costo.usd) : "—"}</p>
          <p className="text-[12px] text-[#ffd9da]">{costo && vista ? `${entero(vista.recipients)} ${vista.recipients === 1 ? "persona" : "personas"} · ${dolares(costo.unit, 4)} cada una` : "Se calcula al elegir a quién va"}</p>
        </div>
        <div className={linea}>
          <span className="text-muted">Personas</span>
          <b>{vista ? entero(vista.recipients) : "—"}</b>
        </div>
        <div className={linea}>
          <span className="text-muted">Límite de Meta</span>
          <b>{vista ? `hasta ${entero(vista.cap)}` : "—"}</b>
        </div>
        <div className={linea}>
          <span className="text-muted">Lo cobra</span>
          <b>Meta, no Redzilla</b>
        </div>
        {costo?.unpriced ? <p className="mt-1 text-[12px] text-muted">{entero(costo.unpriced)} de fuera de Colombia quedan sin estimar.</p> : null}
      </Card>

      <Card className={cn(tarjeta, "p-4 md:p-[18px]")}>
        <h2 className="font-display text-base font-extrabold">Así le llega</h2>
        <div className="mt-2.5">
          {plantilla ? (
            <VistaMensaje template={plantilla} valores={valoresDeVista(plantilla, borrador)} notas={notasDeVista(plantilla, borrador)} archivo={archivo} />
          ) : (
            <p className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-[13px] text-muted">Elige una plantilla para ver el mensaje.</p>
          )}
        </div>
        <Button type="button" variant="secondary" className="mt-2.5 w-full" disabled={!envio} onClick={() => setPidiendo(true)}>
          Enviarme una prueba
        </Button>
        {plantilla && !envio ? <p className="mt-1 text-center text-[12px] text-muted">Disponible cuando el mensaje tenga todos sus datos.</p> : null}
      </Card>

      <Dialog
        open={pidiendo}
        onOpenChange={(v) => !prueba.isPending && setPidiendo(v)}
        title="Enviarme una prueba"
        description="Sale un mensaje de verdad al número que escribas, y Meta lo cobra como cualquier otro. No cuenta como difusión."
        footer={
          <>
            <Button variant="ghost" disabled={prueba.isPending} onClick={() => setPidiendo(false)}>
              Volver
            </Button>
            <Button variant="primary" loading={prueba.isPending} disabled={telefono.trim().length < 7} onClick={() => envio && prueba.mutate({ ...envio, phone: telefono.trim() }, { onSuccess: () => setPidiendo(false) })}>
              Enviar prueba
            </Button>
          </>
        }
      >
        <Field label="Número de WhatsApp" hint="Con el código del país. Por ejemplo: +57 300 123 4567.">
          <Input aria-label="Número para la prueba" inputMode="tel" value={telefono} maxLength={30} onChange={(e) => setTelefono(e.target.value)} />
        </Field>
      </Dialog>
    </aside>
  );
}
