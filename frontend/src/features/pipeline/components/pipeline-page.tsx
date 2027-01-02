"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { LayoutGrid, List, Plus, Rows3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Segmented, Skeleton } from "@/components/ui/primitives";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { useMemberMap } from "@/features/team";
import { formatMoney, timeAgo } from "@/lib/format";
import { Encabezado } from "@/features/shell/components/encabezado";
import { cn } from "@/lib/utils";
import { pipelineService } from "../api/pipeline.service";
import { useAjusteLocal } from "../hooks/use-ajuste-local";
import { useBoard, usePipelines } from "../hooks/use-pipeline";
import { consultaDeFiltros, filtrosAUrl, filtrosDeUrl, type FiltrosEmbudo } from "../lib/filtros";
import type { BoardCard } from "../types";
import { BarraDeFiltros } from "./barra-de-filtros";
import { KanbanBoard } from "./kanban-board";
import { AgregarContactosDialog } from "./agregar-contactos-dialog";
import { PanelesDelContacto } from "./paneles-del-contacto";
import { NewOpportunityDialog } from "./new-opportunity-dialog";
import { SelectorDeEmbudos } from "./selector-de-embudos";

type Tab = "all" | "open" | "won" | "lost";

/** Lo que se escribe en el buscador tarda un momento en ir al servidor (no se pregunta a cada letra). */
function useRetardado<T>(valor: T, ms = 300): T {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setV(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return v;
}

export function PipelinePage() {
  const account = useActiveAccount();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [view, setView] = useState<"board" | "list">("board");
  const [tab, setTab] = useState<Tab>("open");
  // «Añadir» de una columna: los contactos que se elijan quedan en esa etapa.
  const [agregando, setAgregando] = useState<{ id: string; name: string } | null>(null);
  const [creating, setCreating] = useState(() => params.get("nueva") === "1");
  const [filtros, setFiltros] = useState<FiltrosEmbudo>(() => filtrosDeUrl(params));
  const [embudoElegido, setEmbudoElegido] = useState<string>(() => params.get("embudo") ?? "");
  const [chat, setChat] = useState<{ id: string; personId: string } | null>(null);
  // Hoja de vida del contacto, en un panel a la derecha. El chat se abre desde ella y la deja a su lado.
  const [ficha, setFicha] = useState<string | null>(null);
  const { data: pipelines } = usePipelines();
  const [crearPedido, setCrearPedido] = useState(0);
  // Vista compacta: se recuerda en este navegador.
  const [compactaTxt, guardarCompacta] = useAjusteLocal("redzy.embudo.compacta", "0");
  const compacta = compactaTxt === "1";
  const members = useMemberMap();

  const embudoActivo = pipelines?.find((p) => p.id === embudoElegido) ?? pipelines?.find((p) => p.isDefault) ?? pipelines?.[0];
  const buscado = useRetardado(filtros.search);
  const query = useMemo(() => consultaDeFiltros({ ...filtros, search: buscado }, embudoActivo?.id), [filtros, buscado, embudoActivo?.id]);
  const { data: board, isPending } = useBoard(query);
  const list = useQuery({ queryKey: ["pipeline", account?.id, "list", embudoActivo?.id, tab, filtros.asesores], queryFn: () => pipelineService.list({ pipelineId: embudoActivo?.id, status: tab, ownerId: filtros.asesores.length ? filtros.asesores.join(",") : undefined }), enabled: view === "list" && !!embudoActivo });
  // Atajos de teclado (solo sin escribir en un campo ni tener un cuadro abierto): «/» busca, «N» añade a la primera columna abierta, «C» alterna la vista compacta.
  const primeraAbierta = board?.columns.find((c) => c.stage.kind === "OPEN")?.stage;
  const puedeAnadir = account?.role !== "VIEWER";
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input,textarea,select,[contenteditable=true],[role=dialog],[role=menu]")) return;
      if (document.querySelector("[role=dialog]")) return;
      if (e.key === "/") {
        e.preventDefault();
        document.getElementById("buscar-embudo")?.focus();
      } else if ((e.key === "n" || e.key === "N") && view === "board" && primeraAbierta && puedeAnadir) {
        e.preventDefault();
        setAgregando({ id: primeraAbierta.id, name: primeraAbierta.name });
      } else if ((e.key === "c" || e.key === "C") && view === "board") {
        guardarCompacta(compacta ? "0" : "1");
      }
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [view, primeraAbierta, puedeAnadir, compacta, guardarCompacta]);

  // Los filtros y el embudo elegido viven en la dirección: así, al volver desde un contacto, todo sigue como estaba.
  const consultaDeUrl = useMemo(() => {
    const p = filtrosAUrl({ ...filtros, search: buscado }, new URLSearchParams());
    if (embudoActivo && !embudoActivo.isDefault) p.set("embudo", embudoActivo.id);
    return p.toString();
  }, [filtros, buscado, embudoActivo]);
  const miDireccion = consultaDeUrl ? `${pathname}?${consultaDeUrl}` : pathname;
  useEffect(() => {
    if (!embudoActivo) return;
    router.replace(miDireccion, { scroll: false });
  }, [miDireccion, router, embudoActivo]);

  // Si cambias de embudo o de filtros, el chat abierto puede ya no estar en el tablero; se cierra para no confundir.
  const chatVisible = chat && board?.columns.some((c) => c.cards.some((k) => k.personId === chat.personId)) ? chat : null;
  const fichaVisible = ficha && board?.columns.some((c) => c.cards.some((k) => k.personId === ficha)) ? ficha : null;
  const abrirFicha = (card: BoardCard) => {
    setFicha(card.personId);
    // Otro contacto: el chat que había abierto ya no es el suyo.
    if (chat && chat.personId !== card.personId) setChat(null);
  };
  const conFicha = !!fichaVisible && view === "board";
  const conChat = !!chatVisible && view === "board";
  const hrefContacto = (personId: string) => `/contactos/${personId}?volver=${encodeURIComponent(miDireccion)}`;
  // «Info del contacto»: la página del contacto, con la vuelta marcada para regresar a este embudo.
  const verInfo = (card: BoardCard) => router.push(hrefContacto(card.personId));

  return (
    <div className={cn("flex h-full flex-col transition-[padding] duration-300 ease-out", conChat && conFicha && "lg:pr-[min(700px,50vw)]", conChat && !conFicha && "lg:pr-[min(760px,56vw)]", !conChat && conFicha && "lg:pr-[min(600px,42vw)]")}>
      {/* La parte de arriba (título, embudos, búsqueda y filtros) va en blanco, separada del tablero gris. */}
      <div className="border-b border-border bg-surface px-4 pt-5 pb-4 shadow-[0_6px_14px_-12px_rgb(0_0_0/0.25)] md:px-8 md:pt-6">
        <Encabezado seccion="Embudo de ventas" titulo="Tus ventas," resalte="paso a paso" bajo className="mb-3" />
        <div className="space-y-3">
          {pipelines ? <SelectorDeEmbudos pipelines={pipelines} activoId={embudoActivo?.id ?? ""} onElegir={setEmbudoElegido} crearPedido={crearPedido} /> : null}
          <BarraDeFiltros
            filtros={filtros}
            onCambiar={setFiltros}
            derecha={
              <>
                {view === "board" ? (
                  <button
                    type="button"
                    onClick={() => guardarCompacta(compacta ? "0" : "1")}
                    aria-pressed={compacta}
                    title={compacta ? "Volver a las tarjetas completas (C)" : "Tarjetas compactas: caben más en la pantalla (C)"}
                    className={cn("inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold transition", compacta ? "border-brand bg-brand-soft text-brand" : "border-border-input bg-surface hover:bg-surface-2")}
                  >
                    <Rows3 className="size-4" /> <span aria-hidden className="hidden sm:inline">Compacta</span>
                    <span className="sr-only">{compacta ? "Desactivar vista compacta" : "Activar vista compacta"}</span>
                  </button>
                ) : null}
                <Segmented
                  value={view}
                  onChange={setView}
                  options={[
                    { value: "board", label: <LayoutGrid className="size-4" /> },
                    { value: "list", label: <List className="size-4" /> },
                  ]}
                />
              </>
            }
          />
          {view === "list" ? (
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { value: "all", label: "Todas" },
                { value: "open", label: "Abiertas" },
                { value: "won", label: "Ganadas" },
                { value: "lost", label: "Perdidas" },
              ]}
            />
          ) : null}
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="min-h-0 min-w-0 flex-1">
          {pipelines && !pipelines.length ? (
            <div className="mx-4 grid place-items-center rounded-2xl border border-dashed border-border px-6 py-16 text-center md:mx-8">
              <div className="max-w-sm space-y-3">
                <p className="font-display text-lg font-bold">No tienes embudos</p>
                <p className="text-sm text-muted">Crea el primero para volver a organizar tus oportunidades por etapas.</p>
                {account?.role === "OWNER" || account?.role === "ADMIN" ? (
                  <Button variant="primary" onClick={() => setCrearPedido((n) => n + 1)}>
                    <Plus /> Crear embudo
                  </Button>
                ) : (
                  <p className="text-sm text-muted">Pídele a un administrador que cree uno.</p>
                )}
              </div>
            </div>
          ) : view === "board" ? (
            isPending || !board ? (
              <div className="flex gap-4 px-8">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-96 w-[304px] rounded-2xl" />
                ))}
              </div>
            ) : (
              <KanbanBoard board={board} query={query} onVerChat={abrirFicha} onInfo={verInfo} puedeEditarColumnas={account?.role === "OWNER" || account?.role === "ADMIN"} onAnadir={account?.role !== "VIEWER" ? (s) => setAgregando({ id: s.id, name: s.name }) : undefined} chatAbiertoId={fichaVisible} compacta={compacta} />
            )
          ) : (
            <div className="px-4 pb-8 md:px-8">
              <div className="overflow-hidden rounded-2xl border border-border bg-surface">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-surface-2/80 text-left text-[12px] text-muted">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Oportunidad</th>
                      <th className="px-4 py-2.5 font-medium">Etapa</th>
                      <th className="px-4 py-2.5 font-medium">Responsable</th>
                      <th className="px-4 py-2.5 text-right font-medium">Valor</th>
                      <th className="px-4 py-2.5 font-medium">Actualizada</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.data?.map((o) => (
                      <tr key={o.id} className="border-t border-border/70 hover:bg-surface-2/50">
                        <td className="px-4 py-3 font-medium">{o.title}</td>
                        <td className="px-4 py-3">
                          <Badge tone={o.stage?.kind === "WON" ? "success" : o.stage?.kind === "LOST" ? "danger" : "neutral"}>{o.stage?.name}</Badge>
                        </td>
                        <td className="px-4 py-3 text-muted">{o.ownerId ? members.get(o.ownerId)?.name : "—"}</td>
                        <td className="px-4 py-3 text-right font-semibold tabular">{formatMoney(o.value, account?.currency)}</td>
                        <td className="px-4 py-3 text-muted">{timeAgo(o.updatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
        {/* Hoja de vida y chat a la derecha, con la flecha hacia atrás que oculta los dos. */}
        {view === "board" ? (
          <PanelesDelContacto
            fichaId={fichaVisible}
            chat={chatVisible}
            canalId={embudoActivo?.channelId ?? undefined}
            hrefPaginaCompleta={hrefContacto}
            hrefContacto={hrefContacto}
            onAbrirChat={(id, personId) => setChat({ id, personId })}
            onCerrarFicha={() => setFicha(null)}
            onCerrarChat={() => setChat(null)}
            onOcultarTodo={() => {
              setChat(null);
              setFicha(null);
            }}
          />
        ) : null}
      </div>
      {embudoActivo ? <AgregarContactosDialog open={!!agregando} onOpenChange={(v) => !v && setAgregando(null)} pipelineId={embudoActivo.id} pipelineName={embudoActivo.name} conLinea={!!embudoActivo.channelId} stageId={agregando?.id} stageName={agregando?.name} /> : null}
      <NewOpportunityDialog open={creating} onOpenChange={setCreating} pipelineId={embudoActivo?.id} />
    </div>
  );
}
