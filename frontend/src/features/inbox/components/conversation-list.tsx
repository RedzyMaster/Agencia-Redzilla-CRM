"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArrowLeft, Plus, Search, ShieldBan } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Input, Skeleton, Tip } from "@/components/ui/primitives";
import { EmptyState } from "@/components/brand/brand";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { useMembers } from "@/features/team";
import { NuevoContactoDialog } from "@/features/contacts/components/nuevo-contacto-dialog";
import { useTags } from "@/features/contacts/hooks/use-contacts";
import { usePipelines } from "@/features/pipeline/hooks/use-pipeline";
import { useChannels } from "@/features/settings/hooks/use-settings";
import { ANCHO, useMediaQuery } from "@/lib/use-media";
import { useVista } from "@/features/shell/store/vista.store";
import { useAccionesEnLote, useConversations, useInboxCounts } from "../hooks/use-inbox";
import { useFiltrosBandeja } from "../hooks/use-filtros-bandeja";
import { ordenarEtiquetas } from "../lib/orden-etiquetas";
import { ATAJOS, atajoDeTecla, chatVecino } from "../lib/atajos";
import type { InboxView } from "../types";
import { alternarEtiqueta, alternarIdDelFiltro, etiquetasDelFiltro, idsDelFiltro, VACIO_DE_VISTA } from "../lib/filters";
import { AdministrarEtiquetas } from "./administrar-etiquetas";
import { ColumnaDeFiltros, PanelDeFiltros, type Secciones } from "./panel-de-filtros";
import { FiltrosRapidos } from "./filtros-rapidos";
import { BotonAdministrarEtiquetas, FilaDeFavoritos, SeccionDeAsesores, SeccionDeCanales, SeccionDeEquipos, SeccionDeEtapas, SeccionDeEtiquetas, SeccionDeEtiquetasDelSistema } from "./secciones-de-filtros";
import { BarraDeLote, BarraSuperiorDeLote } from "./barra-de-lote";
import { useMenu } from "@/features/shell/hooks/use-menu";
import { useEquipos } from "@/features/team";
import { useReacomodo } from "../hooks/use-reacomodo";
import { useOcultos } from "../hooks/use-ocultos";
import { MenuConfiguracion } from "./menu-configuracion";
import { AvisoOcupado } from "./estado-ocupado";
import { ConversationItem } from "./conversation-item";

