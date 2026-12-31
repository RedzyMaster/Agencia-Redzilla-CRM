"use client";

import { useActiveAccount } from "@/features/auth/store/session.store";
import { useEffect, useState, type ReactNode } from "react";
import { CalendarClock, Check, Info, MessageCircle, Send, Sparkles, Timer } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { useNextAction, useTaskMutations } from "@/features/tasks";
import { cn } from "@/lib/utils";
import { useAccionesSiguienteMensaje, useSiguienteMensaje } from "../hooks/use-inbox";
import type { ChannelType, ConversationDetail } from "../types";
import { Tip } from "@/components/ui/primitives";
import { ChannelIcon } from "./channel-icon";
import { ProgramarDialogo } from "./programar-dialogo";
import { aunNoTeEscribio, useVentanaCerrada } from "./window-countdown";

/** Lo que falta para que cierre la ventana de 24 h, puesto al día cada medio minuto. */
function useRestante(expiresAt: string | null) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!expiresAt) return null;
  const ms = Math.max(0, new Date(expiresAt).getTime() - ahora);
  return `${Math.floor(ms / 3_600_000)} h ${Math.floor((ms % 3_600_000) / 60_000)} min`;
}

const cuando = (d: Date) => format(d, "EEE d MMM, HH:mm", { locale: es });

/**
 * Franja de «Programar» arriba de cada chat: lo que sale solo hacia el cliente y a qué hora. Muestra el texto programado (con
 * Cambiar y Cancelar), la siguiente acción pendiente o el botón para programar. Todo se programa desde el mismo diálogo:
 * texto, plantilla o flujo.
 */
