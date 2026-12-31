"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AlarmClock, AlertCircle, AlertTriangle, BellOff, Bot, BotOff, Check, CheckCheck, Clock, FileText, Image as ImagenIcono, MapPin, Mic, MoreHorizontal, Phone, Pin, Sparkles, Star, StarOff, Sticker, Video, type LucideIcon } from "lucide-react";
import { botAtiende, ETIQUETA_DE_PALOMITAS, iconoDeVistaPrevia, palomitasDelUltimo, textoDeVistaPrevia, type TipoDeVistaPrevia } from "../lib/resumen";
import { useCambioReciente } from "../hooks/use-cambio-reciente";
import { cuentaRegresiva, MUY_URGENTE_MS, URGENTE_MS, VENCIDA_VISIBLE_MS } from "../lib/plazos";
import { animarSalida } from "../hooks/use-reacomodo";
import { useReloj } from "../hooks/use-reloj";
import { Avatar } from "@/components/ui/primitives";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { useChannels } from "@/features/settings/hooks/use-settings";
import { useMemberMap } from "@/features/team";
import { horaDeLista } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useConversationActions, useEstadoPersonal, usePropuestasPendientes } from "../hooks/use-inbox";
import { InsigniaDeCanal } from "./channel-icon";
import { MenuDelChat } from "./menu-del-chat";
import { TextoResaltado } from "./texto-resaltado";
import { datosDelCliente } from "../lib/datos-del-cliente";
import type { ConversationListItem } from "../types";

/** Cuánto hay que mantener el dedo para abrir el menú de la fila en el celular. */
const PULSACION_LARGA_MS = 500;

/** Medidas de la fila: el tamaño de siempre (la lista ya no cambia de densidad). */
const medidas = { avatar: 44, fila: "gap-3 px-4 py-3", nombre: "text-[15px]", texto: "text-[13px]", arribaTexto: "mt-0.5", arribaEtiquetas: "mt-1.5" };

/** Modo «Seleccionar»: la fila muestra una casilla y tocarla marca o desmarca el chat en vez de abrirlo. */
export interface SeleccionDeFila {
  marcada: boolean;
  alternar: () => void;
}

