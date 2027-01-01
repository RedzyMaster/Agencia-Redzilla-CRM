  "use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Archive, Bot, ChevronDown, ChevronLeft, ChevronRight, Clock, FilterX, Funnel, Hand, Inbox, Mail, Reply, ShieldBan, UserCheck, UserX, type LucideIcon } from "lucide-react";
import { useVista } from "@/features/shell/store/vista.store";
import { cn } from "@/lib/utils";
import { gruposPara } from "../lib/filters";
import { Cantidad, FILA, Seccion } from "./panel-de-filtros-base";
import { VIEW_LABEL, type InboxCounts, type InboxView } from "../types";

/** Las vistas de «Atención»: lo que está esperando a una persona. Su número va en gris (solo informa). */
const ATENCION_EN_ORDEN: InboxView[] = ["unanswered", "unread", "handoff", "overdue"];

const ICONO: Record<InboxView, LucideIcon> = {
  unanswered: Reply,
  unread: Mail,
  handoff: Hand,
  overdue: Clock,
  mine: UserCheck,
  unassigned: UserX,
  bot: Bot,
  all: Inbox,
};

/** Ícono de línea fina, sin recuadro ni color: en gris, y en el color de la marca solo en el filtro activo (para no hacer ruido). */
function IconoDeFiltro({ icono: Ic }: { icono: LucideIcon }) {
  return <Ic aria-hidden className="size-[18px] shrink-0 text-muted transition-colors group-hover:text-foreground group-aria-pressed:text-current" strokeWidth={1.75} />;
}

/** Lo que se arma fuera del panel: «Favoritos» (fila suelta) y las secciones de asesores, etiquetas y canales. */
export type Secciones = { favoritos: ReactNode; asesores: ReactNode; equipos: ReactNode; etiquetas: ReactNode; sistema: ReactNode; etapas: ReactNode; canales: ReactNode };

/**
 * Los filtros de la Bandeja en un solo lugar: una fila que dice cuál está activo («Filtrando por: Sin responder») y que
 * se abre en una lista con dos grupos, Atención y Reparto. Debajo van las listas (etiquetas y favoritos, que llegan ya
 * armadas) y, aparte, Archivadas y Bloqueados, que no son filtros de trabajo. Elegir una vista cierra el panel.
 */
