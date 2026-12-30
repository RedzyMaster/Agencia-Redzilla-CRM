"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Aviso, Field, Input, Select, Skeleton } from "@/components/ui/primitives";
import { EmptyState } from "@/components/brand/brand";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { useTemplateManagement, useTemplates } from "@/features/inbox/hooks/use-inbox";
import { filtrarPlantillas, nombreLegible } from "@/features/inbox/lib/plantillas";
import type { MessageTemplate } from "@/features/inbox/types";
import { PlantillaForm } from "@/features/settings/components/plantilla-form";
import { useChannels } from "@/features/settings/hooks/use-settings";
import { cn } from "@/lib/utils";
import { canalesDeEnvio, claveDePlantilla, plantillasDelCanal, type Borrador } from "../lib/borrador";
import { Bloque, Elegir } from "./piezas";

type Categoria = Exclude<Borrador["categoria"], "">;
type Tipo = Exclude<Borrador["tipo"], "">;

export const tipoDe = (t: MessageTemplate): Tipo => t.structure.headerMedia ?? "TEXT";

const CATEGORIAS: { valor: Categoria; dibujo: string; nombre: string; detalle: string }[] = [
  { valor: "MARKETING", dibujo: "📣", nombre: "Marketing", detalle: "Promociones, novedades, invitar a volver" },
  { valor: "UTILITY", dibujo: "🧾", nombre: "Utilidad", detalle: "Avisos de un pedido o una cita. Sin promociones" },
];

const TIPOS: { valor: Tipo; dibujo: string; nombre: string }[] = [
  { valor: "TEXT", dibujo: "💬", nombre: "Solo texto" },
  { valor: "IMAGE", dibujo: "🖼️", nombre: "Con imagen" },
  { valor: "VIDEO", dibujo: "🎬", nombre: "Con video" },
  { valor: "DOCUMENT", dibujo: "📄", nombre: "Con documento" },
];

const contar = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

function Tarjeta({ plantilla: t, activa, onElegir }: { plantilla: MessageTemplate; activa: boolean; onElegir: () => void }) {
  const media = t.structure.headerMedia;
  return (
    <button type="button" aria-pressed={activa} onClick={onElegir} className={cn("min-w-0 rounded-2xl border-[1.5px] bg-surface p-2.5 text-left", activa ? "border-brand ring-2 ring-brand/20" : "border-border hover:border-brand/40")}>
      {media ? (
        <span aria-hidden className="mb-2 grid h-[74px] place-items-center rounded-[10px] bg-linear-to-br from-[#ffd7b0] to-[#ff9a9c] text-2xl">
          {media === "VIDEO" ? "🎬" : media === "IMAGE" ? "🖼️" : "📄"}
        </span>
      ) : null}
      <span className="block text-[13.5px] font-bold break-words">{nombreLegible(t.name)}</span>
      <span className="mt-1 mb-2 line-clamp-2 text-[12px] break-words text-muted">{t.structure.body}</span>
      <span className="mr-1.5 inline-block rounded-full bg-green-100 px-2.5 py-0.5 text-[11.5px] font-bold text-green-900 dark:bg-green-500/15 dark:text-green-200">Aprobada</span>
      <span className="text-[12px] text-muted">
        {contar(t.structure.slots.length, "dato", "datos")} · {contar(t.structure.buttons.length, "botón", "botones")}
      </span>
    </button>
  );
}