export function ConversationList({ activeId }: { activeId?: string }) {
  const account = useActiveAccount();
  const pendientes = useMenu().badges.inbox;
  const { filtros, consulta, cambiar, esAsesor, permitidas } = useFiltrosBandeja();
  const [nuevoContacto, setNuevoContacto] = useState(false);
  const { data: counts } = useInboxCounts();
  const query = useConversations(filtros);
  const { data: team } = useMembers();
  const { data: tags } = useTags();
  const { data: channels } = useChannels();
  const { data: embudos } = usePipelines();
  const basico = useActiveAccount()?.basico;
  const ocultos = useOcultos((s) => s.ids);
  const items = (query.data?.pages.flatMap((p) => p.items) ?? []).filter((c) => !ocultos.has(c.id));

  // Elegir varios chats para actuar sobre todos a la vez. Se sale al cambiar de vista o de filtro, al terminar y con Escape.
  const lote = useAccionesEnLote();
  // La elección recuerda en qué vista se hizo: al cambiar de vista o de filtro deja de valer sola.
  const [eleccion, setEleccion] = useState<{ clave: string; activa: boolean; ids: Set<string> }>({ clave: consulta, activa: false, ids: new Set() });
  const vigente = eleccion.clave === consulta;
  const seleccionando = vigente && eleccion.activa;
  const elegidos = vigente ? eleccion.ids : new Set<string>();
  const salirDeSeleccion = () => setEleccion({ clave: consulta, activa: false, ids: new Set() });
  const empezarASeleccionar = (primero?: string) => setEleccion({ clave: consulta, activa: true, ids: new Set(primero ? [primero] : []) });
  const puedeElegir = !!account && account.role !== "VIEWER" && !filtros.blocked;
  useEffect(() => {
    if (!seleccionando) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEleccion({ clave: consulta, activa: false, ids: new Set() });
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [seleccionando, consulta]);
  const idsVisibles = items.map((c) => c.id);
  const elegidosVigentes = idsVisibles.filter((id) => elegidos.has(id));
  const alternarChat = (id: string) => {
    const siguientes = new Set(elegidos);
    if (!siguientes.delete(id)) siguientes.add(id);
    setEleccion({ clave: consulta, activa: true, ids: siguientes });
  };
  // Atajos de teclado: solo cuando el foco no está en un campo de texto.
  const router = useRouter();
  const campoDeBusqueda = useRef<HTMLInputElement>(null);
  const [ayuda, setAyuda] = useState(false);
  const puedeActuar = !!account && account.role !== "VIEWER";
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      const el = e.target instanceof HTMLElement ? e.target : null;
      const escribiendo = !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || !!el.closest("[role=dialog]"));
      // Escape con un chat abierto vuelve a «Elige una conversación». No actúa si se está escribiendo, si hay un menú o ventana abiertos, si se está
      // eligiendo varios chats o mensajes, o si la ficha está desplegada sobre el chat (ahí Escape solo la cierra).
      if (e.key === "Escape") {
        if (!activeId || escribiendo || seleccionando || e.defaultPrevented || document.querySelector("[role=menu], [role=dialog], [data-escape-pendiente]")) return;
        router.push(consulta ? `/bandeja?${consulta}` : "/bandeja");
        return;
      }
      const accion = atajoDeTecla({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, escribiendo });
      if (!accion) return;
      e.preventDefault();
      if (accion === "ayuda") return setAyuda(true);
      if (accion === "buscar") return campoDeBusqueda.current?.focus();
      if (accion === "archivar") {
        if (activeId && puedeActuar && !lote.isPending) lote.mutate({ accion: { tipo: filtros.archived ? "desarchivar" : "archivar" }, chats: [{ id: activeId, personId: "" }] });
        return;
      }
      const destino = chatVecino(items.map((c) => c.id), activeId, accion === "siguiente" ? 1 : -1);
      if (destino && destino !== activeId) router.push(consulta ? `/bandeja/${destino}?${consulta}` : `/bandeja/${destino}`);
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  });
  const { data: equipos = [] } = useEquipos();
  const filtrosAvanzados = [filtros.channelId, filtros.assigneeId, filtros.teamId, filtros.tagId, filtros.stageId, filtros.favorite].filter(Boolean).length;
  const etiquetasElegidas = etiquetasDelFiltro(filtros.tagId);
  const nombreDeLaLista = filtros.favorite ? "Favoritos" : etiquetasElegidas.length > 1 ? `${etiquetasElegidas.length} etiquetas` : etiquetasElegidas.length === 1 ? tags?.find((t) => t.id === etiquetasElegidas[0])?.name : undefined;
  const hayFiltros = filtrosAvanzados > 0 || !!filtros.search;

  // Búsqueda: se escribe sin demora y pasa a la dirección a los 300 ms. `ultimoEnviado` evita pisar lo que se sigue
  // escribiendo cuando la dirección responde, y deja entrar los cambios de afuera (atrás, «Limpiar filtros»).
  const [texto, setTexto] = useState(filtros.search ?? "");
  const ultimoEnviado = useRef(filtros.search ?? "");
  useEffect(() => {
    const enLaDireccion = filtros.search ?? "";
    if (enLaDireccion !== ultimoEnviado.current) {
      ultimoEnviado.current = enLaDireccion;
      setTexto(enLaDireccion);
    }
  }, [filtros.search]);
  useEffect(() => {
    const espera = setTimeout(() => {
      const limpio = texto.trim();
      if (limpio !== ultimoEnviado.current) {
        ultimoEnviado.current = limpio;
        cambiar({ search: limpio || undefined });
      }
    }, 300);
    return () => clearTimeout(espera);
  }, [texto, cambiar]);

  // Posición de la lista: se recuerda para cuando vuelve a mostrarse (en móvil se oculta al abrir un chat y el
  // navegador la reinicia) y vuelve al principio cuando la persona cambia de vista o de filtro.
  const scrollRef = useRef<HTMLDivElement>(null);
  useReacomodo(scrollRef, idsVisibles, consulta);
  const posicion = useRef(0);
  const claveDeVista = consulta;
  const claveAnterior = useRef(claveDeVista);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (claveAnterior.current !== claveDeVista) {
      claveAnterior.current = claveDeVista;
      posicion.current = 0;
      el.scrollTop = 0;
    } else if (!activeId) {
      el.scrollTop = posicion.current;
    }
  }, [claveDeVista, activeId]);

  // Desde 1280 px los filtros van en una columna fija a la izquierda; por debajo, en el desplegable «Filtrando por».
  const hayColumna = useMediaQuery(ANCHO.columna);
  // Con un chat abierto y su ficha desplegada en pantallas que no son amplias (menos de 1536 px), la columna se esconde para que el chat no
  // quede angosto; los filtros pasan al desplegable de la lista, como en pantallas más chicas. Al cerrar la ficha, vuelve la columna.
  const fichaAbierta = useVista((s) => s.ficha) ?? false;
  const pantallaAmplia = useMediaQuery("(min-width: 1536px)");
  const conColumna = hayColumna && !(!!activeId && fichaAbierta && !pantallaAmplia);
  // «Todas» es volver al punto de partida: además de la vista, suelta asesores, etiquetas, favoritos y canales (la búsqueda se queda).
  const soltarFiltros = { assigneeId: undefined, teamId: undefined, tagId: undefined, stageId: undefined, favorite: undefined, channelId: undefined };
  const [administrandoEtiquetas, setAdministrandoEtiquetas] = useState(false);
  const [administrandoDelSistema, setAdministrandoDelSistema] = useState(false);
  const puedeAdministrarEtiquetas = !!account && ["OWNER", "ADMIN", "MANAGER"].includes(account.role);
  // Las etiquetas del sistema van en su sección; el resto, en «Etiquetas». Las dos usan el mismo filtro (varias a la vez, «cualquiera»).
  const ordenEtiquetas = useVista((s) => s.ordenEtiquetas);
  const normales = tags ? ordenarEtiquetas(tags.filter((t) => !t.systemKey), ordenEtiquetas) : undefined;
  const delSistema = tags ? ordenarEtiquetas(tags.filter((t) => !!t.systemKey), ordenEtiquetas) : undefined;
  const idsDelSistema = new Set((delSistema ?? []).map((t) => t.id));
  const alternarEtiquetaDelFiltro = (id: string) =>
    cambiar({ tagId: alternarEtiqueta(filtros.favorite ? undefined : (new URLSearchParams(window.location.search).get("etiqueta") ?? undefined), id), favorite: undefined });
  const quitarEtiquetas = (esDelGrupo: (id: string) => boolean) => {
    // Igual que al marcar: se parte de lo que dice la barra de direcciones, no de la última pantalla pintada.
    const resto = etiquetasDelFiltro(new URLSearchParams(window.location.search).get("etiqueta") ?? undefined).filter((id) => !esDelGrupo(id));
    cambiar({ tagId: resto.length ? resto.join(",") : undefined });
  };
  const secciones: Secciones = {
    favoritos: <FilaDeFavoritos activa={!!filtros.favorite} onClick={() => cambiar({ favorite: filtros.favorite ? undefined : true, tagId: undefined })} />,
    // Un asesor solo ve lo suyo y no filtra por responsable.
    asesores: esAsesor ? null : (
      <SeccionDeAsesores
        puedeAnadir={!!account && ["OWNER", "ADMIN"].includes(account.role)}
        miembros={team?.members ?? []}
        elegidos={idsDelFiltro(filtros.assigneeId)}
        onAlternar={(id) => cambiar((actuales) => ({ assigneeId: alternarIdDelFiltro(actuales.assigneeId, id) }))}
        onQuitar={() => cambiar({ assigneeId: undefined })}
      />
    ),
    equipos: (
      <SeccionDeEquipos
        equipos={equipos}
        elegidos={idsDelFiltro(filtros.teamId)}
        onAlternar={(id) => cambiar((actuales) => ({ teamId: alternarIdDelFiltro(actuales.teamId, id) }))}
        onQuitar={() => cambiar({ teamId: undefined })}
      />
    ),
    etiquetas: (
      <SeccionDeEtiquetas
        etiquetas={normales}
        elegidas={etiquetasElegidas.filter((id) => !idsDelSistema.has(id))}
        onAlternar={alternarEtiquetaDelFiltro}
        onQuitar={() => quitarEtiquetas((id) => !idsDelSistema.has(id))}
        onEditar={puedeAdministrarEtiquetas ? () => setAdministrandoEtiquetas(true) : undefined}
      />
    ),
    sistema: (
      <SeccionDeEtiquetasDelSistema
        etiquetas={delSistema}
        elegidas={etiquetasElegidas.filter((id) => idsDelSistema.has(id))}
        onAlternar={alternarEtiquetaDelFiltro}
        onQuitar={() => quitarEtiquetas((id) => idsDelSistema.has(id))}
        onEditar={puedeAdministrarEtiquetas ? () => setAdministrandoDelSistema(true) : undefined}
      />
    ),
    etapas: (
      <SeccionDeEtapas
        embudos={basico ? [] : embudos}
        elegidas={idsDelFiltro(filtros.stageId)}
        onAlternar={(id) => cambiar((actuales) => ({ stageId: alternarIdDelFiltro(actuales.stageId, id) }))}
        onQuitar={() => cambiar({ stageId: undefined })}
        hrefEditar={!!account && ["OWNER", "ADMIN"].includes(account.role) ? "/ajustes?tab=embudo" : undefined}
      />
    ),
    canales: (
      <SeccionDeCanales
        canales={channels ?? []}
        elegidos={idsDelFiltro(filtros.channelId)}
        onAlternar={(id) => cambiar((actuales) => ({ channelId: alternarIdDelFiltro(actuales.channelId, id) }))}
        onQuitar={() => cambiar({ channelId: undefined })}
      />
    ),
  };

  // «Eliminar filtros»: vuelve a la vista de partida sin canal, asesores, etiquetas, etapas, favoritos, archivadas, bloqueados ni búsqueda.
  const vistaDePartida: InboxView = esAsesor ? "mine" : "all";
  const hayActivos = hayFiltros || !!filtros.favorite || !!filtros.archived || !!filtros.blocked || filtros.view !== vistaDePartida;
  const limpiarTodo = () => {
    setTexto("");
    cambiar({ view: vistaDePartida, archived: undefined, blocked: undefined, ...quitarFiltros });
  };
  const quitarFiltros = { channelId: undefined, assigneeId: undefined, teamId: undefined, tagId: undefined, stageId: undefined, favorite: undefined, search: undefined };

  const vacio = filtros.search
    ? { titulo: `Nada coincide con «${filtros.search}»`, descripcion: "Prueba con otra palabra del nombre, el teléfono o el mensaje." }
    : filtrosAvanzados
      ? { titulo: "Ningún chat cumple estos filtros", descripcion: "Quita alguno para ver más conversaciones." }
      : filtros.blocked
        ? { titulo: "No tienes contactos bloqueados", descripcion: "Los contactos que bloquees aparecerán aquí, con la opción de desbloquearlos desde el menú ⋯ del chat." }
        : filtros.archived
          ? { titulo: "No tienes chats archivados", descripcion: "Los chats que archives aparecerán aquí. Si el cliente escribe de nuevo, vuelven solos a la bandeja." }
          : VACIO_DE_VISTA[filtros.view];

  return (
    <>
    {conColumna ? (
      <ColumnaDeFiltros
        vista={filtros.view}
        permitidas={permitidas}
        conteo={counts}
        aparte={filtros.archived ? "archivadas" : filtros.blocked ? "bloqueados" : undefined}
        onLimpiar={limpiarTodo}
        hayActivos={hayActivos}
        onElegir={(v) => cambiar({ view: v, archived: undefined, blocked: undefined, ...(v === "all" ? soltarFiltros : {}) })}
        onArchivadas={() => cambiar({ archived: true, blocked: undefined })}
        onBloqueados={() => cambiar({ blocked: true, archived: undefined })}
        secciones={secciones}
      />
    ) : null}
    {puedeAdministrarEtiquetas ? <AdministrarEtiquetas open={administrandoEtiquetas} onOpenChange={setAdministrandoEtiquetas} /> : null}
    {puedeAdministrarEtiquetas ? <AdministrarEtiquetas delSistema open={administrandoDelSistema} onOpenChange={setAdministrandoDelSistema} /> : null}
    <section className="flex h-full w-full flex-col border-r border-border bg-surface lg:w-[400px] lg:shrink-0 xl:w-[340px] 2xl:w-[400px]">
      <header className="space-y-3 px-4 pt-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="sr-only">Bandeja</h1>
          <div className="flex min-w-0 items-center gap-2" aria-hidden>
            <span className="truncate text-[20px] font-bold tracking-tight text-foreground">RedzyChats</span>
            <span
              title={pendientes > 0 ? `${pendientes} sin ver` : "Todo visto"}
              className="rounded-full bg-[#eef1f7] px-2.5 py-0.5 text-[13px] font-bold text-foreground tabular dark:bg-foreground/10"
            >
              {pendientes > 99 ? "99+" : pendientes}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {puedeAdministrarEtiquetas ? <BotonAdministrarEtiquetas onClick={() => setAdministrandoEtiquetas(true)} /> : null}
            <MenuConfiguracion />
            {account && account.role !== "VIEWER" ? (
              <Tip content="Añadir contacto">
                <Button variant="primary" size="icon" onClick={() => setNuevoContacto(true)} aria-label="Añadir contacto" className="size-10 rounded-full p-0 shadow-sm">
                  <Plus className="size-5" strokeWidth={2.5} />
                </Button>
              </Tip>
            ) : null}
          </div>
        </div>
        <AvisoOcupado />
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" />
          <Input ref={campoDeBusqueda} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nombre, @usuario, teléfono o mensaje" className="h-10 rounded-full border-transparent bg-foreground/[0.045] pl-10 shadow-none placeholder:text-muted/70 focus:bg-surface" />
        </div>
        {!conColumna && (filtros.archived || filtros.blocked) ? (
          // Vista de archivados o bloqueados: una sola fila para volver a la bandeja (conserva la vista y los filtros que había).
          <button
            type="button"
            onClick={() => cambiar({ archived: undefined, blocked: undefined })}
            className="flex h-8 w-full items-center gap-2 rounded-lg text-[13px] font-semibold text-foreground transition hover:text-brand"
          >
            <ArrowLeft className="size-4" /> Volver a la bandeja
            <span className="ml-auto flex items-center gap-1.5 font-medium text-muted">
              {filtros.blocked ? <ShieldBan className="size-4" /> : <Archive className="size-4" />} {filtros.blocked ? "Bloqueados" : "Archivadas"}
            </span>
          </button>
        ) : null}
        {conColumna || filtros.archived || filtros.blocked ? null : (
          <FiltrosRapidos
            vista={filtros.view}
            permitidas={permitidas}
            conteo={counts}
            favoritos={!!filtros.favorite}
            hayListaActiva={filtrosAvanzados > 0}
            onVista={(v) => cambiar({ view: v, ...(v === "all" ? soltarFiltros : { favorite: undefined }) })}
            onFavoritos={() => cambiar(filtros.favorite ? { favorite: undefined } : { favorite: true, tagId: undefined, view: permitidas.includes("all") ? "all" : "mine" })}
          />
        )}
        {conColumna || filtros.archived || filtros.blocked ? null : (
          <PanelDeFiltros
            vista={filtros.view}
            permitidas={permitidas}
            conteo={counts}
            listaActiva={nombreDeLaLista}
            onLimpiar={limpiarTodo}
            hayActivos={hayActivos}
            onElegir={(v) => cambiar({ view: v, ...(v === "all" ? soltarFiltros : {}) })}
            onArchivadas={() => cambiar({ archived: true })}
            onBloqueados={() => cambiar({ blocked: true })}
            secciones={secciones}
          />
        )}
      </header>
      {seleccionando ? (
        <BarraSuperiorDeLote
          elegidos={elegidosVigentes.length}
          visibles={idsVisibles.length}
          onTodos={() => setEleccion({ clave: consulta, activa: true, ids: new Set(idsVisibles) })}
          onNinguno={() => setEleccion({ clave: consulta, activa: true, ids: new Set() })}
          onCancelar={salirDeSeleccion}
        />
      ) : null}
      <div
        ref={scrollRef}
        onScroll={(e) => {
          posicion.current = e.currentTarget.scrollTop;
        }}
        className="scroll-thin relative flex-1 overflow-y-auto"
      >
        {query.isPending ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex gap-3 px-4 py-3">
              <Skeleton className="size-11 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))
        ) : items.length === 0 ? (
          <EmptyState
            compact
            pose="orden"
            title={vacio.titulo}
            description={vacio.descripcion}
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                {hayFiltros ? (
                  <Button variant="secondary" size="sm" onClick={() => cambiar(quitarFiltros)}>
                    Limpiar filtros
                  </Button>
                ) : null}
                {!filtros.archived && !filtros.blocked && filtros.view !== "all" && permitidas.includes("all") ? (
                  <Button variant="ghost" size="sm" onClick={() => cambiar({ view: "all", ...quitarFiltros })}>
                    Ver todas
                  </Button>
                ) : null}
              </div>
            }
          />
        ) : (
          <>
            {items.map((c, indice) => (
              <ConversationItem
                key={c.id}
                indice={indice}
                c={c}
                active={c.id === activeId}
                consulta={consulta}
                busqueda={filtros.search}
                archivada={!!filtros.archived}
                seleccion={seleccionando ? { marcada: elegidos.has(c.id), alternar: () => alternarChat(c.id) } : undefined}
                onSeleccionar={puedeElegir ? () => empezarASeleccionar(c.id) : undefined}
              />
            ))}
            {query.hasNextPage ? (
              <div className="p-3 text-center">
                <Button variant="ghost" size="sm" onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage}>
                  Cargar más
                </Button>
              </div>
            ) : null}
          </>
        )}
      </div>
      {seleccionando ? (
        <BarraDeLote
          elegidos={elegidosVigentes.length}
          archivadas={!!filtros.archived}
          ocupada={lote.isPending}
          puedeAsignarse={!!account}
          onAccion={(accion) =>
            lote.mutate(
              { accion, chats: items.filter((c) => elegidos.has(c.id)).map((c) => ({ id: c.id, personId: c.person.id })) },
              { onSuccess: salirDeSeleccion },
            )
          }
        />
      ) : null}
      <Dialog open={ayuda} onOpenChange={setAyuda} title="Atajos de teclado" description="Funcionan cuando no estás escribiendo en un campo.">
        <dl className="space-y-2 text-sm">
          {ATAJOS.map((a) => (
            <div key={a.accion} className="flex items-center justify-between gap-4">
              <dt>{a.descripcion}</dt>
              <dd>
                <kbd className="rounded border border-border bg-surface-2 px-2 py-0.5 font-mono text-xs">{a.tecla}</kbd>
              </dd>
            </div>
          ))}
        </dl>
      </Dialog>
      <NuevoContactoDialog open={nuevoContacto} onOpenChange={setNuevoContacto} />
    </section>
    </>
  );
}