export function NextMessageBar({
  conversationId,
  channelType,
  nombre,
  window: ventana,
  abierto: abiertoFuera,
  onAbiertoChange,
  avisos,
}: {
  conversationId: string;
  channelType: ChannelType;
  nombre: string | null;
  window: ConversationDetail["window"];
  /** Si se pasa, la ventana se abre desde fuera (en el celular, «Programar» vive en el menú ⋮ del chat). */
  abierto?: boolean;
  onAbiertoChange?: (v: boolean) => void;
  /** Los plazos de atención (por vencer o vencidos): van a la derecha de la franja. */
  avisos?: ReactNode;
}) {
  const basico = useActiveAccount()?.basico;
  const { data: programado, isLoading } = useSiguienteMensaje(conversationId);
  const { data: tarea } = useNextAction(conversationId);
  const { complete } = useTaskMutations();
  const { cancelar } = useAccionesSiguienteMensaje(conversationId);
  const cerrada = useVentanaCerrada(ventana);
  const restante = useRestante(ventana.expiresAt);
  const [abiertoPropio, setAbiertoPropio] = useState(false);
  const abierto = abiertoFuera ?? abiertoPropio;
  const setAbierto = onAbiertoChange ?? setAbiertoPropio;
  const [inicial, setInicial] = useState<{ texto: string; hora: Date } | null>(null);

  const abrir = (texto?: string, hora?: Date) => {
    setInicial(texto ? { texto, hora: hora ?? new Date(Date.now() + 3_600_000) } : null);
    setAbierto(true);
  };

  const dialogo = <ProgramarDialogo conversationId={conversationId} channelType={channelType} nombre={nombre} window={ventana} open={abierto} onOpenChange={setAbierto} inicial={inicial} />;

  if (isLoading) return null;

  if (programado) {
    const sale = new Date(programado.runAt);
    const enviando = programado.status === "SENDING";
    return (
      <>
        <div role="status" className="flex items-start gap-3 border-b border-zinc-600 bg-zinc-700 text-zinc-50 [&_.text-muted]:text-zinc-300 px-4 py-2 text-[13px] max-sm:basis-full max-sm:flex-wrap max-sm:gap-y-1.5 max-sm:pr-8">
          <Send className="mt-0.5 size-4 shrink-0 text-zinc-100" />
          <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-2rem)]">
            <div className="font-medium">
              {enviando ? "Enviando el mensaje…" : "Mensaje programado"}
              <span className="ml-2 font-normal text-muted">{enviando ? "" : cuando(sale)}</span>
            </div>
            <p className="line-clamp-2 whitespace-pre-wrap break-words text-muted">{programado.body}</p>
          </div>
          {avisos}
          {enviando ? null : (
            <div className="flex shrink-0 gap-1.5 max-sm:ml-auto">
              <Button size="sm" variant="secondary" onClick={() => abrir(programado.body, sale)}>
                Cambiar
              </Button>
              <Button size="sm" variant="ghost" aria-label="Cancelar el mensaje programado" onClick={() => cancelar.mutate()} loading={cancelar.isPending}>
                Cancelar
              </Button>
            </div>
          )}
        </div>
        {dialogo}
      </>
    );
  }

  // R1 · En el Básico no hay seguimientos: la tarea no se muestra.
  // Una «siguiente acción» de antes (o la que sugiere la IA al entregar un chat) sigue a la vista hasta que se cierre.
  if (tarea && !basico) {
    const vence = new Date(tarea.dueAt);
    return (
      <>
        <div className="flex items-center gap-3 border-b border-zinc-600 bg-zinc-700 text-zinc-50 [&_.text-muted]:text-zinc-300 px-4 py-2 text-[13px] max-sm:basis-full max-sm:flex-wrap max-sm:gap-y-1.5 max-sm:pr-8">
          <CalendarClock className="size-4 shrink-0 text-zinc-100" />
          <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-2rem)]">
            <span className="font-medium">{tarea.title}</span>
            <span className="ml-2 text-muted">{cuando(vence)}</span>
            {tarea.suggestedByAi && tarea.reason ? (
              <span className="ml-2 inline-flex items-center gap-1 text-muted">
                <Sparkles className="size-3 text-brand" /> {tarea.reason}
              </span>
            ) : null}
          </div>
          {avisos}
          <div className="flex shrink-0 items-center gap-2 max-sm:ml-auto">
            <Button size="sm" variant="secondary" onClick={() => abrir()}>
              Programar
            </Button>
            <Button size="sm" variant="ghost" className="text-zinc-100 hover:bg-white/10 hover:text-white" onClick={() => complete.mutate({ id: tarea.id })}>
              <Check /> Hecha
            </Button>
          </div>
        </div>
        {dialogo}
      </>
    );
  }

  // La franja de arriba cuenta cómo está la ventana de 24 h (verde si está abierta, ámbar si no) y, al pulsarla, se programa un mensaje.
  const estado = !ventana.applies ? "libre" : aunNoTeEscribio(ventana) ? "sinEscribir" : cerrada ? "cerrada" : "abierta";
  const [titulo, detalle] =
    estado === "abierta"
      ? ["Ventana de servicio activa", `Puedes responder libremente. Cierra en ${restante ?? "—"}.`]
      : estado === "sinEscribir"
        ? ["Aún no te ha escrito", `Programa una plantilla${basico ? "" : " o un flujo"} para empezar.`]
        : estado === "cerrada"
          ? ["Ventana de servicio cerrada", `Pasaron las 24 h: programa una plantilla${basico ? "" : " o un flujo"}.`]
          : ["Conversación abierta", "Este canal no tiene ventana de 24 h: puedes responder libremente."];
  return (
    <>
      <button
        onClick={() => abrir()}
        aria-label="Programar"
        className={cn(
          "flex w-full items-center gap-3 border-b px-4 py-2 text-left text-[13px] transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand max-sm:hidden",
          // Verde: conversación abierta (sin ventana). Amarillo: ventana de servicio activa. Rojo: la ventana ya cerró o aún no escribió.
          estado === "libre" ? "border-success/30 bg-success/10 hover:bg-success/15" : estado === "abierta" ? "border-warning/40 bg-warning/15 hover:bg-warning/20" : "border-danger/30 bg-danger/10 hover:bg-danger/15",
        )}
      >
        {estado === "abierta" ? <ChannelIcon type={channelType} className="size-5 shrink-0" /> : estado === "libre" ? <MessageCircle className="size-5 shrink-0 text-success" /> : <Timer className="size-5 shrink-0 text-danger" />}
        <span className="min-w-0 flex-1 truncate">
          <span className="font-semibold text-foreground">{titulo}</span>
          <span className="ml-2 text-foreground/70">{detalle}</span>
        </span>
        {avisos}
        {estado === "abierta" ? <span className="shrink-0 rounded-full bg-warning/25 px-3 py-0.5 text-[12px] font-semibold text-foreground">24 horas</span> : null}
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand px-3 py-0.5 text-[12px] font-semibold text-brand-foreground">
          <CalendarClock className="size-3.5" /> Programar
        </span>
        <Tip content="Pulsa para programar un mensaje: se envía solo a la hora que elijas">
          <Info aria-hidden className="size-4 shrink-0 text-muted" />
        </Tip>
      </button>
      {dialogo}
    </>
  );
}
