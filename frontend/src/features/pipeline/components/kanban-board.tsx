"use client";

import { useEffect, useRef, useState } from "react";
import { closestCenter, DndContext, DragOverlay, MouseSensor, rectIntersection, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { arrayMove, horizontalListSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Archive, ChevronDown, ChevronDown as FlechaAbajo, ChevronUp, ChevronsUp, CircleCheck, CircleX, ListChecks, ChevronLeft, ChevronRight, ChevronsLeft, ArrowUpDown, ChevronsRight, PanelLeftClose, PanelLeftOpen, Plus, Star } from "lucide-react";
import confetti from "./confetti";
import { Avatar } from "@/components/ui/primitives";
import { DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger } from "@/components/ui/overlays";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { useMemberMap } from "@/features/team";
import { formatPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMoveOpportunity, usePipelineMutations } from "../hooks/use-pipeline";
import type { Board, BoardCard, BoardQuery, Stage } from "../types";
import { CloseDealDialog } from "./close-deal-dialog";
import { BotonAgregarColumna, MenuDeColumna } from "./menu-de-columna";
import { MenuDeTarjeta } from "./menu-de-tarjeta";
import { BarraDeSeleccion } from "./barra-de-seleccion";
import { avisosDeTarjeta } from "./ultimo-mensaje";
import { useAjusteLocal } from "../hooks/use-ajuste-local";

interface AccionesDeTarjeta {
  /** Abre el chat en el panel lateral, sin salir del embudo. */
  onVerChat: (card: BoardCard) => void;
  /** Abre el chat con la ficha del contacto desplegada (o la página del contacto si no tiene chat). */
  onInfo: (card: BoardCard) => void;
  /** Cuándo terminó el último arrastre: un clic justo después de soltar no abre el chat. */
  ultimoArrastre: () => number;
  /** Dónde lleva el nombre: la ficha del contacto, con la vuelta marcada para regresar a este embudo. */
  chatAbiertoId: string | null;
  /** Contactos marcados con la casilla (para actuar sobre varios a la vez). */
  marcados: Set<string>;
  onMarcar: (id: string) => void;
  /** La tarjeta que acaba de cambiar de columna: cae con una animación breve. */
  recienMovida: string | null;
  /** Vista compacta: cada tarjeta ocupa solo un par de líneas. */
  compacta: boolean;
}

/**
 * La tarjeta se agarra desde cualquier parte para arrastrarla (el arrastre empieza al mover unos píxeles,
 * así que pulsar el nombre o «Ver chat» sigue funcionando como un clic normal).
 */
function Card({ card, overlay, acciones, abierta, libre }: { card: BoardCard; overlay?: boolean; acciones: AccionesDeTarjeta; /** Columna libre (de proceso): la tarjeta no muestra dinero. */ libre?: boolean; /** ¿Está en una columna abierta? (en Ganado y Perdido no hay avisos) */ abierta: boolean }) {
  const members = useMemberMap();
  const asesorId = card.conversation?.assigneeId ?? card.ownerId;
  const asesor = asesorId ? members.get(asesorId) : undefined;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: card.id, data: card });
  const telefono = formatPhone(card.person.identifiers.find((i) => i.type === "PHONE")?.value);
  // Solo el nombre del cliente y, si tiene, su usuario de WhatsApp. El teléfono solo sale cuando no hay ni nombre ni usuario.
  const usuario = card.waUsername ? `@${card.waUsername}` : null;
  const nombre = card.person.name ?? usuario ?? (telefono || card.title);
  // Segunda línea: el @usuario de WhatsApp o, si no tiene, el número de celular (sin repetir lo que ya es el título).
  const subLinea = [usuario, telefono].find((x) => x && x !== nombre) ?? null;
  // La tarjeta del contacto cuya hoja de vida está abierta a la derecha.
  const chatAbierto = acciones.chatAbiertoId === card.personId;
  // La tarjeta elegida (con su hoja de vida abierta) se pinta de color, con letra blanca y un resplandor suave.
  const activa = chatAbierto && !overlay;
  const resumen = card.conversation?.summary?.trim();
  const [verEtiquetas, setVerEtiquetas] = useState(false);
  const etiquetas = card.person.tags;
  const marcado = acciones.marcados.has(card.id);
  const compacta = acciones.compacta;
  const hayMarcados = acciones.marcados.size > 0;
  // R1 · En el Básico no hay seguimientos: ni «Sin tarea» ni «Tarea vencida».
  const sinTareas = useActiveAccount()?.basico;
  const { avisos, nivel } = avisosDeTarjeta(card, abierta, undefined, sinTareas);
  // Con aviso (vista normal) la tarjeta se enmarca en un tono pastel con la etiqueta arriba y el contenido en un panel blanco.
  const marco = !compacta && abierta;
  const motivo = avisos.filter((x) => x.tono !== "gris");

  // Un clic rápido en cualquier parte de la tarjeta abre su chat. Los enlaces, botones y menús conservan lo suyo.
  function abrir(e: { target: EventTarget | null }) {
    if (overlay) return;
    if ((e.target as HTMLElement).closest("a,button,input,label,[role=menuitem],[role=dialog]")) return;
    if (Date.now() - acciones.ultimoArrastre() < 300) return;
    // Con contactos marcados, un clic en la tarjeta la marca o desmarca en vez de abrir el chat.
    if (hayMarcados) return acciones.onMarcar(card.id);
    // Un clic abre la hoja de vida del contacto en un panel a la derecha; desde allí se abre el chat.
    acciones.onVerChat(card);
  }

  return (
    <div
      ref={overlay ? undefined : setNodeRef}
      {...(overlay ? {} : listeners)}
      {...(overlay ? {} : attributes)}
      data-card={card.id}
      data-activa={activa ? "" : undefined}
      onClick={abrir}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter") abrir(e);
        // Espacio marca o desmarca la tarjeta (las flechas la recorren: ver el tablero).
        else if (e.key === " " && !overlay) {
          e.preventDefault();
          acciones.onMarcar(card.id);
        }
      }}
      className={cn(
        "group relative cursor-pointer rounded-lg border bg-surface transition select-none active:cursor-grabbing",
        marco ? "p-0" : "p-2.5",
        "border-border-input/50",
        // El color vive solo en la franja de arriba; el resto de la tarjeta es blanco y llena todo el ancho.
        marco && !activa && (nivel === 2 ? "border-danger/25" : nivel === 1 ? "border-warning/30" : "border-success/25"),
        marcado && "border-brand bg-brand-soft/40 ring-2 ring-brand/30",
        acciones.recienMovida === card.id && "animate-tarjeta-cae motion-reduce:animate-none",
        "outline-none focus-visible:ring-2 focus-visible:ring-brand/50",
        activa && "border-transparent bg-brand text-white shadow-[0_18px_30px_-12px_rgb(225_29_46/0.7)] hover:border-transparent",
        isDragging && !overlay && "opacity-30",
        overlay && "rotate-2 cursor-grabbing shadow-pop",
      )}
    >
      {/* Franja de urgencia (solo en la vista normal): sale sola de los avisos de la tarjeta. */}
      {marco ? (
        <div data-urgencia={nivel === 2 ? "urgente" : nivel === 1 ? "atencion" : "aldia"} className={cn("flex items-center gap-1.5 rounded-t-[7px] px-2.5 py-1.5 text-[10.5px]", activa ? "text-white" : nivel === 2 ? "bg-danger/[0.2] text-danger" : nivel === 1 ? "bg-warning/[0.25] text-warning" : "bg-success/[0.2] text-success")}>
          {nivel === 2 ? <ChevronsUp className="size-4 shrink-0" strokeWidth={2.6} /> : nivel === 1 ? <ChevronUp className="size-4 shrink-0" strokeWidth={2.6} /> : <FlechaAbajo className="size-4 shrink-0" strokeWidth={2.6} />}
          <span className="shrink-0 font-extrabold tracking-wider uppercase">{nivel === 2 ? "Urgente" : nivel === 1 ? "Atención" : "Al día"}</span>
          <span className={cn("min-w-0 truncate font-medium", activa ? "text-white/85" : "opacity-80")} title={motivo.map((x) => x.titulo).join(" · ")}>
            · {motivo.map((x) => x.texto).join(" · ") || (nivel === 1 ? "lleva días en esta etapa" : "sin pendientes")}
          </span>
        </div>
      ) : null}
      <div className={marco ? "p-2.5" : undefined}>
      <div className="flex items-start gap-2.5">
        <div className="relative shrink-0">
          <Avatar name={nombre} size={30} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="block min-w-0 text-[13.5px] leading-tight font-bold break-words [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden" title={nombre}>
              {nombre}
            </span>
            {card.favorite ? <Star role="img" aria-label="Favorito" className="size-3.5 shrink-0 fill-warning text-warning" /> : null}
          </div>
          {subLinea ? (
            <p className={cn("truncate text-[11px] tabular", activa ? "text-white/80" : "text-muted")} title={subLinea.startsWith("@") ? "Usuario de WhatsApp" : "Número de celular"}>
              {subLinea}
            </p>
          ) : null}
        </div>
        {overlay ? null : <MenuDeTarjeta card={card} sinValor={libre} onInfo={() => acciones.onInfo(card)} />}
      </div>

      {/* El resumen que Redzy hizo del cliente (solo en la vista normal). */}
      {!compacta && resumen ? <p data-card-cuerpo className={cn("mt-2 line-clamp-3 text-[12.5px] leading-snug", activa ? "text-white/90" : "text-muted")}>{resumen}</p> : null}

      {/* Todas las tarjetas traen lo mismo: asesor y tiempo en la etapa. */}
      <div data-card-cuerpo={!resumen || compacta ? "" : undefined} className="mt-2 flex items-center gap-2 text-[12px]">
        {card.score != null ? <span className="rounded bg-surface-2 px-1.5 text-[11px] font-semibold text-muted">{card.score} pts</span> : null}
        {compacta && avisos.some((a) => a.tono !== "gris") ? <span aria-label={avisos[0].texto} title={avisos.map((a) => a.texto).join(" · ")} className={cn("size-2 shrink-0 rounded-full", nivel === 2 ? "bg-danger" : "bg-warning")} /> : null}
        {compacta ? null : etiquetas.length ? (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-[11px]">
            {(verEtiquetas ? etiquetas : etiquetas.slice(0, 2)).map((t) => (
              <span key={t.tag.id} className="max-w-[110px] truncate rounded-md px-1.5 py-0.5 font-semibold" style={activa ? { background: "rgb(255 255 255 / 0.22)", color: "#fff" } : { background: `${t.tag.color}26`, color: t.tag.color }} title={t.tag.name}>
                {t.tag.name}
              </span>
            ))}
            {etiquetas.length > 2 ? (
              <button
                type="button"
                aria-expanded={verEtiquetas}
                aria-label={`Etiquetas (${etiquetas.length})`}
                onClick={() => setVerEtiquetas((v) => !v)}
                className={cn("inline-flex cursor-pointer items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold", activa ? "bg-white/20 text-white" : "bg-surface-2 text-muted hover:text-foreground")}
              >
                {verEtiquetas ? "menos" : `+${etiquetas.length - 2}`} <ChevronDown className={cn("size-3 transition", verEtiquetas && "rotate-180")} />
              </button>
            ) : null}
          </div>
        ) : null}
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          {card.archived ? <Archive role="img" aria-label="Archivado" className="size-3.5 text-warning" /> : null}
          <span className={cn("text-[11.5px]", activa ? "text-white/85" : card.isStale ? "font-semibold text-warning" : "text-muted")} title={`${asesor ? `Asesor: ${asesor.name}` : "Sin asesor"} · ${card.isStale ? "lleva más días de los esperados en esta etapa" : "tiempo en esta etapa"}`}>
            {card.daysInStage === 0 ? "Hoy" : `${card.daysInStage} d`}<span className="sr-only"> en la etapa</span>
          </span>
        </span>
      </div>
      </div>
    </div>
  );
}

