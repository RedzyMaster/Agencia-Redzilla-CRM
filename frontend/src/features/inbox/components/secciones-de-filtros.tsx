"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { Check, ChevronDown, Layers, Plus, Sparkles, Star, Tags } from "lucide-react";
import { Popover } from "@/components/ui/overlays";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/primitives";
import type { Channel } from "@/features/settings/api/settings.service";
import type { Member } from "@/features/team/types";
import type { Pipeline } from "@/features/pipeline/types";
import { useConteoFavoritos, useConteoPorEtiqueta } from "../hooks/use-inbox";
import { ChannelIcon } from "./channel-icon";
import { FILA, Cantidad, PieDeSeccion, Seccion } from "./panel-de-filtros-base";

/** «Favoritos»: una fila suelta, aparte de los grupos, justo debajo de «Todas». */
export function FilaDeFavoritos({ activa, onClick }: { activa: boolean; onClick: () => void }) {
  const { data } = useConteoFavoritos();
  const n = data?.count ?? 0;
  return (
    <button type="button" data-vista aria-pressed={activa} onClick={onClick} className={FILA}>
      <Star aria-hidden className="size-[18px] shrink-0 text-muted transition-colors group-hover:text-foreground group-aria-pressed:text-current" strokeWidth={1.75} />
      Favoritos
      {n > 0 ? <Cantidad n={n} /> : null}
    </button>
  );
}