export function PanelDeFiltros({
  vista,
  permitidas,
  conteo,
  listaActiva,
  secciones,
  onElegir,
  onArchivadas,
  onBloqueados,
  onLimpiar,
  hayActivos,
}: {
  onLimpiar?: () => void;
  hayActivos?: boolean;
  vista: InboxView;
  permitidas: readonly InboxView[];
  conteo: InboxCounts | undefined;
  /** Lo que filtran las listas, si algo («Favoritos», «Interesados», «2 etiquetas»): se ve aunque el panel esté cerrado. */
  listaActiva?: string;
  /** Favoritos, asesores, etiquetas, etapas y canales: llegan armados, cada uno con sus datos. */
  secciones: Secciones;
  onElegir: (v: InboxView) => void;
  onArchivadas: () => void;
  onBloqueados: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const disparador = useRef<HTMLButtonElement>(null);
  const cantidad = (v: InboxView) => (conteo && v !== "all" ? conteo[v] : 0);
  const Activa = ICONO[vista];

  // Cierra el panel y devuelve el foco a su botón (si no, quien usa el teclado lo pierde).
  const cerrar = () => {
    setAbierto(false);
    disparador.current?.focus();
  };

  // Escape lo cierra (si hay un menú abierto, Escape cierra solo el menú), y también tocar fuera de él. El menú de
  // etiquetas y la ventana «Administrar etiquetas» viven en un portal: no cuentan como «fuera» (cerrar el panel se llevaría
  // la ventana consigo). Se escucha en la fase de captura, antes de que el menú se cierre.
  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("[role=menu], [role=dialog]")) return;
      cerrar();
    };
    const alTocar = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (el && !raiz.current?.contains(el) && !el.closest("[role=menu], [role=dialog]")) setAbierto(false);
    };
    window.addEventListener("keydown", alTeclear, true);
    window.addEventListener("pointerdown", alTocar);
    return () => {
      window.removeEventListener("keydown", alTeclear, true);
      window.removeEventListener("pointerdown", alTocar);
    };
  }, [abierto]);

  const elegir = (v: InboxView) => {
    cerrar();
    onElegir(v);
  };

  return (
    <div ref={raiz}>
      <button
        ref={disparador}
        type="button"
        aria-expanded={abierto}
        aria-controls={abierto ? "panel-de-filtros" : undefined}
        onClick={() => setAbierto((a) => !a)}
        className="flex h-11 w-full items-center gap-3 rounded-xl border border-border bg-surface px-3 text-left transition hover:bg-surface-2"
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand">
          <Activa className="size-[18px]" strokeWidth={1.75} />
        </span>
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="text-[11px] font-medium text-muted">Filtrando por</span>
          <span className="truncate text-sm font-bold">{VIEW_LABEL[vista]}</span>
        </span>
        {listaActiva ? <span className="ml-auto max-w-[40%] truncate rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand">{listaActiva}</span> : null}
        {cantidad(vista) > 0 ? <span className={cn(!listaActiva && "ml-auto", "tabular text-xs font-bold", vista === "overdue" ? "text-danger" : "text-muted")}>{cantidad(vista)}</span> : listaActiva ? null : <span className="ml-auto" />}
        <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", abierto && "rotate-180")} />
      </button>
      {abierto ? (
        <div id="panel-de-filtros" className="scroll-thin mt-2 max-h-[60vh] overflow-y-auto rounded-xl border border-border bg-surface p-1.5 pb-0">
          <ContenidoDeFiltros vista={vista} permitidas={permitidas} conteo={conteo} secciones={secciones} onElegir={elegir} onArchivadas={onArchivadas} onBloqueados={onBloqueados} />
          <BarraEliminarFiltros onLimpiar={onLimpiar} hayActivos={hayActivos} enDesplegable />
        </div>
      ) : null}
    </div>
  );
}

type PropsContenido = {
  /** Quita todos los filtros y vuelve a la vista de partida; `hayActivos` dice si hay algo que quitar. */
  onLimpiar?: () => void;
  hayActivos?: boolean;
  vista: InboxView;
  permitidas: readonly InboxView[];
  conteo: InboxCounts | undefined;
  secciones: Secciones;
  onElegir: (v: InboxView) => void;
  onArchivadas: () => void;
  onBloqueados: () => void;
  /** En la columna fija: la lista que se está viendo es la de archivados o la de bloqueados (entonces ninguna vista está activa). */
  aparte?: "archivadas" | "bloqueados";
};

/** Las vistas en sus dos grupos, las listas y, aparte, Archivadas y Bloqueados: lo mismo en el desplegable y en la columna fija. */
/**
 * El contenedor de las vistas: una franja de la marca se desliza hasta la fila activa (como en el menú lateral). Mide la fila activa
 * (`data-vista`) y mueve la franja; si cambia el alto de algo (una sección que se pliega) la vuelve a medir. Las filas se pintan encima.
 */