/**
 * Dos formas de agarrar: la tarjeta se arrastra al mover unos píxeles; la columna, desde su franja «Mover columna»
 * (`data-manija-columna`), sin esperar. dnd-kit solo deja un sensor por tipo de evento, así que cada sensor decide su condición de
 * arranque según el punto pulsado.
 */
const enManija = (e: Event) => !!(e.target as HTMLElement | null)?.closest("[data-manija-columna]");
class RatonDelTablero extends MouseSensor {
  constructor(props: ConstructorParameters<typeof MouseSensor>[0]) {
    super({ ...props, options: { ...props.options, activationConstraint: { distance: enManija(props.event) ? 4 : 6 } } });
  }
}
class DedoDelTablero extends TouchSensor {
  constructor(props: ConstructorParameters<typeof TouchSensor>[0]) {
    super({ ...props, options: { ...props.options, activationConstraint: enManija(props.event) ? { distance: 4 } : { delay: 220, tolerance: 8 } } });
  }
}

/** Una tarjeta solo cae en una columna; una columna solo se coloca entre columnas. */
const colisiones: CollisionDetection = (args) => {
  const esColumna = args.active.data.current?.type === "column";
  const soloDelTipo = args.droppableContainers.filter((c) => (c.data.current?.type === "column") === esColumna);
  return esColumna ? closestCenter({ ...args, droppableContainers: soloDelTipo }) : rectIntersection({ ...args, droppableContainers: soloDelTipo });
};