/** Los asesores del equipo como filtro: cada uno es un círculo con su foto; se tocan varios a la vez y los elegidos llevan un aro de la marca. */
export function SeccionDeAsesores({ miembros, elegidos, onAlternar, onQuitar, puedeAnadir }: { miembros: Member[]; elegidos: string[]; onAlternar: (id: string) => void; onQuitar: () => void; /** Quien puede invitar gente ve al final un círculo punteado con un «+» que lleva a Ajustes → Equipo. */ puedeAnadir?: boolean }) {
  const activos = miembros.filter((m) => m.isActive);
  if (!activos.length) return null;
  return (
    <Seccion id="asesores" titulo="Asesores" marcadas={elegidos.length} onQuitar={onQuitar}>
      <div role="group" aria-label="Elegir asesores" className="redzy-abanico grid grid-cols-6 gap-y-2 px-0.5 pt-1.5 pb-2">
        {activos.map((m, indice) => {
          const elegido = elegidos.includes(m.userId);
          return (
            <button
              key={m.userId}
              style={{ "--i": indice } as CSSProperties}
              type="button"
              aria-pressed={elegido}
              aria-label={m.name}
              title={m.presence === "OFFLINE" ? m.name : `${m.name} · ${m.presence === "ONLINE" ? "en línea" : "ocupado/a"}`}
              onClick={() => onAlternar(m.userId)}
              className="group grid cursor-pointer place-items-center rounded-lg py-0.5 outline-none focus-visible:outline-2 focus-visible:outline-brand"
            >
              <span className="relative grid size-8 place-items-center">
                <Avatar name={m.name} src={m.avatarUrl} size={28} ring={elegido ? "var(--brand)" : undefined} className={cn("transition", !elegido && "opacity-80 group-hover:opacity-100")} />
                {m.presence !== "OFFLINE" ? (
                  <span aria-hidden className={cn("absolute top-0 right-0 size-2.5 rounded-full ring-2 ring-surface", m.presence === "ONLINE" ? "bg-emerald-500" : "bg-amber-500")} />
                ) : null}
                {elegido ? (
                  <span aria-hidden className="absolute right-0 bottom-0 grid size-3.5 place-items-center rounded-full bg-brand text-white ring-2 ring-surface">
                    <Check className="size-2.5" strokeWidth={3.5} />
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
        {puedeAnadir ? (
          <Link href="/ajustes?tab=equipo" style={{ "--i": activos.length } as CSSProperties} aria-label="Añadir asesor" title="Añadir asesor" className="group grid cursor-pointer place-items-center rounded-lg py-0.5 outline-none focus-visible:outline-2 focus-visible:outline-brand">
            <span className="grid size-8 place-items-center">
              <span className="grid size-7 place-items-center rounded-full border-2 border-dashed border-muted/70 text-muted transition group-hover:border-brand group-hover:text-brand">
                <Plus className="size-3.5" strokeWidth={2.5} />
              </span>
            </span>
          </Link>
        ) : null}
      </div>
    </Seccion>
  );
}

/** Los equipos como filtro: se marcan varios a la vez. */
export function SeccionDeEquipos({ equipos, elegidos, onAlternar, onQuitar }: { equipos: { id: string; name: string; color: string }[]; elegidos: string[]; onAlternar: (id: string) => void; onQuitar: () => void }) {
  if (!equipos.length) return null;
  return (
    <Seccion id="equipos" titulo="Equipos" marcadas={elegidos.length} onQuitar={onQuitar}>
      {equipos.map((e) => (
        <button key={e.id} type="button" aria-pressed={elegidos.includes(e.id)} onClick={() => onAlternar(e.id)} className={FILA}>
          <span aria-hidden className="grid size-[18px] shrink-0 place-items-center">
            <span className="size-2.5 rounded-full" style={{ background: e.color }} />
          </span>
          <span className="min-w-0 flex-1 break-words">{e.name}</span>
        </button>
      ))}
    </Seccion>
  );
}

/** Las etiquetas que se van a filtrar, con su color y cuántos chats tiene cada una: se marcan varias a la vez. */
export function SeccionDeEtiquetas({ etiquetas, elegidas, onAlternar, onQuitar, onEditar }: { onEditar?: () => void; etiquetas: { id: string; name: string; color: string }[] | undefined; elegidas: string[]; onAlternar: (id: string) => void; onQuitar: () => void }) {
  const { data: conteo } = useConteoPorEtiqueta();
  if (!etiquetas?.length && !onEditar) return null;
  return (
    <Seccion id="etiquetas" titulo="Etiquetas" marcadas={elegidas.length} onQuitar={onQuitar} pie={onEditar ? <PieDeSeccion texto="Añadir o Editar" onClick={onEditar} /> : undefined}>
      {(etiquetas ?? []).map((t) => (
        <button key={t.id} type="button" aria-pressed={elegidas.includes(t.id)} onClick={() => onAlternar(t.id)} className={FILA}>
          <span aria-hidden className="grid size-[18px] shrink-0 place-items-center">
            <span className="size-2.5 rounded-full" style={{ background: t.color }} />
          </span>
          <span className="min-w-0 flex-1 truncate">{t.name}</span>
          {conteo?.[t.id] ? <Cantidad n={conteo[t.id]!} /> : null}
        </button>
      ))}
    </Seccion>
  );
}

/**
 * Las etiquetas «del sistema»: las pone la IA sola, en español. Van aparte de las del equipo, con una nota y una chispa
 * del color de cada etiqueta en lugar del punto, para que se distingan a simple vista. Se marcan varias a la vez.
 */
export function SeccionDeEtiquetasDelSistema({ etiquetas, elegidas, onAlternar, onQuitar, onEditar }: { onEditar?: () => void; etiquetas: { id: string; name: string; color: string }[] | undefined; elegidas: string[]; onAlternar: (id: string) => void; onQuitar: () => void }) {
  const { data: conteo } = useConteoPorEtiqueta();
  if (!etiquetas?.length) return null;
  return (
    <Seccion id="sistema" titulo="Etiquetas del sistema" marcadas={elegidas.length} onQuitar={onQuitar} pie={onEditar ? <PieDeSeccion texto="Añadir o Editar" onClick={onEditar} /> : undefined}>
      <p className="px-2.5 pb-1 text-[11.5px] leading-snug text-muted">Las pone Redzy automáticamente. Puedes cambiarles el nombre y el color.</p>
      {etiquetas.map((t) => (
        <button key={t.id} type="button" aria-pressed={elegidas.includes(t.id)} onClick={() => onAlternar(t.id)} className={FILA}>
          <Sparkles aria-hidden className="size-[18px] shrink-0" strokeWidth={2} style={{ color: t.color }} />
          <span className="min-w-0 flex-1 truncate">{t.name}</span>
          {conteo?.[t.id] ? <Cantidad n={conteo[t.id]!} /> : null}
        </button>
      ))}
    </Seccion>
  );
}

/**
 * Los canales y números como un selector desplegable: arriba de todo, dice qué línea se está filtrando («Todos los
 * canales», el nombre de la línea o «2 líneas»). Al abrirlo se marcan una o varias.
 */
export function SeccionDeCanales({ canales, elegidos, onAlternar, onQuitar }: { canales: Channel[]; elegidos: string[]; onAlternar: (id: string) => void; onQuitar: () => void }) {
  const [abierto, setAbierto] = useState(false);
  // Con una sola línea vinculada no hay nada que elegir: el selector no se muestra.
  if (canales.length < 2) return null;
  const marcados = canales.filter((c) => elegidos.includes(c.id));
  const resumen = marcados.length === 0 ? "Todos los canales" : marcados.length === 1 ? marcados[0]!.name : `${marcados.length} líneas`;
  return (
    <section aria-label="Canales y números" className="pb-1.5">
      <Popover
        open={abierto}
        onOpenChange={setAbierto}
        align="start"
        label="Elegir la línea a filtrar"
        className="w-[256px] p-1.5"
        trigger={
          <button
            type="button"
            aria-label={`Canales y números: ${resumen}`}
            className="flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-surface px-3 text-left text-sm font-medium transition hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-brand aria-expanded:border-brand"
          >
            {marcados.length === 1 ? <ChannelIcon type={marcados[0]!.type} className="size-[18px] shrink-0" /> : <Layers aria-hidden className="size-[18px] shrink-0 text-muted" strokeWidth={1.75} />}
            <span className="min-w-0 flex-1 truncate">{resumen}</span>
            {marcados.length > 1 ? <span className="grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] leading-none font-bold text-white">{marcados.length}</span> : null}
            <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted transition-transform", abierto && "rotate-180")} />
          </button>
        }
      >
        <div role="group" aria-label="Líneas">
          <button type="button" aria-pressed={marcados.length === 0} onClick={onQuitar} className={FILA}>
            <Layers aria-hidden className="size-[18px] shrink-0 text-muted group-aria-pressed:text-current" strokeWidth={1.75} />
            <span className="min-w-0 flex-1 truncate">Todos los canales</span>
          </button>
          {canales.map((c) => (
            <button key={c.id} type="button" aria-pressed={elegidos.includes(c.id)} onClick={() => onAlternar(c.id)} title={c.displayIdentifier ? `${c.name} · ${c.displayIdentifier}` : c.name} className={FILA}>
              <ChannelIcon type={c.type} className="size-[18px] shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="truncate">{c.name}</span>
                {c.displayIdentifier ? <span className="truncate text-[11px] text-muted">{c.displayIdentifier}</span> : null}
              </span>
              {elegidos.includes(c.id) ? <Check aria-hidden className="size-4 shrink-0" strokeWidth={2.5} /> : null}
            </button>
          ))}
        </div>
      </Popover>
    </section>
  );
}

/**
 * Las etapas de cada embudo como filtro: se marcan varias a la vez, de uno o de varios embudos. Con más de un embudo, las
 * etapas van agrupadas bajo el nombre de su embudo. Pasa el chat de quien tenga una oportunidad en cualquiera de las elegidas.
 */
export function SeccionDeEtapas({ embudos, elegidas, onAlternar, onQuitar, hrefEditar }: { /** Quien puede editar el embudo ve al final «Añadir o editar etapas», que lleva a Ajustes → Embudo. */ hrefEditar?: string; embudos: Pipeline[] | undefined; elegidas: string[]; onAlternar: (id: string) => void; onQuitar: () => void }) {
  const conEtapas = (embudos ?? []).filter((p) => p.stages?.length);
  if (!conEtapas.length) return null;
  return (
    <Seccion id="etapas" titulo="Etapas" marcadas={elegidas.length} onQuitar={onQuitar} pie={hrefEditar ? <PieDeSeccion texto="Añadir o editar etapas" href={hrefEditar} /> : undefined}>
      {conEtapas.map((p) => (
        <div key={p.id} role="group" aria-label={p.name}>
          {conEtapas.length > 1 ? <p className="truncate px-2.5 pt-1.5 pb-0.5 text-[11px] font-medium text-muted">{p.name}</p> : null}
          {[...p.stages]
            .sort((a, b) => a.position - b.position)
            .map((e) => (
              <button key={e.id} type="button" aria-pressed={elegidas.includes(e.id)} onClick={() => onAlternar(e.id)} title={conEtapas.length > 1 ? `${e.name} · ${p.name}` : e.name} className={FILA}>
                <span aria-hidden className="grid size-[18px] shrink-0 place-items-center">
                  <span className="size-2.5 rounded-full" style={{ background: e.color ?? "var(--color-muted)" }} />
                </span>
                <span className="min-w-0 flex-1 truncate">{e.name}</span>
              </button>
            ))}
        </div>
      ))}
    </Seccion>
  );
}

/** El botón de arriba de la lista: abre la administración de etiquetas (crear, renombrar, colorear, borrar). */
export function BotonAdministrarEtiquetas({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Administrar etiquetas"
      title="Administrar etiquetas"
      className="inline-grid size-10 max-md:size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-foreground/[0.045] text-muted transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-brand"
    >
      <Tags className="size-4" />
    </button>
  );
}
