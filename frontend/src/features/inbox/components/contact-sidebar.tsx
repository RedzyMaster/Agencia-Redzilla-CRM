"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { AlertTriangle, AtSign, BellOff, Bot, CalendarDays, ChevronDown, ChevronRight, Clock, CornerDownRight, ExternalLink, Globe, History, Mail, MapPin, Pencil, Image as ImageIcon, Plus, RefreshCw, Sparkles, Star, StickyNote, Tag, Target, Trash2, Trophy, X } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/lib/use-media";
import { DatosDelCliente } from "./datos-del-cliente";
import { Avatar, TagChip, Textarea, Tip } from "@/components/ui/primitives";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import { useVista } from "@/features/shell/store/vista.store";
import { useContactMutations, useContactProfile } from "@/features/contacts/hooks/use-contacts";
import { citaDelCliente } from "@/features/contacts/cita";
import { PAISES_TELEFONO } from "@/features/contacts/types";
import { formatPhone, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { datosDelCliente } from "../lib/datos-del-cliente";
import { erroresDeLaConversacion } from "../lib/errores";
import { inboxService } from "../api/inbox.service";
import { inboxKeys, useImagenDelMensaje, useMessages } from "../hooks/use-inbox";
import { historialDelChat } from "../lib/medios-del-chat";
import { estaVencido } from "../lib/plazos";
import type { ConversationDetail, Message } from "../types";
import { ChannelIcon } from "./channel-icon";
import { EtapaActual } from "./etapa-actual";
import { EtapasDelEmbudo } from "./etapas-del-embudo";
import { EtiquetasDialogo } from "./etiquetas-dialogo";
import { Bandera, BotonCopiar, CampoDeNota, conMenciones } from "./ficha-extras";
import { FichaHistorial } from "./ficha-historial";
import { useMembers } from "@/features/team";

const CLAVE_PLEGADO = "redzy.ficha.abierto.";

/** Si la persona dejó este bloque abierto o cerrado la última vez (por navegador). Sin dato, el valor por defecto. */
function recordarAbierto(id: string, porDefecto: boolean): boolean {
  try {
    const guardado = window.localStorage.getItem(CLAVE_PLEGADO + id);
    return guardado === null ? porDefecto : guardado === "1";
  } catch {
    return porDefecto;
  }
}

/** Un destello (un aro del color de la marca que se desvanece) sobre el elemento cada vez que cambia `valor`: avisa que algo se guardó. */
function useDestello(ref: RefObject<HTMLElement | null>, valor: number) {
  useEffect(() => {
    if (!valor) return;
    ref.current?.animate([{ boxShadow: "0 0 0 2px color-mix(in oklab, var(--brand) 55%, transparent)", offset: 0.5 }, { boxShadow: "0 0 0 2px transparent" }], { duration: 1400, easing: "ease-out" });
  }, [ref, valor]);
}

/** Las últimas fotos del chat en miniatura (hasta 3), para que el bloque de medios diga algo aun plegado. */
function MiniaturaChica({ m }: { m: Message }) {
  const { data: src } = useImagenDelMensaje(m.conversationId, m.id, true);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" className="size-5 rounded object-cover" /> : <span className="size-5 rounded bg-foreground/10" />;
}

/** Cada bloque en su propia tarjeta, con el mismo título, icono y espacio; se pliega con un movimiento suave y recuerda cómo se dejó. */
function Block({ id, icon, title, action, children, defaultOpen = true, recordar = true, cuenta, alerta, miniaturas }: { id: string; icon: ReactNode; title: string; action?: ReactNode; children: ReactNode; defaultOpen?: boolean; recordar?: boolean; cuenta?: number; alerta?: boolean; miniaturas?: ReactNode }) {
  const [open, setOpen] = useState(() => (recordar ? recordarAbierto(id, defaultOpen) : defaultOpen));
  // Al cerrar, el contenido sigue montado lo que dura el movimiento y luego se quita.
  const [montado, setMontado] = useState(open);
  const temporizador = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(temporizador.current), []);
  function alternar() {
    const siguiente = !open;
    setOpen(siguiente);
    window.clearTimeout(temporizador.current);
    if (siguiente) setMontado(true);
    else temporizador.current = window.setTimeout(() => setMontado(false), 200);
    if (!recordar) return;
    try {
      window.localStorage.setItem(CLAVE_PLEGADO + id, siguiente ? "1" : "0");
    } catch {
      /* sin almacenamiento: el bloque se pliega igual, solo que no se recuerda */
    }
  }
  return (
    <section className="mx-8 border-t border-border">
      <header className="flex items-center gap-2 pt-4 pb-3">
        <button onClick={alternar} aria-expanded={open} className="flex flex-1 cursor-pointer items-center gap-2.5 text-left text-[14px] font-semibold text-foreground">
          <span className="relative shrink-0 text-brand [&_svg]:size-[18px]">
            {icon}
            {alerta && cuenta ? <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-danger ring-2 ring-surface" /> : null}
          </span>
          <span>{title}</span>
          {cuenta ? (
            <span aria-hidden className={cn("rounded-full px-1.5 py-px text-[11px] leading-4 font-semibold tabular", alerta ? "bg-danger/15 text-danger" : "bg-surface-2 text-muted")}>
              {cuenta}
            </span>
          ) : null}
          {!open && miniaturas ? (
            <span aria-hidden className="ml-1 flex items-center gap-1">
              {miniaturas}
            </span>
          ) : null}
          <ChevronDown className={cn("ml-auto size-4 text-muted transition-transform duration-200", !open && "-rotate-90")} />
        </button>
        {action}
      </header>
      {montado ? (
        <div className={open ? "redzy-despliega" : "redzy-pliega"} style={{ gridTemplateRows: "1fr" }}>
          <div className="min-h-0 overflow-hidden">
            <div className="pb-5 pl-7">{children}</div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** Una fila de la lista de datos de ingreso: icono y nombre a la izquierda, su valor (y, si se puede, copiarlo) a la derecha. */
function FilaDeDato({ etiqueta, icono, valor, titulo, children, copiar, destello = 0, indice = 0 }: { etiqueta: string; icono: ReactNode; valor?: string | null; titulo?: string; children?: ReactNode; copiar?: string | null; destello?: number; indice?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useDestello(ref, destello);
  return (
    <div ref={ref} className="group/fila redzy-cae flex min-h-10 items-center justify-between gap-3 rounded-md py-2" style={{ animationDelay: `${indice * 45}ms` }}>
      <dt className="flex shrink-0 items-center gap-2 text-muted">
        <span aria-hidden className="[&_svg]:size-3.5">
          {icono}
        </span>
        {etiqueta}
      </dt>
      <dd className={cn("flex min-w-0 items-center justify-end gap-1 text-right", valor || children ? "font-semibold" : "text-muted")} title={titulo}>
        <span className="min-w-0 truncate">{children ?? (valor || "—")}</span>
        {copiar ? <BotonCopiar texto={copiar} que={etiqueta} /> : null}
      </dd>
    </div>
  );
}

/** El correo del contacto: con un clic se edita ahí mismo (Enter guarda, Esc cancela); si no tiene, un «Editar» en gris. */
function CorreoDelContacto({ correo, puedeEditar, guardando, onGuardar }: { correo: string | null; puedeEditar: boolean; guardando: boolean; onGuardar: (v: string) => void }) {
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState("");
  if (!puedeEditar) return correo ? <>{correo}</> : <span className="font-normal text-muted">—</span>;
  if (!editando) {
    return (
      <button
        type="button"
        onClick={() => {
          setBorrador(correo ?? "");
          setEditando(true);
        }}
        title={correo ? `${correo} · clic para cambiarlo` : undefined}
        className={cn("max-w-full cursor-pointer truncate transition hover:text-brand focus-visible:outline-2 focus-visible:outline-brand", !correo && "font-normal text-muted")}
      >
        {correo ?? "Editar"}
      </button>
    );
  }
  const guardar = () => {
    setEditando(false);
    const limpio = borrador.trim();
    if (limpio && limpio !== correo) onGuardar(limpio);
  };
  return (
    <form
      className="flex items-center justify-end"
      onSubmit={(e) => {
        e.preventDefault();
        guardar();
      }}
    >
      <input
        autoFocus
        type="email"
        value={borrador}
        disabled={guardando}
        maxLength={200}
        placeholder="correo@empresa.com"
        aria-label="Correo electrónico"
        onChange={(e) => setBorrador(e.target.value)}
        onBlur={guardar}
        onKeyDown={(e) => e.key === "Escape" && setEditando(false)}
        className="redzy-campo-abre h-8 w-44 rounded-lg border border-border-input bg-surface px-2.5 text-right text-[13px] font-normal outline-none focus:border-brand"
      />
    </form>
  );
}

/** El nombre del contacto: con un clic se edita ahí mismo (Enter guarda, Esc cancela). Sin permiso de editar, solo se lee. */
function NombreEditable({ nombre, nombreGuardado, puedeEditar, onGuardar, destello }: { nombre: string; nombreGuardado: string; puedeEditar: boolean; onGuardar: (v: string) => void; destello: number }) {
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useDestello(ref, destello);
  if (editando) {
    const guardar = () => {
      setEditando(false);
      const limpio = borrador.trim();
      if (limpio && limpio !== nombreGuardado) onGuardar(limpio);
    };
    return (
      <input
        autoFocus
        value={borrador}
        maxLength={120}
        aria-label="Nombre del contacto"
        onChange={(e) => setBorrador(e.target.value)}
        onBlur={guardar}
        onKeyDown={(e) => {
          if (e.key === "Enter") guardar();
          if (e.key === "Escape") setEditando(false);
        }}
        className="redzy-campo-abre h-8 w-full min-w-0 rounded-lg border border-border-input bg-surface px-2 font-display text-[18px] font-bold text-foreground outline-none focus:border-brand"
      />
    );
  }
  return (
    <div ref={ref} className="min-w-0 rounded-md">
      {puedeEditar ? (
        <button
          type="button"
          onClick={() => {
            setBorrador(nombreGuardado);
            setEditando(true);
          }}
          title="Clic para cambiar el nombre"
          className="block max-w-full cursor-pointer truncate text-left font-display text-[20px] leading-tight font-bold text-(--tono) transition hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
        >
          {nombre}
        </button>
      ) : (
        <p className="truncate font-display text-[20px] leading-tight font-bold text-(--tono)">{nombre}</p>
      )}
    </div>
  );
}

/** El país, por el código del teléfono (57 → Colombia). No hay un campo «país» en el contacto: sin teléfono o con un código raro, no se inventa. */
function paisDelTelefono(telefono: string | null): { code: string; name: string } | null {
  const digitos = telefono?.replace(/\D/g, "");
  if (!digitos) return null;
  return [...PAISES_TELEFONO].sort((x, y) => y.code.length - x.code.length).find((p) => digitos.startsWith(p.code)) ?? null;
}

/** Un apartado dentro de un bloque que junta varios (por ejemplo, Precalificación dentro de lo comercial). */
function Apartado({ titulo, children }: { titulo?: string; children: ReactNode }) {
  return (
    <div className="border-t border-border pt-3 first:border-t-0 first:pt-0">
      {titulo ? <h3 className="mb-2 text-[11px] font-semibold tracking-wide text-muted uppercase">{titulo}</h3> : null}
      {children}
    </div>
  );
}

/**
 * Barra lateral de la conversación, de arriba abajo: quién es, el agente de IA con su resumen, de dónde llegó,
 * lo compartido en el chat, lo comercial con las notas y, al final, los errores (solo si los hay).
 */
export type ModoFicha = "columna" | "superpuesta" | "pantalla";

/** Guardado a propósito: el bloque «Embudo de Ventas» de la ficha queda oculto hasta que se pida volver a mostrarlo. */
const MOSTRAR_BLOQUE_EMBUDO = false;

export function ContactSidebar({ conversation, modo = "columna", onCerrar, animarApertura = false }: { conversation: ConversationDetail; modo?: ModoFicha; onCerrar?: () => void; animarApertura?: boolean }) {
  const account = useActiveAccount();
  const acc = useSession((s) => s.activeAccountId);
  const qc = useQueryClient();
  const { data: profile, isPending: cargandoPerfil } = useContactProfile(conversation.personId);
  const { data: mensajes, isPending: cargandoMensajes, isError: falloMensajes } = useMessages(conversation.id);
  const errores = erroresDeLaConversacion(mensajes ?? []);
  const contact = useContactMutations(conversation.personId);
  const { data: equipoData } = useMembers();
  // «Atrás» en la hoja de vida vuelve a este chat.
  const consultaActual = useSearchParams().toString();
  const volverAqui = `?volver=${encodeURIComponent(usePathname() + (consultaActual ? `?${consultaActual}` : ""))}`;
  const [summarizing, setSummarizing] = useState(false);
  const enCelular = useMediaQuery("(max-width: 639px)");
  const [etiquetando, setEtiquetando] = useState(false);
  const [editando, setEditando] = useState<{ clave: string; texto: string } | null>(null);
  // La nota que se está quitando: se desvanece antes de borrarse de verdad.
  const [saliendo, setSaliendo] = useState<string | null>(null);
  const [destelloCorreo, setDestelloCorreo] = useState(0);
  const [destelloNombre, setDestelloNombre] = useState(0);
  const editarNotaDelChat = useMutation({
    mutationFn: (v: { messageId: string; body: string }) => inboxService.editNote(conversation.id, v.messageId, v.body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: inboxKeys.messages(acc, conversation.id) });
      setEditando(null);
      toast.success("Nota guardada");
    },
    onError: (e) => toast.error(e.message),
  });
  const borrarNotaDelChat = useMutation({
    mutationFn: (messageId: string) => inboxService.deleteNote(conversation.id, messageId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: inboxKeys.messages(acc, conversation.id) });
      toast.success("Nota quitada");
    },
    onError: (e) => {
      setSaliendo(null);
      toast.error(e.message);
    },
  });
  /** Quita la nota con un desvanecido: primero se anima y, a los 220 ms, se borra. */
  function quitarConAnimacion(clave: string, borrar: () => void) {
    setSaliendo(clave);
    window.setTimeout(borrar, 220);
  }

  const person = profile?.person;
  const referral = conversation.referral;
  const readOnly = account?.role === "VIEWER";
  const telefono = formatPhone(conversation.person.identifiers.find((i) => i.type === "PHONE")?.value) || "—";
  const nombre = conversation.person.name?.trim() || (telefono !== "—" ? telefono : "Sin nombre");
  // El mismo tono que usa el avatar de iniciales (ver Avatar), para que la franja y la foto combinen.
  const datosCliente = datosDelCliente(conversation.person.identifiers, conversation.channel.type);
  const tonoAvatar = [...nombre].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
  // La franja de color y el color oscuro de los títulos salen del mismo tono que el avatar; en tema oscuro cambian a tonos propios (franja honda, letras claras).
  const estiloDelTono = {
    "--t-claro": `hsl(${tonoAvatar} 45% 28%)`,
    "--t-osc": `hsl(${tonoAvatar} 70% 82%)`,
    "--f-claro": `hsl(${tonoAvatar} 55% 86%)`,
    "--f-osc": `hsl(${tonoAvatar} 30% 22%)`,
  } as CSSProperties;
  const usuario = datosCliente.usuario;
  const correo = conversation.person.identifiers.find((i) => i.type === "EMAIL")?.value.trim() || null;
  const pais = paisDelTelefono(datosCliente.telefono);
  const llegada = new Date(conversation.createdAt);
  const diaDeIngreso = llegada.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" }).replace(/ de /g, " ");
  const horaDeIngreso = llegada.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
  const origenCorto = referral ? (referral.headline ?? "Anuncio de Meta") : conversation.channel.name;
  // Cómo va la conversación, en el aro de la foto: atención vencida, esperando al equipo, activa o sin ventana.
  const estadoDelChat = estaVencido(conversation)
    ? { aro: "ring-danger", texto: "Atención vencida" }
    : conversation.awaitingSince
      ? { aro: "ring-warning", texto: "Esperando respuesta del equipo" }
      : conversation.window.isOpen
        ? { aro: "ring-success", texto: "Conversación activa" }
        : { aro: "ring-border-input", texto: "Sin ventana de respuesta abierta" };
  const historial = historialDelChat(mensajes ?? []);
  // Las notas internas: las que se escriben en la ficha y las que el equipo deja en el chat (esas llevan al mensaje al tocarlas).
  const notasInternas = [
    ...(person?.notes ?? []).map((n) => ({ clave: `f-${n.id}`, cuerpo: n.body, creada: n.createdAt, notaId: n.id, mensajeId: undefined as string | undefined, autor: undefined as string | null | undefined })),
    ...(mensajes ?? [])
      .filter((m) => m.type === "NOTE" && m.senderType === "USER" && !m.optimistic && m.body)
      .map((m) => ({ clave: `c-${m.id}`, cuerpo: m.body ?? "", creada: m.createdAt, notaId: undefined as string | undefined, mensajeId: m.id as string | undefined, autor: m.senderName })),
  ].sort((a, b) => new Date(b.creada).getTime() - new Date(a.creada).getTime());
  const nombresDelEquipo = (equipoData?.members ?? []).map((m) => m.name);
  // El historial de cambios: lo que el sistema dejó escrito en el chat (quién hizo qué), del más nuevo al más viejo.
  const cambios = (mensajes ?? [])
    .filter((m) => m.type === "NOTE" && m.senderType === "SYSTEM" && m.body)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 40);

  /** Lleva al chat a la nota interna (o al cambio) que se escribió ahí: la centra y la resalta un momento. En celular y pantallas medianas la ficha tapa el chat, así que primero se cierra. */
  function irAlMensaje(id: string) {
    const tapa = modo !== "columna";
    if (tapa) onCerrar?.();
    // Si las notas están ocultas, se muestran para poder llegar a ellas.
    const vista = useVista.getState();
    if (!vista.verNotas) vista.setVerNotas(true);
    if (!vista.verNotasDelSistema) vista.setVerNotasDelSistema(true);
    window.setTimeout(
      () => {
        const el = document.querySelector<HTMLElement>(`[data-mensaje-id="${CSS.escape(id)}"]`);
        if (!el) {
          toast.info("No encuentro ese mensaje en el chat: puede estar oculto («Ocultar notas») o más arriba, sin cargar.");
          return;
        }
        el.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
        // Un aro del color de la marca que se desvanece (con la API del navegador: la burbuja ya trae su propia animación de entrada).
        el.animate([{ boxShadow: "0 0 0 3px color-mix(in oklab, var(--brand) 55%, transparent)", offset: 0.55 }, { boxShadow: "0 0 0 3px transparent" }], { duration: 2400, easing: "ease-out" });
      },
      tapa ? 250 : 120,
    );
  }

  async function regenerate() {
    setSummarizing(true);
    try {
      await inboxService.summarize(conversation.id);
      qc.invalidateQueries({ queryKey: inboxKeys.detail(acc, conversation.id) });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSummarizing(false);
    }
  }

  /** Los botones de editar y quitar de una nota (arriba a la derecha de su tarjeta). */
  const accionesDeNota = (clave: string, cuerpo: string, quitar: () => void, quitando: boolean) =>
    readOnly ? null : (
      <>
        <Tip content="Editar nota">
          <button
            type="button"
            className="absolute top-1.5 right-8 grid size-6 place-items-center rounded-md text-muted transition-colors hover:bg-black/5 hover:text-brand focus-visible:outline-2"
            aria-label={`Editar la nota: ${cuerpo.slice(0, 40)}`}
            onClick={() => setEditando({ clave, texto: cuerpo })}
          >
            <Pencil className="size-3.5" />
          </button>
        </Tip>
        <Tip content="Quitar nota">
          <button
            type="button"
            className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-md text-muted transition-colors hover:bg-black/5 hover:text-danger focus-visible:outline-2"
            aria-label={`Quitar la nota: ${cuerpo.slice(0, 40)}`}
            disabled={quitando}
            onClick={quitar}
          >
            <Trash2 className="size-3.5" />
          </button>
        </Tip>
      </>
    );

  return (
    <aside
      aria-label="Ficha del contacto"
      style={estiloDelTono}
      className={cn(
        "scroll-thin overflow-y-auto border-l border-border bg-surface [--franja:var(--f-claro)] [--tono:var(--t-claro)] dark:[--franja:var(--f-osc)] dark:[--tono:var(--t-osc)]",
        // Columna fija en pantallas anchas; panel sobre el chat en las medianas; pantalla completa en el celular.
        modo === "columna" && "w-[340px] shrink-0 overflow-x-hidden",
        modo === "columna" && animarApertura && "redzy-ficha-abre",
        modo === "superpuesta" && "absolute inset-y-0 right-0 z-30 w-[360px] max-w-full shadow-pop",
        modo === "pantalla" && "fixed inset-0 z-50 w-full border-l-0 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[env(safe-area-inset-bottom)]",
      )}
    >
      {modo !== "columna" ? (
        <div className="flex items-center justify-between px-4 pt-3">
          {/* En el celular la ficha ocupa toda la pantalla y el título sobra; queda solo para lectores de pantalla. */}
          <h2 className={cn("font-display text-base font-bold", modo === "pantalla" && "sr-only")}>Ficha</h2>
          <button type="button" onClick={onCerrar} aria-label="Cerrar ficha" className="ml-auto grid size-8 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-foreground">
            <X className="size-4" />
          </button>
        </div>
      ) : (
        // En columna, la misma cabecera que la de los filtros: título y un botón redondo de línea fina que pliega la columna. Detrás, la inicial grande y muy suave.
        <div className="relative flex h-[4.5rem] items-center justify-between gap-2 bg-(--franja) px-4 pb-4 text-(--tono)">
          <h2 className="relative truncate text-[20px] font-bold tracking-tight">Datos de Contacto</h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Ocultar ficha"
            title="Ocultar la información del contacto"
            className="relative grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border border-current bg-transparent transition hover:border-brand hover:bg-brand hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <ChevronRight className="size-4" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* Identidad: quién es, siempre a la vista (no se pliega) */}
      <section aria-label="Identidad">
        {/* Fuera de la columna (panel o pantalla completa) no hay cabecera de color: la franja va sola. */}
        {modo !== "columna" ? <div className="h-10 bg-(--franja)" /> : null}
        <div className="relative -mt-5 rounded-t-3xl bg-surface px-8 pt-8 pb-1">
          <div className="flex items-center justify-center gap-3">
            {/* El aro de la foto dice cómo va la conversación; las insignias, si es favorita, está silenciada o la atiende Redzy. */}
            <span key={conversation.id} title={estadoDelChat.texto} className={cn("redzy-rebote relative block shrink-0 rounded-full ring-2 ring-offset-2 ring-offset-surface", estadoDelChat.aro)}>
              <Avatar name={nombre} src={conversation.person.avatarUrl} size={52} />
              {conversation.favorite || conversation.muted || conversation.aiEnabled ? (
                <span className="absolute -right-2 -bottom-1.5 flex -space-x-1">
                  {conversation.favorite ? (
                    <span title="Favorita" className="grid size-[18px] place-items-center rounded-full bg-amber-400 text-white ring-2 ring-surface">
                      <Star className="size-2.5 fill-current" />
                    </span>
                  ) : null}
                  {conversation.muted ? (
                    <span title="Silenciada" className="grid size-[18px] place-items-center rounded-full bg-foreground/70 text-background ring-2 ring-surface">
                      <BellOff className="size-2.5" />
                    </span>
                  ) : null}
                  {conversation.aiEnabled ? (
                    <span title="Redzy la está atendiendo" className="grid size-[18px] place-items-center rounded-full bg-success text-white ring-2 ring-surface">
                      <Bot className="size-2.5" />
                    </span>
                  ) : null}
                </span>
              ) : null}
            </span>
            <div className="min-w-0">
              <NombreEditable
                nombre={nombre}
                nombreGuardado={conversation.person.name?.trim() ?? ""}
                puedeEditar={!readOnly}
                destello={destelloNombre}
                onGuardar={(v) => contact.update.mutate({ name: v }, { onSuccess: () => setDestelloNombre(Date.now()) })}
              />
              <p className="group/fila flex items-center gap-1.5 text-[13.5px] leading-snug font-medium text-foreground/80">
                <ChannelIcon type={conversation.channel.type} />
                <span className="truncate">{telefono}</span>
                {telefono !== "—" ? <BotonCopiar texto={telefono} que="Teléfono" /> : null}
              </p>
            </div>
          </div>
          {/* Los datos de ingreso, en orden hacia abajo: ID, cuándo llegó y por dónde llegó (en el celular el ID ya se ve arriba). Entran en cascada. */}
          <dl key={conversation.id} className="mt-4 divide-y divide-border text-[13px]">
            {enCelular ? null : <FilaDeDato indice={0} icono={<AtSign />} etiqueta="ID de Contacto" valor={usuario ? `@${usuario}`: null} titulo={usuario ? `@${usuario}`: undefined} copiar={usuario ? `@${usuario}`: null} />}
            <FilaDeDato indice={1} icono={<Mail />} etiqueta="Correo" titulo={correo ?? undefined} copiar={correo} destello={destelloCorreo}>
              <CorreoDelContacto correo={correo} puedeEditar={!readOnly} guardando={contact.setEmail.isPending} onGuardar={(v) => contact.setEmail.mutate(v, { onSuccess: () => setDestelloCorreo(Date.now()) })} />
            </FilaDeDato>
            <FilaDeDato indice={2} icono={<CalendarDays />} etiqueta="Fecha Ingreso" valor={diaDeIngreso} />
            <FilaDeDato indice={3} icono={<Clock />} etiqueta="Hora Ingreso" valor={horaDeIngreso} />
            <FilaDeDato indice={4} icono={<MapPin />} etiqueta="Origen" valor={origenCorto} titulo={origenCorto} />
            <FilaDeDato indice={5} icono={<Globe />} etiqueta="País">
              {pais ? (
                <span className="inline-flex items-center gap-1.5">
                  <Bandera codigo={pais.code} />
                  {pais.name}
                </span>
              ) : null}
            </FilaDeDato>
          </dl>
          <Link
            href={`/contactos/${conversation.personId}${volverAqui}`}
            className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-border-input bg-surface text-[13px] font-semibold text-foreground transition hover:border-brand hover:bg-brand hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <ExternalLink className="size-4" strokeWidth={1.75} />
            Más Información
          </Link>
          {account?.basico ? null : <EtapaActual opportunities={profile?.opportunities ?? []} readOnly={readOnly} />}
          <div className="mt-4 space-y-2 text-[13px]">
            {person?.suggestions.length ? (
              <div className="rounded-lg bg-warning/10 px-2.5 py-2 text-warning">
                <p>Unión sugerida por confirmar.</p>
                <div className="mt-1.5 flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => contact.resolveSuggestion.mutate({ id: person.suggestions[0].id, accept: true })}>
                    Unir
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => contact.resolveSuggestion.mutate({ id: person.suggestions[0].id, accept: false })}>
                    No es la misma
                  </Button>
                </div>
              </div>
            ) : null}
            {/* En el celular el encabezado del chat solo trae el nombre y el teléfono: aquí van siempre a la vista el teléfono, el ID y el usuario. */}
            {enCelular ? <DatosDelCliente identificadores={person?.identifiers ?? []} canal={conversation.channel.type} envuelve /> : null}
          </div>
        </div>
      </section>

      {/* El resumen de Redzy, centrado y sin título (el título queda solo para lectores de pantalla). */}
      <section aria-labelledby="titulo-resumen" className="px-8 pt-1 pb-6 text-center">
        <h2 id="titulo-resumen" className="sr-only">
          Redzy y resumen
        </h2>
        <h3 className="mb-2 text-[11px] font-semibold tracking-wide text-muted uppercase">Resumen de Redzy</h3>
        <div className="flex items-start justify-center gap-2">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-brand" />
          {conversation.summary ? (
            <p className="text-[13.5px] leading-relaxed text-foreground/90">{conversation.summary}</p>
          ) : (
            <p className="text-[13px] text-muted">Redzy escribirá el resumen con los próximos mensajes.</p>
          )}
          <button onClick={regenerate} className="shrink-0 rounded p-1 text-muted hover:bg-surface-2 hover:text-foreground" aria-label="Regenerar resumen">
            <RefreshCw className={cn("size-3.5", summarizing && "animate-spin")} />
          </button>
        </div>
      </section>

      {/* Las etiquetas que tiene el cliente: se quitan con la «×» y se ponen con «Añadir». */}
      <Block id="etiquetas" icon={<Tag />} title="Etiquetas" cuenta={conversation.person.tags.length}>
        <div className="flex flex-wrap items-center gap-1.5">
          {conversation.person.tags.length ? (
            conversation.person.tags.map((t) => <TagChip key={t.tag.id} name={t.tag.name} color={t.tag.color} ai={t.source === "AI"} onRemove={readOnly ? undefined : () => contact.untag.mutate(t.tag.id)} />)
          ) : (
            <p className="text-[13px] text-muted">Todavía no tiene etiquetas.</p>
          )}
          {readOnly ? null : (
            <button
              type="button"
              onClick={() => setEtiquetando(true)}
              aria-label="Añadir o quitar etiquetas"
              className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border border-dashed border-border-input px-2 text-xs font-medium text-muted transition hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
            >
              <Plus className="size-3" /> Añadir
            </button>
          )}
        </div>
        {etiquetando ? <EtiquetasDialogo persona={{ id: conversation.personId, name: conversation.person.name, tags: conversation.person.tags }} open onOpenChange={setEtiquetando} /> : null}
      </Block>

      {/* Lo compartido en el chat */}
      <Block
        id="medios"
        icon={<ImageIcon />}
        title="Medios y archivos"
        defaultOpen={false}
        cuenta={historial.total}
        miniaturas={historial.fotos.slice(0, 3).map((m) => (
          <MiniaturaChica key={m.id} m={m} />
        ))}
      >
        <FichaHistorial conversationId={conversation.id} mensajes={mensajes ?? []} cargando={cargandoMensajes} fallo={falloMensajes} />
      </Block>

      {/* El bloque «Embudo de Ventas» está oculto por ahora (la tarjeta «Etapa actual» de arriba hace su trabajo). Para volver a mostrarlo, poner MOSTRAR_BLOQUE_EMBUDO en true. */}
      {MOSTRAR_BLOQUE_EMBUDO && !account?.basico ? (
        <>
          {/* En qué etapa está en cada embudo (puede estar en varios) */}
          <Block id="etapas" icon={<Trophy />} title="Embudo de Ventas" defaultOpen={false}>
            <EtapasDelEmbudo personId={conversation.personId} conversationId={conversation.id} nombre={nombre} opportunities={profile?.opportunities ?? []} score={person?.score} readOnly={readOnly} />
          </Block>
        </>
      ) : null}

      {/* Precalificación y notas internas del cliente */}
      <Block id="notas" icon={<StickyNote />} title="Notas Internas" defaultOpen={false} cuenta={notasInternas.length}>
        <div className="space-y-3">
          {person?.qualification?.length ? (
            <Apartado titulo="Precalificación">
              <dl className="space-y-2 text-[13px]">
                {person.qualification.map((q) => (
                  <div key={q.key} className="break-words">
                    <dt className="flex items-center gap-1 text-[11px] font-semibold text-muted uppercase">
                      <Target className="size-3" /> {q.key}
                    </dt>
                    <dd>
                      {q.answer}
                      {citaDelCliente(q.quote) ? <span className="text-muted"> · «{citaDelCliente(q.quote)}»</span> : null}
                    </dd>
                  </div>
                ))}
              </dl>
            </Apartado>
          ) : null}

          <Apartado titulo={person?.qualification?.length ? "Notas Internas" : undefined}>
            <div className="space-y-2">
              {/* Mientras llega el perfil, dos barras grises que parpadean en vez de un hueco. */}
              {cargandoPerfil && notasInternas.length === 0 ? (
                <div role="status" aria-label="Cargando notas" className="space-y-2">
                  <div className="h-12 animate-pulse rounded-lg bg-foreground/10" />
                  <div className="h-12 animate-pulse rounded-lg bg-foreground/10" />
                </div>
              ) : null}
              {notasInternas.map((n) =>
                editando?.clave === n.clave ? (
                  <div key={n.clave} className="space-y-1.5 rounded-lg bg-note p-2">
                    <Textarea
                      autoFocus
                      onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
                      value={editando.texto}
                      onChange={(e) => setEditando({ clave: n.clave, texto: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setEditando(null);
                      }}
                      aria-label="Editar la nota"
                      className="min-h-16 bg-surface text-[13px]"
                      rows={3}
                    />
                    <div className="flex justify-end gap-1.5">
                      <Button size="sm" variant="ghost" onClick={() => setEditando(null)}>
                        Cancelar
                      </Button>
                      <Button
                        size="sm"
                        disabled={!editando.texto.trim() || editando.texto.trim() === n.cuerpo || editarNotaDelChat.isPending || contact.editNote.isPending}
                        onClick={() => {
                          if (n.mensajeId) editarNotaDelChat.mutate({ messageId: n.mensajeId, body: editando.texto });
                          else contact.editNote.mutate({ noteId: n.notaId!, body: editando.texto }, { onSuccess: () => setEditando(null) });
                        }}
                      >
                        Guardar
                      </Button>
                    </div>
                  </div>
                ) : n.mensajeId ? (
                  <div key={n.clave} className={cn("group relative", saliendo === n.clave ? "redzy-nota-sale" : "redzy-nota-entra")}>
                    <button
                      type="button"
                      onClick={() => irAlMensaje(n.mensajeId!)}
                      aria-label={`Ir a la nota en el chat: ${n.cuerpo.slice(0, 40)}`}
                      className="block w-full cursor-pointer rounded-lg bg-note px-2.5 py-2 text-left text-[13px] transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-brand"
                    >
                      <span className={cn("line-clamp-3 whitespace-pre-wrap", !readOnly && "pr-14")}>{conMenciones(n.cuerpo, nombresDelEquipo)}</span>
                      <span className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
                        <span className="min-w-0 truncate">{n.autor ?? "Equipo"}</span>
                        <span className="shrink-0">· {timeAgo(n.creada)}</span>
                        <span title="Ver en el chat" className="ml-auto shrink-0 text-foreground/60 transition group-hover:text-brand">
                          <CornerDownRight className="size-3.5" aria-hidden />
                        </span>
                      </span>
                    </button>
                    {accionesDeNota(n.clave, n.cuerpo, () => quitarConAnimacion(n.clave, () => borrarNotaDelChat.mutate(n.mensajeId!)), borrarNotaDelChat.isPending)}
                  </div>
                ) : (
                  <div key={n.clave} className={cn("group relative rounded-lg bg-note px-2.5 py-2 text-[13px]", saliendo === n.clave ? "redzy-nota-sale" : "redzy-nota-entra")}>
                    <span className={readOnly ? "" : "block pr-14"}>{conMenciones(n.cuerpo, nombresDelEquipo)}</span>
                    <p className="mt-0.5 text-[11px] text-muted">{timeAgo(n.creada)}</p>
                    {accionesDeNota(n.clave, n.cuerpo, () => quitarConAnimacion(n.clave, () => contact.removeNote.mutate({ noteId: n.notaId!, conversationId: conversation.id })), contact.removeNote.isPending)}
                  </div>
                ),
              )}
              {!readOnly ? (
                <CampoDeNota
                  guardando={contact.addNote.isPending}
                  onGuardar={(texto, mencionados, limpiar) => contact.addNote.mutate({ body: texto, pinned: true, conversationId: conversation.id, mentionIds: mencionados }, { onSuccess: limpiar })}
                />
              ) : null}
            </div>
          </Apartado>
        </div>
      </Block>

      {/* Quién hizo qué: lo que el sistema dejó escrito en el chat (cambios de asesor, de Redzy, notas…). Al tocar uno, el chat va a ese momento. */}
      <Block id="historial" icon={<History />} title="Historial de cambios" defaultOpen={false} cuenta={cambios.length}>
        {cambios.length === 0 ? (
          <p className="text-[13px] text-muted">{cargandoMensajes ? "Cargando…" : "Todavía no hay cambios registrados en este chat."}</p>
        ) : (
          <ul aria-label="Cambios registrados" className="scroll-thin max-h-72 space-y-1 overflow-y-auto pr-1">
            {cambios.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => irAlMensaje(m.id)} className="group block w-full cursor-pointer rounded-lg px-2 py-1.5 text-left text-[12.5px] transition hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-brand">
                  <span className="line-clamp-2 break-words whitespace-pre-line text-foreground/85">{m.body}</span>
                  <span className="mt-0.5 block text-[11px] text-muted">{timeAgo(m.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Block>

      {/* Registro de errores: por qué falló lo que se intentó enviar (plantilla rechazada por Meta, número que no existe, ventana cerrada…) y lo recibido que WhatsApp no entregó. Siempre al final, plegado. */}
      <Block id="errores" icon={<AlertTriangle />} title="Registro de errores" defaultOpen={false} cuenta={errores.length} alerta>
        {falloMensajes && !cargandoMensajes && errores.length === 0 ? (
          <p className="text-[13px] text-muted">No se pudieron cargar los mensajes</p>
        ) : errores.length === 0 ? (
          <p className="text-[13px] text-muted">{cargandoMensajes ? "Cargando…" : "Sin errores en esta conversación."}</p>
        ) : (
          // tabIndex: con teclado también se puede bajar por la lista cuando hay más de los que caben.
          <div data-testid="lista-de-errores" tabIndex={0} aria-label="Lista de errores" className="scroll-thin max-h-72 overflow-y-auto focus-visible:outline-2">
            <ul className="divide-y divide-border">
              {errores.map((e) => (
                <li key={e.id} className="space-y-0.5 py-2.5 text-[12px] leading-snug">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold text-danger">{e.titulo}</span>
                    <span className="shrink-0 text-[11px] text-muted tabular">
                      {new Date(e.createdAt).toLocaleDateString("es-CO", { day: "2-digit", month: "2-digit", year: "numeric" })} · {new Date(e.createdAt).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}
                    </span>
                  </div>
                  <p className="break-words text-foreground/80">
                    {e.explicacion ? <span className="block font-medium text-foreground">{e.explicacion}</span> : null}
                    <span className={e.explicacion ? "block text-[11px] text-muted" : undefined}>{e.detalle}</span>
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Block>
    </aside>
  );
}