/** Cómo se ordenan las tarjetas de una columna (por defecto, las que llevan más tiempo en la etapa van primero). */
const ORDENES = [
  { key: "antiguas", label: "Más antiguas en la etapa primero" },
  { key: "recientes", label: "Más recientes primero" },
  { key: "valor", label: "Mayor valor primero" },
  { key: "sinrespuesta", label: "Esperando respuesta primero" },
] as const;
type Orden = (typeof ORDENES)[number]["key"];

function ordenar(cards: BoardCard[], orden: Orden): BoardCard[] {
  if (orden === "antiguas") return cards;
  const copia = [...cards];
  if (orden === "recientes") return copia.sort((a, b) => +new Date(b.stageEnteredAt) - +new Date(a.stageEnteredAt));
  if (orden === "valor") return copia.sort((a, b) => b.value - a.value);
  // Los que escribieron y siguen sin respuesta, del que lleva más esperando al que menos; después, el resto.
  const espera = (c: BoardCard) => (c.lastMessage?.senderType === "CONTACT" && c.lastMessage.type !== "NOTE" ? +new Date(c.lastMessage.createdAt) : Infinity);
  return copia.sort((a, b) => espera(a) - espera(b));
}

/** Color y avance de cada columna, como los iconos de estado de un tablero: vacío → medio → casi lleno → ganado. */
const AVANCES = [
  { color: "#f97316", fraccion: 0 },
  { color: "#3b82f6", fraccion: 0.25 },
  { color: "#8b5cf6", fraccion: 0.5 },
  { color: "#eab308", fraccion: 0.75 },
  { color: "#06b6d4", fraccion: 0.75 },
];
/** El color de la columna (el del icono): tiñe su cabecera y la franja cuando se contrae. */
function colorDeColumna(kind: Stage["kind"], indice: number) {
  return kind === "WON" ? "#22c55e" : kind === "LOST" ? "#ef4444" : AVANCES[Math.min(indice, AVANCES.length - 1)]!.color;
}
/** Mezcla suave del color de la columna con el fondo. */
const pastel = (color: string, p: number) => `color-mix(in srgb, ${color} ${p}%, var(--color-surface, #fff))`;

function IconoDeColumna({ kind, indice, className }: { kind: Stage["kind"]; indice: number; className?: string }) {
  if (kind === "WON") return <CircleCheck className={className} style={{ color: "#22c55e" }} strokeWidth={2.2} />;
  if (kind === "LOST") return <CircleX className={className} style={{ color: "#ef4444" }} strokeWidth={2.2} />;
  const { color, fraccion } = AVANCES[Math.min(indice, AVANCES.length - 1)]!;
  const a = fraccion * 2 * Math.PI;
  const x = 12 + 4.6 * Math.sin(a);
  const y = 12 - 4.6 * Math.cos(a);
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} style={{ color }}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.2" />
      {fraccion > 0 ? <path d={`M12 12 L12 7.4 A4.6 4.6 0 ${fraccion > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`} fill="currentColor" /> : null}
    </svg>
  );
}

