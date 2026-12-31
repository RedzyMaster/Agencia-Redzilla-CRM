"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, Plus } from "lucide-react";
import { useSession } from "@/features/auth/store/session.store";
import { cn } from "@/lib/utils";

/** El acceso sutil del final de una sección («+ Añadir o editar etiquetas»): una fila pequeña, en gris, que se pone de la marca al pasar. */
export function PieDeSeccion({ texto, onClick, href }: { texto: string; onClick?: () => void; href?: string }) {
  const clase = "group/pie mt-0.5 flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 text-left text-[12px] font-medium text-muted transition-colors hover:text-brand focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand";
  const contenido = (
    <>
      <span aria-hidden className="grid size-[18px] shrink-0 place-items-center rounded-full border border-dashed border-current">
        <Plus className="size-3" strokeWidth={2.5} />
      </span>
      {texto}
    </>
  );
  return href ? (
    <Link href={href} className={clase}>
      {contenido}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={clase}>
      {contenido}
    </button>
  );
}

/** Una fila de filtro: hover suave, y el activo con fondo sólido de la marca y letra blanca o negra según se lea mejor. */
export const FILA =
  "group relative flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors redzy-fila aria-pressed:bg-brand aria-pressed:font-semibold font-medium text-foreground hover:bg-surface-2 aria-pressed:hover:bg-brand focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand";

/** La cantidad: solo el número, en gris apagado y a la derecha (informa, no llama la atención); en el filtro activo, del color de la letra de la fila. */
export function Cantidad({ n, etiqueta }: { n: number; etiqueta?: string }) {
  // Cuando el número cambia (no al aparecer), da un saltito para que se note.
  const previo = useRef(n);
  const [salta, setSalta] = useState(false);
  useEffect(() => {
    if (previo.current === n) return;
    previo.current = n;
    setSalta(true);
    const t = setTimeout(() => setSalta(false), 480);
    return () => clearTimeout(t);
  }, [n]);
  return (
    <span aria-label={etiqueta} className={cn("ml-auto shrink-0 tabular text-[12px] leading-none font-semibold text-muted group-aria-pressed:text-current", salta && "redzy-numero-salta")}>
      {n}
    </span>
  );
}

const CLAVE = (usuario: string) => `redzy:filtros-abiertos:${usuario}`;

/** Lo que se ve abierto la primera vez: Asesores y Asignación. Lo demás empieza cerrado; después manda lo que la persona haga. */
const ABIERTAS_AL_INICIO: string[] = [];

/** Estas secciones empiezan compactadas cada vez que se abre la pantalla: no se recuerda si se abrieron. */
const SIEMPRE_COMPACTAS = new Set(["etiquetas", "etapas", "sistema"]);

/** Qué secciones de la columna están abiertas: por persona, y se recuerda al volver. */
const AVISO = "redzy:filtros-cerrados";
const alSuscribir = (cb: () => void) => {
  window.addEventListener(AVISO, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(AVISO, cb);
    window.removeEventListener("storage", cb);
  };
};

function useSeccionAbierta(id: string) {
  const [abiertaAhora, setAbiertaAhora] = useState(false);
  const usuario = useSession((s) => s.user?.id) ?? "anonimo";
  // El texto guardado es el «estado»: así todas las copias de la columna (fija y desplegable) se mantienen iguales.
  const guardado = useSyncExternalStore(
    alSuscribir,
    () => {
      try {
        return localStorage.getItem(CLAVE(usuario)) ?? JSON.stringify(ABIERTAS_AL_INICIO);
      } catch {
        return JSON.stringify(ABIERTAS_AL_INICIO);
      }
    },
    () => JSON.stringify(ABIERTAS_AL_INICIO),
  );
  const abiertas = (() => {
    try {
      return JSON.parse(guardado) as string[];
    } catch {
      return ABIERTAS_AL_INICIO;
    }
  })();
  const compacta = SIEMPRE_COMPACTAS.has(id);
  const abierta = compacta ? abiertaAhora : abiertas.includes(id);
  const alternar = () => {
    if (compacta) {
      setAbiertaAhora((a) => !a);
      return;
    }
    const siguientes = new Set(abiertas);
    if (abierta) siguientes.delete(id);
    else siguientes.add(id);
    try {
      localStorage.setItem(CLAVE(usuario), JSON.stringify([...siguientes]));
    } catch {
      /* sin almacenamiento: no se recuerda */
    }
    window.dispatchEvent(new Event(AVISO));
  };
  return { abierta, alternar };
}

/** Recoge todas las secciones (lo que hace «Compactar» en la Bandeja y cada inicio de sesión). Avisa a todas las copias de la columna. */
export function colapsarSeccionesDeFiltros() {
  const usuario = useSession.getState().user?.id ?? "anonimo";
  try {
    localStorage.setItem(CLAVE(usuario), JSON.stringify(ABIERTAS_AL_INICIO));
  } catch {
    /* sin almacenamiento: no se recuerda */
  }
  window.dispatchEvent(new Event(AVISO));
}

/**
 * Una sección de la columna de filtros: título pequeño que abre y cierra la sección (Asesores y Asignación empiezan abiertas; Etiquetas, Etapas y las del sistema siempre empiezan compactadas; el resto se recuerda por
 * persona), con «Quitar» cuando hay algo marcado y, si está cerrada, cuántos hay marcados dentro.
 */
export function Seccion({ id, titulo, marcadas = 0, onQuitar, pie, children }: { id: string; titulo: string; marcadas?: number; onQuitar?: () => void; /** Al final, ya abierta: un acceso sutil para añadir o editar lo de esa sección. */ pie?: ReactNode; children: ReactNode }) {
  const { abierta, alternar } = useSeccionAbierta(id);
  // Abrir y cerrar con altura suave: al cerrar el contenido sigue montado un momento hasta que termina de plegarse.
  const [montada, setMontada] = useState(abierta);
  const [desplegada, setDesplegada] = useState(abierta);
  useEffect(() => {
    // Todo en temporizadores: abrir monta y a los pocos milisegundos despliega; cerrar pliega y luego desmonta.
    const t1 = setTimeout(() => {
      setMontada(true);
      setDesplegada(abierta);
    }, abierta ? 16 : 0);
    const t2 = abierta ? undefined : setTimeout(() => setMontada(false), 260);
    return () => {
      clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, [abierta]);
  return (
    <section aria-label={titulo} className="mt-1 border-t border-border pt-1">
      <div className="flex items-center gap-1 pr-1">
        <h2 className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={abierta}
            onClick={alternar}
            className="flex h-8 w-full cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-left text-[11px] font-semibold tracking-wide text-muted uppercase transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
          >
            <span className="truncate">{titulo}</span>
            {!abierta && marcadas > 0 ? <span className="grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] leading-none font-bold text-white normal-case">{marcadas}</span> : null}
            <ChevronDown aria-hidden className={cn("ml-auto size-4 shrink-0 transition-transform", !abierta && "-rotate-90")} />
          </button>
        </h2>
        {abierta && marcadas > 0 && onQuitar ? (
          <button type="button" onClick={onQuitar} className="cursor-pointer text-[11.5px] font-semibold text-brand hover:underline">
            Quitar
          </button>
        ) : null}
      </div>
      {abierta || montada ? (
        <div className="redzy-plegable" data-abierta={abierta && desplegada}>
          <div>
            {children}
            {pie}
          </div>
        </div>
      ) : null}
    </section>
  );
}