function GrupoDeVistas({ children }: { children: ReactNode }) {
  const caja = useRef<HTMLDivElement>(null);
  const marca = useRef<HTMLDivElement>(null);
  const yaMedido = useRef(false);
  const medir = useCallback(() => {
    const c = caja.current;
    const m = marca.current;
    if (!c || !m) return;
    const activa = c.querySelector<HTMLElement>('[data-vista][aria-pressed="true"]');
    if (!activa) {
      m.style.opacity = "0";
      return;
    }
    const a = activa.getBoundingClientRect();
    const b = c.getBoundingClientRect();
    // La primera vez se coloca sin deslizar, para que no «viaje» desde arriba al cargar.
    if (!yaMedido.current) m.style.transition = "none";
    m.style.opacity = "1";
    m.style.height = `${a.height}px`;
    m.style.width = `${a.width}px`;
    m.style.transform = `translate(${a.left - b.left}px, ${a.top - b.top}px)`;
    if (!yaMedido.current) {
      void m.offsetWidth;
      m.style.transition = "";
      yaMedido.current = true;
    }
  }, []);
  useLayoutEffect(medir);
  useEffect(() => {
    const c = caja.current;
    if (!c || typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(medir);
    o.observe(c);
    return () => o.disconnect();
  }, [medir]);
  return (
    <div ref={caja} role="group" aria-label="Vistas de la bandeja" className="redzy-vistas redzy-entra relative">
      <div ref={marca} aria-hidden data-marca-activa className="redzy-marca-activa pointer-events-none absolute top-0 left-0 rounded-lg bg-brand opacity-0" />
      {children}
    </div>
  );
}

function ContenidoDeFiltros({ vista, permitidas, conteo, secciones, onElegir, onArchivadas, onBloqueados, aparte }: PropsContenido) {
  const cantidad = (v: InboxView) => (conteo ? conteo[v] : 0);
  const fila = (v: InboxView) => {
    const activo = v === vista && !aparte;
    const n = cantidad(v);
    return (
      <button key={v} type="button" data-vista aria-pressed={activo} onClick={() => onElegir(v)} className={FILA}>
        <IconoDeFiltro icono={ICONO[v]} />
        {VIEW_LABEL[v]}
        {n > 0 ? <Cantidad n={n} /> : null}
      </button>
    );
  };
  return (
    <>
      <GrupoDeVistas>
        {/* Arriba de todo, la línea a filtrar (selector desplegable). */}
        {secciones.canales}
        {/* «Todas» y lo que espera atención, siempre a la vista, con su número en gris apagado. */}
        <div role="group" aria-label="Atención" className="redzy-entra">
          {[...(permitidas.includes("all") ? (["all"] as InboxView[]) : []), ...ATENCION_EN_ORDEN.filter((v) => permitidas.includes(v))].map(fila)}
          {/* Lo que no es un filtro de trabajo, justo debajo de «Vencidas» y separado por una línea: Favoritos, Archivadas y Bloqueados. */}
          <div role="separator" className="mx-2.5 my-1 border-t border-border" />
          {secciones.favoritos}
          <FilaAparte icono={Archive} texto="Archivadas" plural="archivados" n={conteo?.archived ?? 0} activa={aparte === "archivadas"} onClick={onArchivadas} />
          <FilaAparte icono={ShieldBan} texto="Bloqueados" plural="bloqueados" n={conteo?.blocked ?? 0} activa={aparte === "bloqueados"} onClick={onBloqueados} />
        </div>
        {secciones.asesores}
        {secciones.equipos}
        {gruposPara(permitidas)
          .filter((g) => g.titulo !== "Atención")
          .map((g) => (
            <Seccion key={g.titulo} id="asignacion" titulo={g.titulo}>
              {g.vistas.map(fila)}
            </Seccion>
          ))}
        {secciones.etiquetas}
        {secciones.etapas}
        {secciones.sistema}
      </GrupoDeVistas>
    </>
  );
}

/**
 * La misma lista de filtros como una columna fija a la izquierda de la lista de chats, siempre a la vista (pantallas desde
 * 1280 px). Ahí el menú oscuro de la aplicación se recorta a íconos para que todo quepa.
 */
export function ColumnaDeFiltros(props: PropsContenido) {
  const contraida = useVista((s) => s.filtrosContraidos);
  const contraer = useVista((s) => s.setFiltrosContraidos);
  // Al contraer o expandir, la franja se estrecha o se ensancha con un rebote elástico (no al cargar la página).
  const [movimiento, setMovimiento] = useState<"abre" | "cierra" | null>(null);
  // Contraída: una franja delgada de alto completo, rellena con el color de la marca, con la flecha y «Filtros rápidos» en vertical al centro.
  if (contraida) {
    return (
      <button
        type="button"
        onClick={() => {
          setMovimiento("abre");
          contraer(false);
        }}
        aria-label="Expandir filtros"
        title="Expandir filtros"
        className={cn(
          "redzy-sobre-marca flex h-full w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-3 overflow-hidden bg-brand transition-[width,filter] duration-200 hover:w-11 hover:brightness-110 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground",
          movimiento === "cierra" && "redzy-rail-cierra",
        )}
      >
        <span aria-hidden className="grid size-6 place-items-center rounded-full border border-current">
          <ChevronRight className="size-3.5" strokeWidth={2} />
        </span>
        {/* El texto se lee de abajo hacia arriba: por eso el icono va debajo, al principio de la lectura. */}
        <span aria-hidden className="flex flex-col-reverse items-center gap-2.5">
          <Funnel className="size-[18px] fill-current" strokeWidth={2} />
          <span className="rotate-180 text-[13px] font-extrabold tracking-[0.2em] uppercase [writing-mode:vertical-rl]">Filtros rápidos</span>
        </span>
      </button>
    );
  }
  return (
    <nav aria-label="Filtros de la bandeja" className={cn("scroll-thin flex h-full w-[272px] shrink-0 flex-col overflow-x-hidden overflow-y-auto border-r border-border bg-surface p-2 pt-4 pb-0", movimiento === "abre" && "redzy-nav-abre")}>
      <div className="mb-1 flex h-10 items-center justify-between gap-2 px-2.5">
        <span className="truncate text-[20px] font-bold tracking-tight text-foreground">Filtros</span>
        <button
          type="button"
          onClick={() => {
            setMovimiento("cierra");
            contraer(true);
          }}
          aria-label="Contraer filtros"
          title="Contraer filtros"
          className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border border-foreground/40 bg-transparent text-foreground transition hover:border-brand hover:bg-brand hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:border-brand active:bg-brand active:text-white"
        >
          <ChevronLeft className="size-4" strokeWidth={1.75} />
        </button>
      </div>
      <ContenidoDeFiltros {...props} />
      <BarraEliminarFiltros onLimpiar={props.onLimpiar} hayActivos={props.hayActivos} />
    </nav>
  );
}

/** La barra fija del pie de los filtros: quita todo lo marcado de una vez. Apagada cuando no hay nada que quitar. */
function BarraEliminarFiltros({ onLimpiar, hayActivos, enDesplegable }: { onLimpiar?: () => void; hayActivos?: boolean; enDesplegable?: boolean }) {
  if (!onLimpiar) return null;
  return (
    <div className={`sticky bottom-0 z-10 mt-auto bg-surface ${enDesplegable ? "-mx-1.5 p-1.5" : "-mx-2 p-2"}`}>
      <button
        type="button"
        onClick={onLimpiar}
        disabled={!hayActivos}
        className="flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-border text-[13px] font-semibold text-foreground transition hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-brand disabled:cursor-default disabled:text-muted disabled:opacity-60 disabled:hover:border-border disabled:hover:text-muted"
      >
        <FilterX aria-hidden className="size-4" strokeWidth={2} />
        Eliminar filtros
      </button>
    </div>
  );
}

function FilaAparte({ icono: Icono, texto, plural, n, activa, onClick }: { icono: LucideIcon; texto: string; plural: string; n: number; activa?: boolean; onClick: () => void }) {
  return (
    <button type="button" data-vista aria-pressed={activa} onClick={onClick} className={FILA}>
      <IconoDeFiltro icono={Icono} /> {texto}
      {n > 0 ? <Cantidad n={n} etiqueta={`${n} ${plural}`} /> : null}
    </button>
  );
}