function Column({ indice, col, children, onAnadir, edicion, marcadas, onMarcarTodas, colapsada, animarColapso, onColapsar, orden, onOrden }: { /** Recién contraída o expandida: se anima el cambio de ancho. */ animarColapso?: boolean; /** Lugar de la columna en el tablero (0 = la primera). */ indice: number; /** Orden elegido para esta columna. */ orden: Orden; onOrden: (o: Orden) => void; /** Columna contraída a una barra angosta (se recuerda en este navegador). */ colapsada: boolean; onColapsar: () => void; col: Board["columns"][number]; /** Cuántas de sus tarjetas están marcadas. */ marcadas: number; onMarcarTodas: (marcar: boolean) => void; children: React.ReactNode; onAnadir?: () => void; /** Solo quien administra: el ⋮ y el arrastre para reordenar la columna. */ edicion?: { otrasAbiertas: Stage[]; abiertasEnTotal: number } }) {
  const { setNodeRef, isOver } = useDroppable({ id: col.stage.id, data: { type: "stage" } });
  const { setNodeRef: setColumnaRef, listeners: manija, transform, transition, isDragging } = useSortable({ id: `col:${col.stage.id}`, data: { type: "column" }, disabled: !edicion });
  // Todas las columnas van en gris neutro (sin color por etapa).
  const kindTone = "bg-foreground/[0.03]";
  if (colapsada) {
    return (
      <div ref={setColumnaRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn("flex w-14 shrink-0 flex-col overflow-hidden rounded-2xl border border-border-input/40 bg-surface shadow-card", animarColapso && "animate-columna-cierra motion-reduce:animate-none")} data-columna={col.stage.name} data-colapsada="">
        
        <div ref={setNodeRef} style={{ backgroundColor: pastel(colorDeColumna(col.stage.kind, indice), 14) }} className={cn("flex flex-1 flex-col items-center gap-2.5 py-3 transition", isOver && "bg-brand-soft ring-2 ring-brand/40 ring-inset")}>
          <button type="button" onClick={onColapsar} aria-label={`Expandir la columna ${col.stage.name}`} title="Expandir columna" className="grid size-8 cursor-pointer place-items-center rounded-full text-muted transition hover:bg-foreground/10 hover:text-foreground">
            <PanelLeftOpen className="size-4" />
          </button>
          <IconoDeColumna kind={col.stage.kind} indice={indice} className="size-[18px] shrink-0" />
          <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-[11.5px] font-bold text-muted tabular">
            {col.count}
          </span>
          <span className="rotate-180 text-[13px] font-bold [writing-mode:vertical-rl]">{col.stage.name}</span>
        </div>
      </div>
    );
  }
  return (
    <div
      ref={setColumnaRef}
      style={{ transform: CSS.Translate.toString(transform), transition: transition }}
      className={cn("group/col flex w-[288px] shrink-0 flex-col overflow-hidden rounded-xl bg-surface-2/60 ring-1 ring-border/70", animarColapso && "animate-columna-abre motion-reduce:animate-none", isDragging && "relative z-30 opacity-90 shadow-pop ring-2 ring-brand/40")}
      data-columna={col.stage.name}
    >
      {/* La cabecera entera sirve para mover la columna: se pulsa en un espacio libre y se arrastra, sin esperar. */}
      <div
        {...(edicion ? manija : {})}
        {...(edicion ? { "data-manija-columna": "", role: "button", "aria-label": `Mover la columna ${col.stage.name}`, title: "Arrastra la cabecera para mover la columna" } : {})}
        style={{ backgroundColor: pastel(colorDeColumna(col.stage.kind, indice), 14), borderBottom: `1px solid ${pastel(colorDeColumna(col.stage.kind, indice), 28)}` }}
        className={cn("px-3 pt-2.5 pb-2", edicion && "touch-none select-none", edicion && (isDragging ? "cursor-grabbing" : "cursor-grab"))}
      >
        <div className="flex items-center gap-2">
          <IconoDeColumna kind={col.stage.kind} indice={indice} className="size-[18px] shrink-0" />
          <h3 className="min-w-0 truncate text-[14px] font-bold">{col.stage.name}</h3>
          {/* Arriba: Seleccionar · Ordenar · Editar (el lápiz y el ⋮ los trae el menú de la columna). */}
          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            {col.cards.length > 0 ? (
              <button
                type="button"
                role="checkbox"
                aria-checked={marcadas === 0 ? false : marcadas === col.cards.length ? true : "mixed"}
                onClick={() => onMarcarTodas(marcadas !== col.cards.length)}
                aria-label={`Marcar todos los de ${col.stage.name}`}
                title={marcadas === col.cards.length ? "Quitar la selección de esta columna" : "Marcar todos los de esta columna"}
                className={cn("grid size-7 shrink-0 cursor-pointer place-items-center rounded-full transition hover:bg-foreground/10", marcadas > 0 ? "text-brand" : "text-muted hover:text-foreground", false)}
              >
                <ListChecks className="size-4" />
              </button>
            ) : null}
               <DropdownMenu>
                  <DropdownTrigger asChild>
                    <button type="button" aria-label={`Ordenar la columna ${col.stage.name}`} title={orden === "antiguas" ? "Ordenar esta columna" : `Orden: ${ORDENES.find((o) => o.key === orden)?.label}`} className={cn("inline-flex cursor-pointer items-center gap-1 rounded-md text-[12px] font-semibold transition hover:bg-foreground/10 hover:text-foreground", orden === "antiguas" ? "size-7 justify-center text-muted" : "bg-brand-soft px-2 py-1 text-brand")}>
                      <ArrowUpDown className="size-4" />
                      {orden === "antiguas" ? <span className="sr-only">Ordenar</span> : ORDENES.find((o) => o.key === orden)?.label.replace(" primero", "")}
                    </button>
                  </DropdownTrigger>
                  <DropdownContent align="end">
                    {ORDENES.map((o) => (
                      <DropdownItem key={o.key} onSelect={() => onOrden(o.key)}>
                        {o.key === orden ? "✓ " : ""}
                        {o.label}
                      </DropdownItem>
                    ))}
                  </DropdownContent>
                </DropdownMenu>
          </div>
          {edicion ? <span className="flex items-center"><MenuDeColumna stage={col.stage} cards={col.cards} otrasAbiertas={edicion.otrasAbiertas} abiertasEnTotal={edicion.abiertasEnTotal} /></span> : null}
        </div>
        {/* Abajo: cuántos contactos hay y el botón de contraer la columna. */}
        <div className="mt-1 flex items-center justify-between gap-2 text-[12px] text-muted tabular">
          <b className="text-[13px] font-bold text-muted">{col.count} {col.count === 1 ? "contacto" : "contactos"}</b>
          <button type="button" onClick={onColapsar} aria-label={`Contraer la columna ${col.stage.name}`} title="Contraer columna" className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full text-muted transition hover:bg-foreground/10 hover:text-foreground">
            <PanelLeftClose className="size-4" />
          </button>
        </div>
      </div>
      <div ref={setNodeRef}
        className={cn("scroll-thin min-h-0 flex-1 space-y-2.5 overflow-y-auto border-t border-border p-2.5 transition", kindTone, isOver && "bg-brand-soft ring-2 ring-brand/40 ring-inset")}>
        {children}
        {col.cards.length === 0 ? <p className="rounded-xl border border-dashed border-border-input/60 py-8 text-center text-[12.5px] text-muted">Arrastra aquí</p> : null}
      </div>
      {/* Al pie de cada columna: sumar contactos a esa etapa. */}
      {onAnadir ? (
        <div className={cn("p-2.5 pt-0", kindTone)}>
          <button
            type="button"
            onClick={onAnadir}
            aria-label={`Añadir a ${col.stage.name}`}
            title="Añadir contactos a esta columna"
            className="flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-foreground/[0.05] text-[13px] font-semibold text-muted transition hover:bg-foreground/10 hover:text-foreground"
          >
            <Plus className="size-4" /> Agregar contacto
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function KanbanBoard({ board, query, onVerChat, onInfo, chatAbiertoId, onAnadir, puedeEditarColumnas, compacta }: {
  /** Vista compacta (se recuerda en este navegador). */
  compacta: boolean;
  /** Dueño y administrador: agregar, renombrar y eliminar columnas. */
  puedeEditarColumnas?: boolean; board: Board; query: BoardQuery; /** Abre «Añadir» en la columna; sin él (observador) no hay botón. */ onAnadir?: (stage: Board["columns"][number]["stage"]) => void } & Omit<AccionesDeTarjeta, "ultimoArrastre" | "marcados" | "onMarcar" | "compacta" | "recienMovida">) {
  const move = useMoveOpportunity(query);
  // Ratón: arrastra al mover 6 píxeles. Dedo: hay que mantener pulsado un momento, para que deslizar siga desplazando la pantalla.
  const sensors = useSensors(useSensor(RatonDelTablero), useSensor(DedoDelTablero));
  const { reorderStages } = usePipelineMutations();
  const [active, setActive] = useState<BoardCard | null>(null);
  // Contactos marcados con la casilla; los que ya no están en el tablero (filtros, movidos) se descartan solos.
  const [marcadosIds, setMarcados] = useState<Set<string>>(new Set());
  const todas = board.columns.flatMap((c) => c.cards);
  const elegidas = todas.filter((c) => marcadosIds.has(c.id));
  const marcados = new Set(elegidas.map((c) => c.id));
  useEffect(() => {
    if (!marcadosIds.size) return;
    const alSoltarTecla = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && !document.querySelector("[role=dialog],[role=menu]") && setMarcados(new Set());
    window.addEventListener("keydown", alSoltarTecla);
    return () => window.removeEventListener("keydown", alSoltarTecla);
  }, [marcadosIds.size]);
  // Columnas contraídas: se recuerdan en este navegador, por columna.
  const [contraidasTxt, guardarContraidas] = useAjusteLocal("redzy.embudo.colapsadas", "[]");
  const contraidas = new Set<string>((() => { try { return JSON.parse(contraidasTxt) as string[]; } catch { return []; } })());
  // La columna que se acaba de contraer o expandir se anima un momento (no al cargar la página).
  const [animandoColapso, setAnimandoColapso] = useState<string | null>(null);
  const alternarColapso = (id: string) => {
    setAnimandoColapso(id);
    setTimeout(() => setAnimandoColapso((a) => (a === id ? null : a)), 400);
    const n = new Set(contraidas);
    if (n.has(id)) n.delete(id); else n.add(id);
    guardarContraidas(JSON.stringify([...n]));
  };
  // Orden de cada columna: se recuerda en este navegador.
  const [ordenesTxt, guardarOrdenes] = useAjusteLocal("redzy.embudo.orden", "{}");
  const ordenes: Record<string, Orden> = (() => { try { return JSON.parse(ordenesTxt) as Record<string, Orden>; } catch { return {}; } })();
  // La tarjeta que acaba de caer en otra columna se anima un momento.
  const [recienMovida, setRecienMovida] = useState<string | null>(null);
  const destacar = (id: string) => {
    setRecienMovida(id);
    setTimeout(() => setRecienMovida((actual) => (actual === id ? null : actual)), 900);
  };
  // Con una tarjeta enfocada (Tab), las flechas recorren el tablero: arriba/abajo dentro de la columna, izquierda/derecha entre columnas.
  function navegarConFlechas(e: React.KeyboardEvent<HTMLElement>) {
    const t = e.target as HTMLElement;
    if (!t.matches("[data-card]") || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const columna = t.closest<HTMLElement>("[data-columna]");
    if (!columna) return;
    e.preventDefault();
    const tarjetas = [...columna.querySelectorAll<HTMLElement>("[data-card]")];
    const i = tarjetas.indexOf(t);
    let destino: HTMLElement | undefined;
    if (e.key === "ArrowDown") destino = tarjetas[i + 1];
    else if (e.key === "ArrowUp") destino = tarjetas[i - 1];
    else {
      const columnas = [...(t.closest("[data-franja-tablero]")?.querySelectorAll<HTMLElement>("[data-columna]:not([data-colapsada])") ?? [])];
      const paso = e.key === "ArrowRight" ? 1 : -1;
      for (let k = columnas.indexOf(columna) + paso; k >= 0 && k < columnas.length; k += paso) {
        const lista = columnas[k].querySelectorAll<HTMLElement>("[data-card]");
        if (lista.length) {
          destino = lista[Math.min(i, lista.length - 1)];
          break;
        }
      }
    }
    destino?.focus();
    destino?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  const alternarMarca = (id: string) => setMarcados((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const [closing, setClosing] = useState<{ card: BoardCard; stageId: string; kind: "WON" | "LOST" } | null>(null);
  const ultimoArrastre = useRef(0);
  const acciones: AccionesDeTarjeta = { onVerChat, onInfo, chatAbiertoId, ultimoArrastre: () => ultimoArrastre.current, marcados, onMarcar: alternarMarca, recienMovida, compacta };

  const franja = useRef<HTMLDivElement>(null);

  // Flechas a las esquinas: la de la derecha lleva al final del tablero; ya en el final, aparece la de la izquierda que regresa al inicio.
  const [posicion, setPosicion] = useState({ desborda: false, alFinal: false });
  // La barrita de arriba: qué parte del tablero se ve (ancho) y dónde está (pos), de 0 a 1.
  const [barra, setBarra] = useState({ ancho: 1, pos: 0 });
  const pista = useRef<HTMLDivElement>(null);
  const filaDeLaBarra = useRef<HTMLDivElement>(null);
  const agarre = useRef<{ x: number; desde: number } | null>(null);
  // Con el ratón, el fondo del tablero (entre columnas) se agarra y se arrastra de lado a lado.
  function agarrarFondo(e: React.PointerEvent<HTMLDivElement>) {
    const el = franja.current;
    if (!el || e.target !== e.currentTarget || e.button !== 0 || e.pointerType !== "mouse") return;
    const inicio = { x: e.clientX, desde: el.scrollLeft };
    const mover = (m: PointerEvent) => {
      el.scrollLeft = inicio.desde - (m.clientX - inicio.x);
    };
    const soltar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  }
  useEffect(() => {
    const el = franja.current;
    if (!el) return;
    const medir = () => {
      const desborda = el.scrollWidth - el.clientWidth > 8;
      const resto = el.scrollWidth - el.clientWidth;
      setBarra((b) => {
        const ancho = Math.max(el.clientWidth / el.scrollWidth, 0.08);
        const pos = resto > 0 ? Math.min(Math.max(el.scrollLeft / resto, 0), 1) : 0;
        return Math.abs(b.ancho - ancho) < 0.001 && Math.abs(b.pos - pos) < 0.001 ? b : { ancho, pos };
      });
      setPosicion((p) => {
        const alFinal = desborda && el.scrollLeft >= el.scrollWidth - el.clientWidth - 8;
        return p.desborda === desborda && p.alFinal === alFinal ? p : { desborda, alFinal };
      });
    };
    medir();
    el.addEventListener("scroll", medir, { passive: true });
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => {
      el.removeEventListener("scroll", medir);
      observador.disconnect();
    };
  }, [board]);

  // La rueda del ratón desplaza el tablero de lado a lado: hacia abajo, a la derecha; hacia arriba, a la izquierda.
  // Sobre una columna que todavía puede bajar o subir, la rueda mueve sus tarjetas; si ya no puede (o no hay más), mueve el tablero.
  useEffect(() => {
    const el = franja.current;
    if (!el) return;
    const alRodar = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      const paso = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (!paso) return;
      if (e.deltaY === paso) {
        for (let n = e.target as HTMLElement | null; n && n !== el; n = n.parentElement) {
          if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) {
            const puede = paso < 0 ? n.scrollTop > 0 : n.scrollTop + n.clientHeight < n.scrollHeight - 1;
            if (puede) return;
          }
        }
      }
      e.preventDefault();
      el.scrollBy({ left: e.deltaMode === 1 ? paso * 32 : paso });
    };
    el.addEventListener("wheel", alRodar, { passive: false });
    return () => el.removeEventListener("wheel", alRodar);
  }, []);

  // Con el ratón sobre la barrita (o sus flechas), la rueda mueve el tablero de lado a lado.
  useEffect(() => {
    const fila = filaDeLaBarra.current;
    const el = franja.current;
    if (!fila || !el) return;
    const alRodar = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      const paso = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (!paso) return;
      e.preventDefault();
      el.scrollBy({ left: e.deltaMode === 1 ? paso * 32 : paso });
    };
    fila.addEventListener("wheel", alRodar, { passive: false });
    return () => fila.removeEventListener("wheel", alRodar);
  }, [posicion.desborda]);

  // Un paso = una columna (con su separación).
  const paso = () => (franja.current?.querySelector<HTMLElement>("[data-columna]")?.offsetWidth ?? 280) + 10;
  const mover = (dir: 1 | -1) => franja.current?.scrollBy({ left: dir * paso(), behavior: "smooth" });

  // Teclado: ← y → mueven el tablero una columna cuando no estás escribiendo ni tienes una tarjeta enfocada (esa usa las flechas para recorrer las tarjetas).
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input,textarea,select,[contenteditable=true],[role=dialog],[role=menu],[role=listbox]")) return;
      if (document.querySelector("[role=dialog]")) return;
      e.preventDefault();
      franja.current?.scrollBy({ left: (e.key === "ArrowRight" ? 1 : -1) * ((franja.current.querySelector<HTMLElement>("[data-columna]")?.offsetWidth ?? 280) + 10), behavior: "smooth" });
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, []);

  // Arrastrar la barrita: lo que se mueve la barrita es proporcional a lo que se mueve el tablero.
  function agarrar(e: React.PointerEvent<HTMLDivElement>) {
    const el = franja.current;
    if (!el) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    agarre.current = { x: e.clientX, desde: el.scrollLeft };
  }
  function arrastrarBarra(e: React.PointerEvent<HTMLDivElement>) {
    const el = franja.current;
    const a = agarre.current;
    const largo = pista.current?.clientWidth;
    if (!el || !a || !largo) return;
    const libre = largo - barra.ancho * largo;
    if (libre > 0) el.scrollLeft = a.desde + ((e.clientX - a.x) * (el.scrollWidth - el.clientWidth)) / libre;
  }
  function saltarEnPista(e: React.PointerEvent<HTMLDivElement>) {
    const el = franja.current;
    if (!el || e.target !== e.currentTarget) return;
    const caja = e.currentTarget.getBoundingClientRect();
    el.scrollTo({ left: ((e.clientX - caja.left) / caja.width) * el.scrollWidth - el.clientWidth / 2, behavior: "smooth" });
  }

  function onDragStart(e: DragStartEvent) {
    if (e.active.data.current?.type === "column") return;
    setActive(e.active.data.current as BoardCard);
  }
  function onDragEnd(e: DragEndEvent) {
    ultimoArrastre.current = Date.now();
    setActive(null);
    if (e.active.data.current?.type === "column") {
      // Columna soltada entre otras: se guarda el nuevo orden de todas.
      if (!e.over || e.active.id === e.over.id || !query.pipelineId) return;
      const ids = board.columns.map((c) => `col:${c.stage.id}`);
      const nuevo = arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id))).map((id) => id.slice(4));
      reorderStages.mutate({ pipelineId: query.pipelineId, ids: nuevo });
      return;
    }
    const card = e.active.data.current as BoardCard;
    const stageId = e.over?.id as string | undefined;
    if (!stageId || stageId === card.stageId) return;
    const stage = board.columns.find((c) => c.stage.id === stageId)?.stage;
    if (stage?.kind === "WON" || stage?.kind === "LOST") setClosing({ card, stageId, kind: stage.kind });
    else {
      destacar(card.id);
      move.mutate({ id: card.id, stageId });
    }
  }

  return (
    <DndContext sensors={sensors} collisionDetection={colisiones} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => {
        ultimoArrastre.current = Date.now();
        setActive(null);
      }}>
      <div className="relative flex h-full flex-col">
        {posicion.desborda && !posicion.alFinal ? (
          <button
            type="button"
            onClick={() => franja.current?.scrollTo({ left: franja.current.scrollWidth, behavior: "smooth" })}
            aria-label="Ir a la esquina derecha"
            title="Ir al final del embudo"
            className="absolute top-1/2 right-3 z-20 grid size-11 md:size-14 -translate-y-1/2 cursor-pointer place-items-center rounded-full border-2 border-white bg-brand text-brand-foreground shadow-[0_6px_20px_rgb(0_0_0/0.3)] ring-4 ring-brand/25 transition hover:scale-110 hover:bg-brand/90"
          >
            <ChevronsRight className="size-8" strokeWidth={2.5} />
          </button>
        ) : null}
        {posicion.alFinal ? (
          <button
            type="button"
            onClick={() => franja.current?.scrollTo({ left: 0, behavior: "smooth" })}
            aria-label="Ir a la esquina izquierda"
            title="Volver al inicio del embudo"
            className="absolute top-1/2 left-3 z-20 grid size-11 md:size-14 -translate-y-1/2 cursor-pointer place-items-center rounded-full border-2 border-white bg-brand text-brand-foreground shadow-[0_6px_20px_rgb(0_0_0/0.3)] ring-4 ring-brand/25 transition hover:scale-110 hover:bg-brand/90"
          >
            <ChevronsLeft className="size-8" strokeWidth={2.5} />
          </button>
        ) : null}
        <div ref={franja} onKeyDown={navegarConFlechas} onPointerDown={agarrarFondo} data-franja-tablero className="relative flex min-h-0 flex-1 gap-2.5 overflow-x-auto px-4 pt-5 pb-4 md:px-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <SortableContext items={board.columns.map((c) => `col:${c.stage.id}`)} strategy={horizontalListSortingStrategy}>
          {board.columns.map((col, indice) => (
            <Column
              key={col.stage.id}
              indice={indice}
              col={col}
              edicion={puedeEditarColumnas ? { otrasAbiertas: board.columns.filter((c) => c.stage.kind === "OPEN" && c.stage.id !== col.stage.id).map((c) => c.stage), abiertasEnTotal: board.columns.filter((c) => c.stage.kind === "OPEN").length } : undefined}
              orden={ordenes[col.stage.id] ?? "antiguas"}
              onOrden={(o) => guardarOrdenes(JSON.stringify({ ...ordenes, [col.stage.id]: o }))}
              colapsada={contraidas.has(col.stage.id)}
              animarColapso={animandoColapso === col.stage.id}
              onColapsar={() => alternarColapso(col.stage.id)}
              marcadas={col.cards.filter((c) => marcados.has(c.id)).length}
              onMarcarTodas={(marcar) => setMarcados((m) => { const n = new Set(m); for (const c of col.cards) { if (marcar) n.add(c.id); else n.delete(c.id); } return n; })}
              onAnadir={onAnadir ? () => onAnadir(col.stage) : undefined}>
              {ordenar(col.cards, ordenes[col.stage.id] ?? "antiguas").map((card) => (
                <Card key={card.id} card={card} acciones={acciones} abierta={col.stage.kind === "OPEN"} libre={!!col.stage.flow} />
              ))}
            </Column>
          ))}
          </SortableContext>
          {puedeEditarColumnas && query.pipelineId ? <BotonAgregarColumna pipelineId={query.pipelineId} libre={board.pipeline.kind === "FREE"} /> : null}
          <div aria-hidden className="w-4 shrink-0" />
        </div>
        {/* Barrita para recorrer el embudo (debajo de las columnas): se agarra y se arrastra; las flechas de los lados mueven una columna. */}
        {posicion.desborda ? (
          <div ref={filaDeLaBarra} className="flex shrink-0 items-center gap-1.5 px-4 pt-0.5 pb-2 md:px-8">
            <button type="button" onClick={() => mover(-1)} aria-label="Columna anterior" title="Una columna a la izquierda" className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border border-border-input bg-surface text-muted transition hover:bg-surface-2 hover:text-foreground">
              <ChevronLeft className="size-4" />
            </button>
            <div ref={pista} onPointerDown={saltarEnPista} className="relative h-3.5 min-w-0 flex-1 cursor-pointer rounded-full bg-foreground/10">
              <div
                role="slider"
                tabIndex={0}
                aria-label="Moverse por el embudo"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(barra.pos * 100)}
                onPointerDown={agarrar}
                onPointerMove={arrastrarBarra}
                onPointerUp={() => (agarre.current = null)}
                onPointerCancel={() => (agarre.current = null)}
                className="absolute inset-y-0 cursor-grab touch-none rounded-full bg-foreground/45 transition-colors hover:bg-foreground/60 active:cursor-grabbing active:bg-foreground/70"
                style={{ width: `${barra.ancho * 100}%`, left: `${barra.pos * (1 - barra.ancho) * 100}%` }}
              />
            </div>
            <button type="button" onClick={() => mover(1)} aria-label="Columna siguiente" title="Una columna a la derecha" className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border border-border-input bg-surface text-muted transition hover:bg-surface-2 hover:text-foreground">
              <ChevronRight className="size-4" />
            </button>
          </div>
        ) : null}
      </div>
      {elegidas.length > 0 ? <BarraDeSeleccion elegidas={elegidas} etapasAbiertas={board.columns.filter((c) => c.stage.kind === "OPEN").map((c) => c.stage)} onLimpiar={() => setMarcados(new Set())} /> : null}
      <DragOverlay dropAnimation={null}>{active ? <Card card={active} overlay acciones={acciones} abierta libre={!!board.columns.find((c) => c.stage.id === active.stageId)?.stage.flow} /> : null}</DragOverlay>
      {closing ? (
        <CloseDealDialog
          open
          kind={closing.kind}
          initialValue={closing.card.value}
          onOpenChange={(v) => !v && setClosing(null)}
          loading={move.isPending}
          onConfirm={(v) =>
            move.mutate(
              { id: closing.card.id, stageId: closing.stageId, ...v },
              {
                onSuccess: () => {
                  if (closing.kind === "WON") {
                    confetti();
                  }
                  destacar(closing.card.id);
                  setClosing(null);
                },
              },
            )
          }
        />
      ) : null}
    </DndContext>
  );
}