/** Paso 1: A nombre y número, B categoría, C tipo y D la plantilla aprobada (o crear una sin salir de aquí). */
export function PasoPlantilla({ borrador, onCambio }: { borrador: Borrador; onCambio: (cambios: Partial<Borrador>) => void }) {
  const canales = useChannels();
  const plantillas = useTemplates();
  const gestion = useTemplateManagement();
  const [busqueda, setBusqueda] = useState("");
  const [creando, setCreando] = useState(false);
  const rol = useActiveAccount()?.role;

  if (canales.isPending || plantillas.isPending) return <div role="status" aria-label="Cargando"><Skeleton className="h-48 rounded-2xl" /></div>;
  if (canales.error || plantillas.error) return <Aviso>No pudimos cargar los números y las plantillas. Recarga la página para intentarlo de nuevo.</Aviso>;

  const numeros = canalesDeEnvio(canales.data);
  const canal = numeros.find((c) => c.id === borrador.channelId);
  const ofrecidas = plantillasDelCanal(plantillas.data, canal);
  const elegida = ofrecidas.find((t) => claveDePlantilla(t) === borrador.plantilla);
  // Sin elegir a mano, se muestra lo de la plantilla elegida o el primer grupo que tenga algo.
  const categoria: Categoria = borrador.categoria || (elegida?.category as Categoria | undefined) || (ofrecidas.some((t) => t.category === "MARKETING") || !ofrecidas.length ? "MARKETING" : "UTILITY");
  const deLaCategoria = ofrecidas.filter((t) => t.category === categoria);
  const tipo: Tipo = borrador.tipo || (elegida ? tipoDe(elegida) : undefined) || TIPOS.find((o) => deLaCategoria.some((t) => tipoDe(t) === o.valor))?.valor || "TEXT";
  const delGrupo = deLaCategoria.filter((t) => tipoDe(t) === tipo);
  const visibles = filtrarPlantillas(delGrupo, { texto: busqueda });
  // Cambiar de grupo suelta la plantilla elegida: nunca se envía una que no está a la vista.
  const agrupar = (cambios: Partial<Borrador>) => onCambio({ categoria, tipo, plantilla: "", origenes: {}, archivoId: null, ...cambios });

  if (!numeros.length) {
    return (
      <EmptyState
        compact
        title="No hay un número de WhatsApp conectado"
        description="Para enviar una difusión hace falta un número de WhatsApp conectado. Un propietario o administrador lo conecta en Ajustes → Canales."
        action={rol === "OWNER" || rol === "ADMIN" ? <Link href="/ajustes?tab=canales" className={buttonVariants({ variant: "secondary", size: "sm" })}>Ir a Ajustes → Canales</Link> : null}
      />
    );
  }

  return (
    <div className="grid gap-3.5">
      <Bloque letra="A" titulo="Nombre y número">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nombre de la difusión" hint="Solo lo ve tu equipo; también sale en el chat de cada persona.">
            <Input value={borrador.name} maxLength={120} placeholder="Por ejemplo: Promo de diciembre" onChange={(e) => onCambio({ name: e.target.value })} aria-label="Nombre de la difusión" />
          </Field>
          <Field label="Sale desde el número" hint="Desde este número sale el mensaje.">
            <Select
              aria-label="Número de WhatsApp"
              value={borrador.channelId}
              // Al cambiar de número se elige la plantilla de nuevo: lo que se puso para la anterior no se arrastra.
              onChange={(e) => onCambio({ channelId: e.target.value, categoria: "", tipo: "", plantilla: "", origenes: {}, archivoId: null })}
            >
              <option value="">Elige un número</option>
              {numeros.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Bloque>

      <Bloque letra="B" titulo="Categoría">
        <div role="group" aria-label="Categoría" className="grid gap-2.5 sm:grid-cols-2">
          {CATEGORIAS.map((c) => (
            <Elegir key={c.valor} activa={categoria === c.valor} dibujo={c.dibujo} nombre={c.nombre} detalle={c.detalle} onClick={() => categoria !== c.valor && agrupar({ categoria: c.valor, tipo: "" })} />
          ))}
        </div>
      </Bloque>

      <Bloque letra="C" titulo="Tipo">
        <div role="group" aria-label="Tipo" className="grid grid-cols-3 gap-2 md:gap-2.5">
          {TIPOS.filter((o) => o.valor !== "DOCUMENT" || ofrecidas.some((t) => tipoDe(t) === "DOCUMENT")).map((o) => (
            <Elegir key={o.valor} activa={tipo === o.valor} dibujo={o.dibujo} nombre={o.nombre} onClick={() => tipo !== o.valor && agrupar({ tipo: o.valor })} />
          ))}
        </div>
      </Bloque>

      <Bloque letra="D" titulo="Plantilla aprobada por Meta">
        {!canal ? (
          <p className="rounded-xl bg-surface-2 px-4 py-6 text-center text-[13px] text-muted">Elige primero el número de WhatsApp para ver sus plantillas.</p>
        ) : (
          <div className="space-y-2.5">
            {delGrupo.length > 6 ? (
              <div className="relative">
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                <Input type="search" aria-label="Buscar plantilla" placeholder="Buscar por nombre o por texto" className="pl-9" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
              </div>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
              {gestion.data?.canManage ? (
                <button type="button" onClick={() => setCreando(true)} className="flex min-h-[132px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-brand bg-brand-soft/30 p-3 text-center text-brand sm:min-h-[170px]">
                  <Plus aria-hidden className="size-8" />
                  <span className="text-[13.5px] font-bold">Crear plantilla nueva</span>
                  <span className="text-[12px] text-muted">Meta la aprueba antes de usarla</span>
                </button>
              ) : null}
              {visibles.map((t) => (
                <Tarjeta key={t.id} plantilla={t} activa={claveDePlantilla(t) === borrador.plantilla} onElegir={() => onCambio({ categoria, tipo, plantilla: claveDePlantilla(t), ...(claveDePlantilla(t) === borrador.plantilla ? {} : { origenes: {}, archivoId: null }) })} />
              ))}
            </div>
            {!ofrecidas.length ? (
              <p className="rounded-xl bg-surface-2 px-4 py-5 text-center text-[13px] text-muted">
                Este número no tiene plantillas aprobadas que Redzy sepa enviar. Un propietario o administrador puede traerlas desde Meta en Ajustes → Plantillas, con «Actualizar plantillas».
              </p>
            ) : !delGrupo.length ? (
              <p className="text-center text-[13px] text-muted">No hay plantillas aprobadas de esta categoría y tipo. Prueba con otra opción.</p>
            ) : !visibles.length ? (
              <p className="text-center text-[13px] break-words text-muted">Ninguna plantilla coincide con «{busqueda.trim()}».</p>
            ) : null}
          </div>
        )}
      </Bloque>

      {/* Se crea en una ventana encima: lo que ya se llenó de la difusión no se pierde. */}
      {gestion.data?.canManage ? <PlantillaForm open={creando} onOpenChange={setCreando} accounts={gestion.data.accounts} inicial={{ category: categoria, headerType: tipo === "TEXT" ? "NONE" : tipo }} /> : null}
    </div>
  );
}