export function ConversationItem({
  c,
  active,
  consulta,
  busqueda,
  archivada = false,
  seleccion,
  onSeleccionar,
  indice = 0,
}: {
  c: ConversationListItem;
  active: boolean;
  consulta?: string;
  busqueda?: string;
  archivada?: boolean;
  seleccion?: SeleccionDeFila;
  /** Empieza a elegir varios chats, con este ya marcado. Solo si quien mira puede. */
  onSeleccionar?: () => void;
  /** Lugar en la lista: las casillas de «Seleccionar» aparecen en cascada según este número. */
  indice?: number;
}) {
  const conNumero = c.unreadCount > 0;
  const sinLeer = conNumero || !!c.markedUnread;
  // El usuario de WhatsApp (@usuario), si el cliente lo tiene: sale al frente del nombre.
  const { usuario } = datosDelCliente(c.person.identifiers, c.channel.type);
  const palomitas = palomitasDelUltimo(c.lastMessage);
  const activarBot = useConversationActions(c.id).setAi;
  const favorito = useEstadoPersonal(c.id).favorito;
  const ahora = useReloj();
  // Cuenta regresiva del plazo para responder: solo mientras corre. Al vencer la etiqueta desaparece y vuelve con el plazo nuevo.
  const restante = c.status === "OPEN" && c.slaDueAt ? new Date(c.slaDueAt).getTime() - ahora : null;
  const conPlazo = restante !== null && restante > 0 ? restante : null;
  // Vencido: la etiqueta se queda una hora y después desaparece (vuelve sola si el chat recibe un plazo nuevo).
  const vencida = restante !== null && restante <= 0 && restante > -VENCIDA_VISIBLE_MS;
  const filaRef = useRef<HTMLDivElement>(null);
  const restaurar = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(restaurar.current), []);
  // Archivar o eliminar: la fila se encoge y se desliza y recién entonces se hace. Si no llega a salir (falló), vuelve a verse.
  const alSalir = (accion: () => void) => {
    const el = filaRef.current;
    void animarSalida(el).then(accion);
    clearTimeout(restaurar.current);
    restaurar.current = setTimeout(() => {
      el?.getAnimations().forEach((a) => a.cancel());
      if (el) el.style.overflow = "";
    }, 4000);
  };
  const vistaDeTipo = iconoDeVistaPrevia(c.lastMessagePreview);
  const variosCanales = (useChannels().data?.length ?? 0) > 1;
  const botActivo = botAtiende(c);
  const puedeBloquear = useActiveAccount()?.role !== "VIEWER";
  const recordatorios = c.reminders ?? { pending: 0, failed: 0, nextAt: null };
  const cuandoSale = recordatorios.nextAt ? new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(recordatorios.nextAt)) : null;
  // Como en WhatsApp: si hay una respuesta escrita y sin enviar, la fila la muestra como «Borrador:». No en el chat abierto
  // (ya está en la caja) ni al buscar (ahí se muestra dónde coincide lo buscado).
  const borrador = !active && !c.matchSnippet && c.draft ? c.draft.replace(/\s+/g, " ").trim() : null;
  // La IA dejó una respuesta propuesta en este chat y nadie la ha usado: se avisa en la fila (en el chat abierto ya se ve arriba del cuadro).
  const { data: conPropuestaPendiente } = usePropuestasPendientes();
  const conPropuesta = !active && !borrador && !c.matchSnippet && !!conPropuestaPendiente?.has(c.id);
  // Quien atiende el chat, si hay alguien asignado: su foto va en la esquina de abajo a la izquierda de la foto del cliente.
  const miembros = useMemberMap();
  const asesor = c.assigneeId ? miembros.get(c.assigneeId) : undefined;
  // Las dos insignias (18 px) se apoyan justo sobre el borde del círculo de la foto, a 45°: se separan de la esquina 0,146 del tamaño.
  const separacion = Math.round((0.146 * medidas.avatar - 9) * 10) / 10;
  const asesorCambio = useCambioReciente(asesor?.id);

  // Menú de la fila: botón ⋯ (al pasar el ratón o con el teclado), clic derecho y pulsación larga en pantallas táctiles.
  const [menuAbierto, setMenuAbiertoBase] = useState(false);
  // Con clic derecho el menú sale donde está el cursor; con el botón ⋯ o la pulsación larga, junto al botón.
  const [puntoDelMenu, setPuntoDelMenu] = useState<{ x: number; y: number } | null>(null);
  const setMenuAbierto = (v: boolean) => {
    setMenuAbiertoBase(v);
    if (!v) setPuntoDelMenu(null);
  };
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abrioConPulsacion = useRef(false);
  const cancelarPulsacion = () => {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = null;
  };

  return (
    // La línea fina (al 90 % del ancho, centrada) queda pegada justo debajo del chat y lo separa del siguiente; el último no lleva.
    <div ref={filaRef} data-fila-id={c.id} className="group relative pb-px after:pointer-events-none after:absolute after:inset-x-[5%] after:bottom-0 after:h-px after:bg-border/80 last:after:hidden">
      <Link
        // El enlace conserva la vista y los filtros de la lista: abrir un chat no los cambia.
        href={consulta ? `/bandeja/${c.id}?${consulta}` : `/bandeja/${c.id}`}
        aria-current={active ? "true" : undefined}
        onContextMenu={(e) => {
          e.preventDefault();
          if (seleccion) return;
          setPuntoDelMenu({ x: e.clientX, y: e.clientY });
          setMenuAbiertoBase(true);
        }}
        onTouchStart={() => {
          if (seleccion) return;
          abrioConPulsacion.current = false;
          temporizador.current = setTimeout(() => {
            abrioConPulsacion.current = true;
            setMenuAbierto(true);
          }, PULSACION_LARGA_MS);
        }}
        onTouchMove={cancelarPulsacion}
        onTouchEnd={cancelarPulsacion}
        onTouchCancel={cancelarPulsacion}
        onClick={(e) => {
          // Eligiendo varios chats: tocar la fila los marca, no abre el chat.
          if (seleccion) {
            e.preventDefault();
            seleccion.alternar();
            return;
          }
          // Si el menú se abrió con la pulsación larga, soltar el dedo no debe abrir el chat.
          if (abrioConPulsacion.current) {
            e.preventDefault();
            abrioConPulsacion.current = false;
          }
        }}
        className={cn(
          "relative mx-1.5 my-0 flex rounded-xl transition select-none hover:bg-surface-2/70 lg:select-auto [-webkit-touch-callout:none]",
          medidas.fila,
          // Colores: elegida (verde) > sin leer (rojo suave de la marca, además del número); el hover del resto es gris.
          // Un chat archivado no se pinta de amarillo aunque esté fijado.
          sinLeer && "bg-brand/[0.07] hover:bg-brand/[0.11]",
          active && "bg-success/15 hover:bg-success/15",
          seleccion?.marcada && "bg-success/15 hover:bg-success/15",
        )}
      >
        {seleccion ? (
          <span
            role="checkbox"
            aria-checked={seleccion.marcada}
            aria-label={`Elegir ${c.person.name ?? "la conversación"}`}
            style={{ animationDelay: `${Math.min(indice, 12) * 35}ms` }}
            className={cn("lista-casilla-entra mr-1 grid size-6 shrink-0 place-items-center self-center rounded-lg border-2 shadow-sm transition", seleccion.marcada ? "border-success bg-success text-white" : "border-foreground/45 bg-surface")}
          >
            {seleccion.marcada ? <Check className="size-4" strokeWidth={3.5} /> : null}
          </span>
        ) : null}
        <div className="flex shrink-0 flex-col items-center gap-1.5 self-start">
          <span className="relative">
            <Avatar name={c.person.name} src={c.person.avatarUrl} size={medidas.avatar} />
            {/* El canal (WhatsApp, web…) va en la esquina de abajo a la derecha de la foto, solo si la cuenta tiene varios: con uno solo todos los chats son del mismo. */}
            {variosCanales ? <InsigniaDeCanal type={c.channel.type} className="absolute" style={{ right: separacion, bottom: separacion }} /> : null}
            {/* Con asesor asignado: su foto, igual de chica y en la esquina contraria. */}
            {asesor ? (
              <span role="img" aria-label={`Atiende ${asesor.name}`} title={`Atiende ${asesor.name}`} className={cn("absolute grid size-[18px] place-items-center overflow-hidden rounded-full ring-2 ring-surface", asesorCambio && "lista-asesor-entra")} style={{ left: separacion, bottom: separacion }}>
                <Avatar name={asesor.name} src={asesor.avatarUrl} size={18} />
              </span>
            ) : null}
          </span>
          {/* Menú del chat (⋯): mismas opciones que el clic derecho. Se aísla de la fila para que sus clics no abran el chat. */}
          <span
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onContextMenu={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            onTouchCancel={(e) => e.stopPropagation()}
            className={seleccion ? "hidden" : "contents"}
          >
            {/* Con clic derecho el botón real se pone en el cursor (invisible): aquí queda el ⋯ de siempre, de color de marca, para ver cuál es el menú activo. */}
            {menuAbierto && puntoDelMenu ? (
              <span aria-hidden className="grid size-6 shrink-0 place-items-center text-brand">
                <MoreHorizontal className="size-4" />
              </span>
            ) : null}
            <MenuDelChat c={c} active={active} archivada={archivada} abierto={menuAbierto} onAbiertoChange={setMenuAbierto} onSeleccionar={onSeleccionar} alSalir={alSalir}>
              <button
                type="button"
                aria-label={`Más opciones de ${c.person.name ?? "la conversación"}`}
                // El botón se pone un instante en el punto del clic derecho para que el menú salga ahí (no se ve ni se toca).
                style={menuAbierto && puntoDelMenu ? { position: "fixed", left: puntoDelMenu.x, top: puntoDelMenu.y, width: 1, height: 1, opacity: 0, pointerEvents: "none" } : undefined}
                className={cn(
                  "relative grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-muted transition before:absolute before:-inset-2 max-md:before:-inset-[10px] before:content-[''] outline-none hover:text-brand focus-visible:text-brand",
                  menuAbierto && "text-brand",
                )}
              >
                <MoreHorizontal className="size-4" />
              </button>
            </MenuDelChat>
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className={cn("truncate text-foreground", medidas.nombre, sinLeer ? "font-bold" : "font-semibold")}>
              <TextoResaltado texto={c.person.name ?? "Sin nombre"} termino={busqueda} />
            </span>
            {usuario ? (
              <span title={`Usuario de WhatsApp: @${usuario}`} className="min-w-0 max-w-[45%] shrink truncate text-[12px] font-medium text-violet-700 dark:text-violet-300">
                <TextoResaltado texto={`@${usuario}`} termino={busqueda} />
              </span>
            ) : null}
            {conNumero ? (
              <span aria-label={`${c.unreadCount} sin leer`} className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-brand px-1.5 text-[11px] font-bold text-white tabular">
                {c.unreadCount}
              </span>
            ) : c.markedUnread ? (
              <span role="img" aria-label="Marcada como no leída" className="size-2.5 shrink-0 rounded-full bg-brand" />
            ) : null}
            {c.pinned ? (
              <span role="img" aria-label="Fijada" title="Fijada" className="shrink-0 self-center text-danger">
                <Pin className="size-4 rotate-45 fill-current" strokeWidth={2.5} />
              </span>
            ) : null}
            {c.muted ? (
              <span role="img" aria-label="Silenciada" title="Silenciada: sin sonido ni avisos" className="shrink-0 self-center text-muted">
                <BellOff className="size-3" />
              </span>
            ) : null}
            <span className="ml-auto flex shrink-0 items-center gap-2">
              {/* Recordatorios programados: rojo si alguno falló (hay que revisar el chat), si no, el día y la hora del próximo. */}
              {recordatorios.failed > 0 || recordatorios.pending > 0 ? (
                <span
                  role="img"
                  aria-label={recordatorios.failed > 0 ? "Falló un recordatorio programado" : "Recordatorio programado"}
                  title={recordatorios.failed > 0 ? "Falló un recordatorio programado: revisa el chat" : `Recordatorio programado: ${cuandoSale}`}
                  className={cn(
                    "grid size-6 place-items-center rounded-md ring-1 ring-inset",
                    recordatorios.failed > 0 ? "bg-danger/10 text-danger ring-danger/40" : "bg-info/10 text-info ring-info/40",
                  )}
                >
                  {recordatorios.failed > 0 ? <AlertTriangle className="size-4" strokeWidth={2.25} /> : <AlarmClock className="size-4" strokeWidth={2.25} />}
                </span>
              ) : null}
              <span className={cn("text-[11px] tabular", conNumero ? "font-bold text-brand" : sinLeer ? "font-semibold text-foreground" : "text-muted")}>{horaDeLista(c.lastMessageAt, ahora)}</span>
            </span>
          </div>
          <div className={cn("flex items-center gap-2", medidas.arribaTexto)}>
            {palomitas && !borrador ? (
              <span role="img" aria-label={ETIQUETA_DE_PALOMITAS[palomitas]} className={cn("shrink-0 transition-colors duration-500", palomitas === "leido" ? "text-info" : palomitas === "fallido" ? "text-danger" : "text-muted")}>
                {palomitas === "fallido" ? <AlertCircle className="size-3.5" /> : palomitas === "pendiente" ? <Clock className="size-3.5" /> : palomitas === "enviado" ? <Check className="size-3.5" /> : <CheckCheck className="size-3.5" />}
              </span>
            ) : null}
            <p className={cn("line-clamp-1 flex-1", medidas.texto, sinLeer ? "font-medium text-foreground" : "text-muted")}>
              {borrador ? (
                <>
                  <span className="font-semibold text-success">Borrador: </span>
                  {borrador}
                </>
              ) : c.matchSnippet ? (
                // Al buscar: el trozo del mensaje donde apareció lo buscado (no el último).
                <TextoResaltado texto={c.matchSnippet} termino={busqueda} />
              ) : (
                <>
                  {conPropuesta ? (
                    <span data-testid="fila-con-propuesta" className="font-semibold text-brand">
                      <Sparkles className="mr-1 inline size-3.5 align-[-2px]" />
                      Propuesta lista ·{" "}
                    </span>
                  ) : null}
                  {vistaDeTipo ? (
                    <>
                      <IconoDeTipo tipo={vistaDeTipo.tipo} />
                      <TextoResaltado texto={vistaDeTipo.texto} termino={busqueda} />
                    </>
                  ) : (
                    <TextoResaltado texto={textoDeVistaPrevia(c.lastMessagePreview) || "—"} termino={busqueda} />
                  )}
                </>
              )}
            </p>
            {/* Favorito: a la derecha del último mensaje. */}
            {puedeBloquear ? (
              <button
                type="button"
                aria-pressed={!!c.favorite}
                aria-label={c.favorite ? "Quitar de favoritos" : "Agregar a favoritos"}
                title={c.favorite ? "Favorito activado: pulsa para quitarlo" : "Favorito desactivado: pulsa para agregarlo"}
                disabled={favorito.isPending}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  favorito.mutate(!c.favorite);
                }}
                className={cn(
                  "group/fav relative -my-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded-md ring-1 ring-inset transition before:absolute before:-inset-2 max-md:before:-inset-[10px] before:content-[''] disabled:opacity-50",
                  c.favorite ? "text-[#eab308] ring-[#eab308]/50 hover:text-muted hover:ring-border" : "text-muted ring-border hover:text-[#eab308] hover:ring-[#eab308]/50",
                )}
              >
                {/* Activo: estrella amarilla llena; al pasar el mouse se ve «desactivado» (gris, con línea de corte). Desactivado: gris con línea de corte. */}
                {c.favorite ? (
                  <>
                    <Star className="size-4 fill-[#facc15] group-hover/fav:hidden" strokeWidth={2.25} />
                    <StarOff className="hidden size-4 group-hover/fav:block" strokeWidth={2.25} />
                  </>
                ) : (
                  <StarOff className="size-4" strokeWidth={2.25} />
                )}
              </button>
            ) : c.favorite ? (
              <span role="img" aria-label="Favorito" title="Favorito" className="-my-0.5 grid size-6 shrink-0 place-items-center rounded-md text-[#eab308] ring-1 ring-[#eab308]/50 ring-inset">
                <Star className="size-4 fill-[#facc15]" strokeWidth={2.25} />
              </span>
            ) : null}
          </div>
          <div className={cn("relative flex min-h-6 flex-wrap items-center gap-1.5 pr-8 text-[11px] text-muted", medidas.arribaEtiquetas)}>
            <div className="absolute top-0 right-0">
              {/* ¿El bot atiende este chat? Se distingue por forma y por color, en modo claro y oscuro.
                  Quien puede cambiarlo lo pulsa para encender o apagar el bot en este chat sin abrir la conversación;
                  el observador solo ve el icono. */}
              {puedeBloquear ? (
                <button
                  type="button"
                  aria-label={botActivo ? "Redzy activado. Pulsa para desactivarlo en este chat" : "Redzy desactivado. Pulsa para activarlo en este chat"}
                  title={botActivo ? "Redzy activado: pulsa para desactivarlo en este chat" : "Redzy desactivado: pulsa para activarlo en este chat"}
                  disabled={activarBot.isPending}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    activarBot.mutate(!botActivo);
                  }}
                  className={cn(
                    "relative grid size-6 cursor-pointer place-items-center rounded-md ring-1 ring-inset transition before:absolute before:-inset-2 max-md:before:-inset-[10px] before:content-[''] disabled:opacity-50",
                    botActivo ? "text-success ring-success/40 hover:text-muted hover:ring-border" : "text-muted ring-border hover:text-success hover:ring-success/40",
                  )}
                >
                  {botActivo ? <Bot className="size-4" strokeWidth={2.25} /> : <BotOff className="size-4" strokeWidth={2.25} />}
                </button>
              ) : (
                <span
                  role="img"
                  aria-label={botActivo ? "Redzy activado" : "Redzy desactivado"}
                  title={botActivo ? "Redzy activado" : "Redzy desactivado"}
                  className={cn(
                    "grid size-6 place-items-center rounded-md ring-1 ring-inset",
                    botActivo ? "text-success ring-success/40" : "text-muted ring-border",
                  )}
                >
                  {botActivo ? <Bot className="size-4" strokeWidth={2.25} /> : <BotOff className="size-4" strokeWidth={2.25} />}
                </span>
              )}
            </div>
            {conPlazo !== null ? (
              <span
                title="Tiempo que queda para responder a tiempo"
                className={cn(
                  "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium tabular transition-colors duration-500",
                  conPlazo <= URGENTE_MS ? "bg-danger/10 text-danger" : "bg-warning/15 text-[#b45309] dark:text-warning",
                  conPlazo <= MUY_URGENTE_MS && "lista-vence-pulso",
                )}
              >
                <Clock className="size-3" /> Vence en {cuentaRegresiva(conPlazo)}
              </span>
            ) : vencida ? (
              <span title="El plazo para responder ya venció" className="inline-flex items-center gap-1 rounded bg-danger/10 px-1.5 py-0.5 font-medium text-danger tabular">
                <Clock className="size-3" /> Vencida
              </span>
            ) : null}
            {botActivo ? (
              <span className="inline-flex items-center gap-1 rounded bg-info/10 px-1.5 py-0.5 font-medium text-info">
                <Bot className="size-3" /> Redzy atendiendo
              </span>
            ) : null}
            {c.person.tags.map((t) => (
              <span key={t.tag.id} className="truncate rounded-full px-2 py-0.5 font-bold" style={{ background: `${t.tag.color}18`, color: t.tag.color }}>
                {t.tag.name}
              </span>
            ))}
          </div>
        </div>
      </Link>
    </div>
  );
}

const ICONOS_DE_TIPO: Record<TipoDeVistaPrevia, LucideIcon> = { foto: ImagenIcono, sticker: Sticker, audio: Mic, video: Video, documento: FileText, ubicacion: MapPin, llamada: Phone };

/** El iconito que va antes de «Imagen», «Audio 0:32», «Documento»… en la vista previa de la fila. */
function IconoDeTipo({ tipo }: { tipo: TipoDeVistaPrevia }) {
  const Icono = ICONOS_DE_TIPO[tipo];
  return <Icono aria-hidden className="mr-1 inline size-3.5 align-[-2px]" strokeWidth={2.25} />;
}
