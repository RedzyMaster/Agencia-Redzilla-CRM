import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createPortal } from "react-dom";
import { AlertCircle, ArrowRightLeft, Ban, Bot, Check, CheckCheck, ChevronDown, Clock, Download, Pencil, Trash2, FileText, Forward, Loader2, Mic, Music, Pause, Phone, Play, Reply, Smartphone, Smile, StickyNote, Star, Video, X } from "lucide-react";
import { format } from "date-fns";
import { Popover } from "@/components/ui/overlays";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/primitives";
import { useSession } from "@/features/auth/store/session.store";
import { inboxService } from "../api/inbox.service";
import { inboxKeys, useImagenDelMensaje } from "../hooks/use-inbox";
import { cn } from "@/lib/utils";
import type { LugarEnCascada } from "../lib/cascada";
import { nombreLegible } from "../lib/plantillas";
import { esReenviable, esReenviado } from "../lib/reenviar";
import type { Message } from "../types";
import { DeshacerAccion } from "./deshacer-accion";

function StatusIcon({ status }: { status: Message["status"] }) {
  // Estado visible de cada mensaje (enviado, entregado, leído, fallido).
  if (status === "PENDING") return <Clock className="size-3.5 text-muted" aria-label="Enviando" />;
  if (status === "SENT") return <Check className="size-3.5 text-muted" aria-label="Enviado" />;
  if (status === "DELIVERED") return <CheckCheck className="size-3.5 text-muted" aria-label="Entregado" />;
  if (status === "READ") return <CheckCheck className="size-3.5 text-info" aria-label="Leído" />;
  if (status === "FAILED") return <AlertCircle className="size-3.5 text-danger" aria-label="Falló" />;
  return null;
}

const ETIQUETA_DE_ARCHIVO: Partial<Record<Message["type"], string>> = { IMAGE: "📷 Imagen", AUDIO: "🎤 Audio", VIDEO: "🎬 Video", DOCUMENT: "📄 Documento" };

/** La imagen a pantalla completa; se cierra con un toque, con la X o con Escape. Va al <body> porque la burbuja anima con transform. */
export function ImagenAPantallaCompleta({ src, alt, alCerrar }: { src: string; alt: string; alCerrar: () => void }) {
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [alCerrar]);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Imagen ampliada" onClick={alCerrar} className="fixed inset-0 z-[100] flex animate-fade-in items-center justify-center bg-black/85 p-4">
      <button type="button" aria-label="Cerrar la imagen" onClick={alCerrar} className="absolute top-3 right-3 inline-flex size-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25">
        <X className="size-6" />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="max-h-[90vh] max-w-[95vw] rounded-lg object-contain" />
    </div>,
    document.body,
  );
}

/** Imagen o sticker recibido: se pide al servidor al verse y se muestra; si ya no está en WhatsApp, lo dice. */
function ImagenDelMensaje({ m, esSticker }: { m: Message; esSticker: boolean }) {
  const { data: src, isPending, error } = useImagenDelMensaje(m.conversationId, m.id, true);
  const [grande, setGrande] = useState(false);
  const etiqueta = esSticker ? "Sticker" : "Imagen";
  if (isPending) {
    return <div role="status" aria-label={`Cargando ${etiqueta.toLowerCase()}`} className={cn("animate-pulse rounded-lg bg-foreground/10", esSticker ? "size-32" : "h-44 w-56 max-w-full")} />;
  }
  if (error || !src) {
    return (
      <>
        <p className="text-muted italic">
          {esSticker ? "🖼️ Sticker" : "📷 Imagen"} · {error instanceof Error ? error.message : "no se pudo cargar"}. Se ve en WhatsApp.
        </p>
        {m.body ? <p className="mt-1 whitespace-pre-wrap break-words">{m.body}</p> : null}
      </>
    );
  }
  return (
    <>
      {/* Es una dirección de datos del propio navegador: next/image no aplica. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={m.body ?? etiqueta}
        onClick={esSticker ? undefined : () => setGrande(true)}
        className={cn("rounded-lg", esSticker ? "size-32 object-contain" : "h-auto max-h-72 w-60 max-w-full cursor-zoom-in object-cover")}
      />
      {m.body ? <p className="mt-1 whitespace-pre-wrap break-words">{m.body}</p> : null}
      {grande ? <ImagenAPantallaCompleta src={src} alt={m.body ?? etiqueta} alCerrar={() => setGrande(false)} /> : null}
    </>
  );
}

type EstadoDelReproductor = { fase: "reposo" | "cargando" } | { fase: "listo"; url: string } | { fase: "error"; mensaje: string };

/** Nota de voz grabada en WhatsApp o archivo de audio (mp3…): Meta marca las notas con `voice`; si falta, se deduce del formato. */
function esNotaDeVoz(m: Message): boolean {
  const voz = ((m.payload ?? {}) as Record<string, unknown>).voice;
  if (typeof voz === "boolean") return voz;
  return /ogg|opus|amr/i.test(m.attachment?.mimeType ?? "");
}

/**
 * Audio o video recibido. No se pide nada hasta que alguien toca reproducir (un video puede pesar varios MB y abrir un chat
 * no debe pedirle todos sus archivos a WhatsApp); entonces se descarga con la sesión y suena o se ve ahí mismo.
 */
export function ReproductorDelMensaje({ m }: { m: Message }) {
  const esVideo = m.type === "VIDEO";
  const nota = esNotaDeVoz(m);
  const nombre = esVideo ? "video" : "audio";
  const [estado, setEstado] = useState<EstadoDelReproductor>({ fase: "reposo" });
  const urlActual = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (urlActual.current) URL.revokeObjectURL(urlActual.current);
    },
    [],
  );

  async function cargar() {
    setEstado({ fase: "cargando" });
    try {
      const url = URL.createObjectURL(await inboxService.media(m.conversationId, m.id));
      urlActual.current = url;
      setEstado({ fase: "listo", url });
    } catch (e) {
      setEstado({ fase: "error", mensaje: e instanceof Error ? e.message : "no se pudo cargar" });
    }
  }
  // Algunos navegadores (Safari en iPhone) no reproducen el formato de las notas de voz de WhatsApp.
  const noReproduce = () => setEstado({ fase: "error", mensaje: `este navegador no puede reproducir este ${nombre}` });

  const pie = esVideo && m.body ? <p className="mt-1 whitespace-pre-wrap break-words">{m.body}</p> : null;
  if (estado.fase === "listo") {
    return (
      <>
        {esVideo ? (
          <video src={estado.url} controls autoPlay playsInline onError={noReproduce} className="max-h-80 w-64 max-w-full rounded-lg bg-black" />
        ) : (
          <ReproductorDeAudio url={estado.url} nota={nota} onError={noReproduce} />
        )}
        {pie}
      </>
    );
  }
  if (estado.fase === "error") {
    return (
      <>
        <p className="text-muted italic">
          {esVideo ? "🎬 Video" : "🎤 Audio"} · {estado.mensaje}. Se {esVideo ? "ve" : "escucha"} en WhatsApp.{" "}
          <button type="button" onClick={cargar} className="font-medium text-brand not-italic hover:underline">
            Reintentar
          </button>
        </p>
        {pie}
      </>
    );
  }
  const cargando = estado.fase === "cargando";
  const etiqueta = cargando ? `Cargando ${nombre}` : `Reproducir ${nombre}`;
  if (esVideo) {
    return (
      <>
        <button
          type="button"
          onClick={cargar}
          disabled={cargando}
          aria-label={etiqueta}
          className="relative flex aspect-video w-64 max-w-full items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-neutral-700 to-neutral-900 transition hover:brightness-110 disabled:cursor-wait"
        >
          <span className="flex size-14 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/30">
            {cargando ? <Loader2 className="size-7 animate-spin" /> : <Play className="ml-1 size-7 fill-current" />}
          </span>
          <span className="absolute bottom-1.5 left-2 flex items-center gap-1 text-[12px] font-medium text-white/90">
            <Video className="size-4" /> {cargando ? "Cargando…" : "Video"}
          </span>
        </button>
        {pie}
      </>
    );
  }
  if (!nota) {
    return (
      <button type="button" onClick={cargar} disabled={cargando} aria-label={etiqueta} className="flex h-14 w-64 max-w-full items-center gap-3 text-left disabled:cursor-wait">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-info/15 text-info">
          <Music className="size-5" />
        </span>
        <span className="min-w-0 flex-1 text-[13px] font-medium">{cargando ? "Cargando audio…" : "Archivo de audio"}</span>
        {cargando ? <Loader2 className="size-5 shrink-0 animate-spin text-muted" /> : <Play className="size-6 shrink-0 fill-current text-foreground/70" />}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={cargar}
      disabled={cargando}
      aria-label={etiqueta}
      className="flex h-11 w-64 max-w-full items-center gap-2.5 text-left disabled:cursor-wait"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full text-foreground/70">
        {cargando ? <Loader2 className="size-6 animate-spin" /> : <Play className="size-7 fill-current" />}
      </span>
      <Ondas progreso={0} />
      <Mic className="size-4 shrink-0 text-muted" />
    </button>
  );
}

/** Alturas de las barras de la onda (decorativas: WhatsApp dibuja la forma real del audio, aquí es siempre la misma). */
const ALTURAS_ONDA = [4, 8, 13, 7, 16, 10, 6, 15, 9, 5, 14, 11, 7, 17, 8, 12, 6, 10, 15, 9, 5, 13, 8, 16, 7, 11, 6, 14, 9, 5];

function Ondas({ progreso }: { progreso: number }) {
  const hechas = Math.round(progreso * ALTURAS_ONDA.length);
  return (
    <span className="flex h-6 flex-1 items-center gap-[2px]" aria-hidden>
      {ALTURAS_ONDA.map((h, i) => (
        <span key={i} style={{ height: h }} className={cn("w-[3px] rounded-full", i < hechas ? "bg-info" : "bg-foreground/30")} />
      ))}
    </span>
  );
}

function minutos(s: number) {
  const t = Math.max(0, Math.floor(Number.isFinite(s) ? s : 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

const VELOCIDADES = [1, 1.5, 2];

/**
 * Audio ya descargado. Nota de voz: botón, ondas que avanzan (se toca para saltar) y tiempo, como en WhatsApp. Archivo de
 * audio (mp3…): ícono de música, barra deslizable y tiempo. En los dos: velocidad 1×, 1,5× y 2×.
 */
function ReproductorDeAudio({ url, nota, onError }: { url: string; nota: boolean; onError: () => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [sonando, setSonando] = useState(false);
  const [tiempo, setTiempo] = useState(0);
  const [duracion, setDuracion] = useState(0);
  const [velocidad, setVelocidad] = useState(1);
  const total = Number.isFinite(duracion) && duracion > 0 ? duracion : 0;
  const alternar = () => (audio.current?.paused ? void audio.current.play().catch(() => undefined) : audio.current?.pause());
  const ir = (segundos: number) => {
    if (audio.current) audio.current.currentTime = segundos;
    setTiempo(segundos);
  };
  function saltar(e: React.MouseEvent<HTMLButtonElement>) {
    if (!total) return;
    const caja = e.currentTarget.getBoundingClientRect();
    ir(Math.min(1, Math.max(0, (e.clientX - caja.left) / caja.width)) * total);
  }
  function cambiarVelocidad() {
    const siguiente = VELOCIDADES[(VELOCIDADES.indexOf(velocidad) + 1) % VELOCIDADES.length];
    setVelocidad(siguiente);
    if (audio.current) audio.current.playbackRate = siguiente;
  }
  const botonVelocidad = (
    <button type="button" onClick={cambiarVelocidad} aria-label={`Velocidad ${velocidad}×, cambiar`} className="shrink-0 rounded-full bg-foreground/10 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums hover:bg-foreground/20">
      {velocidad === 1.5 ? "1,5" : velocidad}×
    </button>
  );
  return (
    <div className={cn("flex w-64 max-w-full items-center gap-2.5", nota ? "h-11" : "h-14")}>
      <audio
        ref={audio}
        src={url}
        autoPlay
        preload="metadata"
        onError={onError}
        onLoadedMetadata={(e) => setDuracion(e.currentTarget.duration)}
        onDurationChange={(e) => setDuracion(e.currentTarget.duration)}
        onTimeUpdate={(e) => setTiempo(e.currentTarget.currentTime)}
        onPlay={() => setSonando(true)}
        onPause={() => setSonando(false)}
        onEnded={() => {
          setSonando(false);
          setTiempo(0);
        }}
      />
      {nota ? (
        <button type="button" onClick={alternar} aria-label={sonando ? "Pausar audio" : "Reproducir audio"} className="flex size-9 shrink-0 items-center justify-center rounded-full text-foreground/70 hover:text-foreground">
          {sonando ? <Pause className="size-7 fill-current" /> : <Play className="size-7 fill-current" />}
        </button>
      ) : (
        <button type="button" onClick={alternar} aria-label={sonando ? "Pausar audio" : "Reproducir audio"} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-info/15 text-info hover:bg-info/25">
          {sonando ? <Pause className="size-5 fill-current" /> : <Play className="ml-0.5 size-5 fill-current" />}
        </button>
      )}
      {nota ? (
        <button type="button" onClick={saltar} aria-label="Avanzar o retroceder el audio" className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 text-left">
          <Ondas progreso={total ? tiempo / total : 0} />
          <span className="text-[11px] text-muted tabular-nums">{minutos(sonando || tiempo > 0 ? tiempo : total)}</span>
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
          <input
            type="range"
            min={0}
            max={total || 1}
            step={0.1}
            value={Math.min(tiempo, total || 1)}
            onChange={(e) => ir(Number(e.target.value))}
            aria-label="Avanzar o retroceder el audio"
            className="h-1 w-full accent-[var(--info)]"
          />
          <span className="flex justify-between text-[11px] text-muted tabular-nums">
            <span>{minutos(tiempo)}</span>
            <span>{minutos(total)}</span>
          </span>
        </div>
      )}
      {botonVelocidad}
    </div>
  );
}

/** Descarga el archivo con el nombre que traía; nunca se abre dentro de la página. */
export function DocumentoDelMensaje({ m }: { m: Message }) {
  const [estado, setEstado] = useState<"reposo" | "cargando" | { error: string }>("reposo");
  const nombre = m.attachment?.fileName || "documento";
  async function descargar() {
    setEstado("cargando");
    try {
      const url = URL.createObjectURL(await inboxService.media(m.conversationId, m.id));
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = nombre;
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setEstado("reposo");
    } catch (e) {
      setEstado({ error: e instanceof Error ? e.message : "no se pudo descargar" });
    }
  }
  return (
    <>
      <button
        type="button"
        onClick={descargar}
        disabled={estado === "cargando"}
        aria-label={`Descargar ${nombre}`}
        className="flex w-60 max-w-full items-center gap-2 rounded-lg bg-foreground/10 px-3 py-2 text-left text-[13px] font-medium transition hover:bg-foreground/15 disabled:cursor-wait"
      >
        {estado === "cargando" ? <Loader2 className="size-5 shrink-0 animate-spin" /> : <FileText className="size-5 shrink-0" />}
        <span className="min-w-0 flex-1 truncate">{nombre}</span>
        <Download className="size-4 shrink-0" />
      </button>
      {typeof estado === "object" ? (
        <p className="mt-1 text-muted italic">
          {estado.error}. Se ve en WhatsApp.{" "}
          <button type="button" onClick={descargar} className="font-medium text-brand not-italic hover:underline">
            Reintentar
          </button>
        </p>
      ) : null}
      {m.body ? <p className="mt-1 whitespace-pre-wrap break-words">{m.body}</p> : null}
    </>
  );
}

/**
 * Lo que dice la burbuja según el tipo. Los archivos (imágenes, audio, video, documentos) y los stickers todavía no se
 * muestran aquí: se avisa qué llegó en vez de dejar la burbuja vacía. Stickers y reacciones se ven, no se envían.
 */
function Contenido({ m }: { m: Message }) {
  const datos = (m.payload ?? {}) as Record<string, unknown>;
  // B2 · La persona lo borró desde su teléfono: ya no hay texto ni archivo que mostrar.
  if (datos.revoked === true) {
    return (
      <p className="flex items-center gap-1.5 text-muted italic">
        <Ban className="size-3.5 shrink-0" aria-hidden /> Se eliminó desde el teléfono
      </p>
    );
  }
  if (m.type === "LOCATION" && typeof datos.lat === "number" && typeof datos.lng === "number") {
    return (
      <a href={`https://www.google.com/maps?q=${datos.lat},${datos.lng}`} target="_blank" rel="noopener noreferrer" className="block hover:underline">
        <span className="font-medium">📍 {typeof datos.name === "string" ? datos.name : "Ubicación"}</span>
        {typeof datos.address === "string" ? <span className="block text-[13px] text-muted">{datos.address}</span> : null}
        <span className="block text-[12px] text-info">Abrir en el mapa</span>
      </a>
    );
  }
  // Con el archivo guardado (imagen o sticker recibidos desde que se guarda su id) se muestra de verdad.
  if (m.type === "IMAGE" && m.attachment?.kind === "IMAGE") return <ImagenDelMensaje m={m} esSticker={datos.kind === "sticker"} />;
  if ((m.type === "AUDIO" || m.type === "VIDEO") && m.attachment?.kind === m.type) return <ReproductorDelMensaje m={m} />;
  if (m.type === "DOCUMENT" && m.attachment?.kind === "DOCUMENT") return <DocumentoDelMensaje m={m} />;
  if (m.type === "IMAGE" && datos.kind === "sticker") {
    return <p className="text-muted italic">🖼️ Sticker · todavía no se muestra aquí, se ve en WhatsApp</p>;
  }
  if (m.type === "CALL") return <p className="flex items-center gap-2 font-medium"><Phone className="size-4 shrink-0" aria-hidden />{m.body}</p>;
  const archivo = ETIQUETA_DE_ARCHIVO[m.type];
  if (archivo) {
    return (
      <>
        {m.mediaUrl ? (
          <a href={m.mediaUrl} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">
            {archivo} · abrir
          </a>
        ) : (
          <p className="text-muted italic">{archivo} · todavía no se muestra aquí, se ve en WhatsApp</p>
        )}
        {m.body ? <p className="mt-1 whitespace-pre-wrap break-words">{m.body}</p> : null}
      </>
    );
  }
  // Plantilla con archivo en el encabezado: se muestra como cualquier adjunto, con su texto debajo.
  if (m.type === "TEMPLATE" && m.attachment && !m.optimistic) {
    const comoAdjunto = { ...m, type: m.attachment.kind } as Message;
    if (m.attachment.kind === "IMAGE") return <ImagenDelMensaje m={comoAdjunto} esSticker={false} />;
    if (m.attachment.kind === "VIDEO") return <ReproductorDelMensaje m={comoAdjunto} />;
    if (m.attachment.kind === "DOCUMENT") return <DocumentoDelMensaje m={comoAdjunto} />;
  }
  if (m.type === "INTERACTIVE") return <p className="break-words">Eligió: <span className="font-medium">«{m.body ?? "una opción"}»</span></p>;
  if (m.type === "UNSUPPORTED") return <p className="text-muted italic">WhatsApp no entrega este tipo de mensaje a las aplicaciones conectadas (por ejemplo, los stickers con sonido). Ábrelo en tu celular para verlo.</p>;
  return <p className="whitespace-pre-wrap break-words">{m.body}</p>;
}

/** Reacciones rápidas del equipo (las mismas que ofrece WhatsApp). */
const REACCIONES_RAPIDAS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

/** Qué se puede hacer con un mensaje desde la bandeja: citarlo al responder y reaccionarle. Sin esto no hay menú. */
export interface AccionesDeMensaje {
  /** Citar y reaccionar solo se ofrecen si se puede responder ahora (ventana abierta, hay a quién escribirle). */
  puedeResponder: boolean;
  puedeReaccionar: boolean;
  onCitar: (m: Message) => void;
  onReaccionar: (m: Message, emoji: string | null) => void;
  /** «Reenviar»: entra en el modo de selección con este mensaje marcado. No hace falta poder responder: se escribe a otros chats. */
  onReenviar?: (m: Message) => void;
  /** «Destacar»: lo guarda en la hoja de vida del contacto (o le quita el destacado). */
  onDestacar?: (m: Message) => void;
  /** «Añadir a mis stickers»: solo para mensajes que son un sticker. */
  onGuardarSticker?: (m: Message) => void;
}

/** El nombre de la difusión de la que viene el mensaje (`payload.broadcast.name`); `null` si no viene de una. */
function nombreDeDifusion(m: Message): string | null {
  const nombre = (m.payload as { broadcast?: { name?: unknown } } | null | undefined)?.broadcast?.name;
  return typeof nombre === "string" && nombre.trim() ? nombre.trim() : null;
}

/** ¿El mensaje es un sticker con su archivo ya guardado (se puede guardar en «mis stickers»)? */
export const esStickerGuardable = (m: Message) => m.type === "IMAGE" && (m.payload as { kind?: string } | null | undefined)?.kind === "sticker" && m.attachment?.kind === "IMAGE" && !m.optimistic && m.status !== "FAILED";

/** Debajo de un archivo del cliente, lo que la IA entendió. El audio se ve abierto; lo demás se despliega al tocar. */
function LeidoPorLaIa({ m }: { m: Message }) {
  const { readText, readError } = m.attachment ?? {};
  if (m.direction !== "INBOUND" || (!readText && !readError)) return null;
  if (!readText) return <p className="mt-1 text-[12px] text-muted">La IA no lo pudo leer: {readError}</p>;
  return (
    <details data-testid="leido-por-la-ia" open={m.attachment?.kind === "AUDIO"} className="mt-1 max-w-xs text-[12px] text-muted">
      <summary className="flex min-h-11 cursor-pointer items-center">Lo que entendió la IA</summary>
      <p className="whitespace-pre-wrap">{readText}</p>
    </details>
  );
}

/** Los botones con los que le llegó la plantilla al cliente. Aquí solo se leen: quien los pulsa es él. */
function BotonesDePlantilla({ payload }: { payload: Message["payload"] }) {
  const botones = (payload as { buttons?: unknown } | null | undefined)?.buttons;
  if (!Array.isArray(botones) || !botones.length) return null;
  return (
    <ul aria-label="Botones de la plantilla" className="mt-1.5 space-y-1 border-t border-foreground/10 pt-1.5">
      {botones.map((b, i) => (
        <li key={i} className="rounded-lg bg-surface/70 px-2 py-1 text-center text-[13px] font-medium break-all text-foreground">
          {String(b)}
        </li>
      ))}
    </ul>
  );
}

/** El mensaje al que responde esta burbuja (si cita uno). */
function Cita({ payload }: { payload: Message["payload"] }) {
  const cita = (payload as { replyTo?: { preview?: string; fromContact?: boolean } } | null | undefined)?.replyTo;
  if (!cita) return null;
  return (
    <div className="mb-1 rounded-md border-l-4 border-brand/60 bg-foreground/5 px-2 py-1 text-[12.5px]" aria-label="Mensaje citado">
      <p className="text-[11px] font-semibold text-brand">{cita.fromContact ? "Cliente" : "Equipo"}</p>
      <p className="line-clamp-2 break-words text-muted">{cita.preview}</p>
    </div>
  );
}

/**
 * Atajos al pasar el mouse, como en WhatsApp: junto a la burbuja salen una carita (reaccionar) y una flecha (reenviar). Se suman al menú de la
 * esquina, que sigue igual. En pantallas táctiles no hay "pasar el mouse": ahí se usa el menú.
 */
function AtajosAlLado({ m, acciones, inbound }: { m: Message; acciones: AccionesDeMensaje; inbound: boolean }) {
  const [eligiendo, setEligiendo] = useState(false);
  const mia = m.reactions?.find((r) => r.actor === "USER")?.emoji;
  const puedeReaccionar = acciones.puedeResponder && acciones.puedeReaccionar && !m.optimistic && m.status !== "FAILED" && m.status !== "PENDING";
  const puedeReenviar = Boolean(acciones.onReenviar) && esReenviable(m);
  const puedeDestacar = Boolean(acciones.onDestacar) && m.type !== "NOTE" && !m.optimistic;
  if (!puedeReaccionar && !puedeReenviar && !puedeDestacar) return null;
  const boton = "inline-flex size-8 items-center justify-center rounded-full bg-surface text-muted shadow-card transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
  return (
    // El relleno (no un margen) une el grupo con la burbuja: al mover el mouse hacia los botones no se pierde el "encima".
    <div
      className={cn(
        "absolute top-1/2 hidden -translate-y-1/2 items-center gap-1 opacity-0 transition-opacity group-hover/burbuja:opacity-100 focus-within:opacity-100 [@media(hover:hover)]:flex",
        inbound ? "left-full pl-2" : "right-full pr-2",
        eligiendo && "opacity-100",
      )}
    >
      {puedeReaccionar ? (
        <Popover open={eligiendo} onOpenChange={setEligiendo} align={inbound ? "start" : "end"} side="top" className="w-auto p-1.5" trigger={
          <button type="button" aria-label="Reaccionar a este mensaje" title="Reaccionar" className={boton}>
            <Smile className="size-[18px]" />
          </button>
        }>
          <div className="flex items-center gap-0.5">
            {REACCIONES_RAPIDAS.map((e) => (
              <button
                key={e}
                type="button"
                aria-label={mia === e ? `Quitar mi reacción ${e}` : `Reaccionar con ${e}`}
                onClick={() => {
                  acciones.onReaccionar(m, mia === e ? null : e);
                  setEligiendo(false);
                }}
                className={cn("inline-flex size-9 items-center justify-center rounded-lg text-xl transition hover:bg-surface-2", mia === e && "bg-brand-soft")}
              >
                {e}
              </button>
            ))}
          </div>
        </Popover>
      ) : null}
      {puedeDestacar ? (
        <button type="button" aria-label={m.starredAt ? "Quitar destacado" : "Destacar este mensaje"} title={m.starredAt ? "Quitar destacado" : "Destacar"} onClick={() => acciones.onDestacar?.(m)} className={boton}>
          <Star className={cn("size-[18px]", m.starredAt && "fill-amber-400 text-amber-500")} />
        </button>
      ) : null}
      {puedeReenviar ? (
        <button type="button" aria-label="Reenviar este mensaje" title="Reenviar" onClick={() => acciones.onReenviar?.(m)} className={boton}>
          <Forward className="size-[18px]" />
        </button>
      ) : null}
    </div>
  );
}

function MenuDeMensaje({ m, acciones }: { m: Message; acciones: AccionesDeMensaje }) {
  const [abierto, setAbierto] = useState(false);
  const mia = m.reactions?.find((r) => r.actor === "USER")?.emoji;
  const puedeReaccionar = acciones.puedeResponder && acciones.puedeReaccionar && !m.optimistic && m.status !== "FAILED" && m.status !== "PENDING";
  return (
    <Popover
      open={abierto}
      onOpenChange={setAbierto}
      align="end"
      side="bottom"
      className="w-auto p-1.5"
      trigger={
        <button
          type="button"
          aria-label="Acciones del mensaje"
          className="absolute top-1 right-1 inline-flex size-6 items-center justify-center rounded-full bg-surface/80 before:absolute before:-inset-2 before:content-[''] max-sm:before:-inset-2.5 text-muted opacity-0 shadow-card transition group-hover/burbuja:opacity-100 hover:text-foreground focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-70"
        >
          <ChevronDown className="size-4" />
        </button>
      }
    >
      {puedeReaccionar ? (
        <div className="flex items-center gap-0.5">
          {REACCIONES_RAPIDAS.map((e) => (
            <button
              key={e}
              type="button"
              aria-label={mia === e ? `Quitar mi reacción ${e}` : `Reaccionar con ${e}`}
              onClick={() => {
                acciones.onReaccionar(m, mia === e ? null : e);
                setAbierto(false);
              }}
              className={cn("inline-flex size-9 items-center justify-center rounded-lg text-xl transition hover:bg-surface-2", mia === e && "bg-brand-soft")}
            >
              {e}
            </button>
          ))}
        </div>
      ) : null}
      {acciones.puedeResponder ? (
        <button
          type="button"
          onClick={() => {
            acciones.onCitar(m);
            setAbierto(false);
          }}
          className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium hover:bg-surface-2"
        >
          <Reply className="size-4" /> Citar y responder
        </button>
      ) : null}
      {acciones.onReenviar && esReenviable(m) ? (
        <button
          type="button"
          onClick={() => {
            acciones.onReenviar?.(m);
            setAbierto(false);
          }}
          className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium hover:bg-surface-2"
        >
          <Forward className="size-4" /> Reenviar
        </button>
      ) : null}
      {acciones.onDestacar && m.type !== "NOTE" && !m.optimistic ? (
        <button
          type="button"
          onClick={() => {
            acciones.onDestacar?.(m);
            setAbierto(false);
          }}
          className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium hover:bg-surface-2"
        >
          <Star className={cn("size-4 text-amber-500", m.starredAt && "fill-amber-400")} /> {m.starredAt ? "Quitar destacado" : "Destacar mensaje"}
        </button>
      ) : null}
      {acciones.onGuardarSticker && esStickerGuardable(m) ? (
        <button
          type="button"
          onClick={() => {
            acciones.onGuardarSticker?.(m);
            setAbierto(false);
          }}
          className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium hover:bg-surface-2"
        >
          <Star className="size-4 text-amber-500" /> Añadir a mis stickers
        </button>
      ) : null}
    </Popover>
  );
}

/** El modo de selección para reenviar: cada mensaje que se puede reenviar muestra una casilla y se marca al tocarlo. */
export interface SeleccionDeMensaje {
  marcado: boolean;
  onAlternar: () => void;
}

/** Una nota interna del equipo en el chat: se puede editar en su sitio o quitar (con un desvanecido) si la persona tiene permiso. */
function NotaInterna({ m, authorName, time, editable }: { m: Message; authorName?: string; time: string; editable: boolean }) {
  const qc = useQueryClient();
  const acc = useSession((s) => s.activeAccountId);
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState("");
  const [saliendo, setSaliendo] = useState(false);
  const refrescar = () => qc.invalidateQueries({ queryKey: inboxKeys.messages(acc, m.conversationId) });
  const editar = useMutation({
    mutationFn: (body: string) => inboxService.editNote(m.conversationId, m.id, body),
    onSuccess: () => {
      refrescar();
      setEditando(false);
      toast.success("Nota guardada");
    },
    onError: (e) => toast.error(e.message),
  });
  const quitar = useMutation({
    mutationFn: () => inboxService.deleteNote(m.conversationId, m.id),
    onSuccess: () => {
      refrescar();
      toast.success("Nota quitada");
    },
    onError: (e) => {
      setSaliendo(false);
      toast.error(e.message);
    },
  });
  return (
    <div
      data-mensaje-id={m.id}
      className={cn("group/nota mx-auto my-2 w-full max-w-[560px] rounded-xl border border-note-border/70 bg-note px-3.5 py-2.5 text-[13px] shadow-card", saliendo ? "redzy-nota-sale" : "animate-fade-in")}
    >
      <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-warning">
        <StickyNote className="size-3.5" />
        {`Nota interna · ${authorName ?? "Equipo"}`}
        <span className="ml-auto font-normal text-muted">{time}</span>
        {editable && !editando ? (
          <span className="-my-1 flex shrink-0 gap-0.5 opacity-0 transition group-hover/nota:opacity-100 group-focus-within/nota:opacity-100 [@media(hover:none)]:opacity-100">
            <button
              type="button"
              aria-label="Editar la nota"
              title="Editar nota"
              onClick={() => {
                setTexto(m.body ?? "");
                setEditando(true);
              }}
              className="grid size-6 cursor-pointer place-items-center rounded-md text-muted transition hover:bg-black/5 hover:text-brand focus-visible:outline-2"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label="Quitar la nota"
              title="Quitar nota"
              disabled={quitar.isPending || saliendo}
              onClick={() => {
                setSaliendo(true);
                window.setTimeout(() => quitar.mutate(), 220);
              }}
              className="grid size-6 cursor-pointer place-items-center rounded-md text-muted transition hover:bg-black/5 hover:text-danger focus-visible:outline-2 disabled:opacity-50"
            >
              <Trash2 className="size-3.5" />
            </button>
          </span>
        ) : null}
      </div>
      {editando ? (
        <div className="space-y-1.5">
          <Textarea
            autoFocus
            onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setEditando(false)}
            aria-label="Editar la nota"
            className="min-h-16 bg-surface text-[13px]"
            rows={3}
            maxLength={4000}
          />
          <div className="flex justify-end gap-1.5">
            <Button size="sm" variant="ghost" onClick={() => setEditando(false)}>
              Cancelar
            </Button>
            <Button size="sm" disabled={!texto.trim() || texto.trim() === (m.body ?? "").trim() || editar.isPending} onClick={() => editar.mutate(texto.trim())}>
              Guardar
            </Button>
          </div>
        </div>
      ) : (
        <p className="whitespace-pre-wrap text-foreground/90">{m.body}</p>
      )}
    </div>
  );
}

export function MessageBubble({ m, authorName, acciones, seleccion, notaEditable = false, lugar = { primero: true, conHora: true } }: { m: Message; /** Su lugar en la tanda de mensajes seguidos de la misma persona. */ lugar?: LugarEnCascada; /** Se puede editar o quitar (nota interna propia, o cualquiera si se administra el equipo). */ notaEditable?: boolean; authorName?: string; acciones?: AccionesDeMensaje; /** Presente solo mientras se eligen mensajes para reenviar. */ seleccion?: SeleccionDeMensaje }) {
  const time = format(new Date(m.createdAt), "HH:mm");

  // Cambio de asesor: una tarjeta con color propio, más a la vista que una nota normal, para que nadie lo pase por alto.
  if (m.type === "NOTE" && m.payload?.kind === "assignment") {
    // El texto empieza por un emoji; aquí lo reemplaza el icono.
    const texto = (m.body ?? "").replace(/^\p{Extended_Pictographic}️?\s*/u, "");
    return (
      <div role="note" aria-label="Cambio de asesor" className="mx-auto my-3 flex w-full max-w-[560px] animate-fade-in items-center gap-3 rounded-2xl border-2 border-info/50 bg-surface px-4 py-3 shadow-card">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-info text-white">
          <ArrowRightLeft className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold tracking-wide text-info uppercase">Cambio de asesor</p>
          <p className="text-[14px] font-semibold text-foreground">{texto}</p>
        </div>
        <span className="shrink-0 self-start text-[11px] text-muted">{time}</span>
      </div>
    );
  }

  if (m.type === "NOTE" && m.senderType === "USER") return <NotaInterna m={m} authorName={authorName} time={time} editable={notaEditable} />;

  if (m.type === "NOTE") {
    const delSistema = m.senderType === "SYSTEM";
    return (
      <div
        data-mensaje-id={m.id}
        className={cn(
          "mx-auto my-2 w-full max-w-[560px] animate-fade-in rounded-xl border px-3.5 py-2.5 text-[13px] shadow-card",
          delSistema ? "border-note-system-border/70 bg-note-system" : "border-note-border/70 bg-note",
        )}
      >
        <div className={cn("mb-1 flex items-center gap-1.5 text-[11px] font-semibold", delSistema ? "text-note-system-text" : "text-warning")}>
          {m.senderType === "AI" ? <Bot className="size-3.5" /> : <StickyNote className="size-3.5" />}
          {m.senderType === "AI" ? "Nota de Redzy" : m.senderType === "SYSTEM" ? "Nota del sistema" : `Nota interna · ${authorName ?? "Equipo"}`}
          <span className="ml-auto font-normal text-muted">{time}</span>
        </div>
        <p className="whitespace-pre-wrap text-foreground/90">{m.body}</p>
        {m.payload?.kind === "ai-action" ? <DeshacerAccion m={m} /> : null}
      </div>
    );
  }

  const inbound = m.direction === "INBOUND";
  const reacciones = m.reactions ?? [];
  const seleccionable = Boolean(seleccion) && esReenviable(m);
  // Quién respondió: el asesor que lo escribió, Redzy o la automatización (lo del cliente no lleva nombre).
  const quien = inbound ? null : m.senderType === "USER" ? (authorName ?? null) : m.senderType === "AI" ? "Redzy" : "Automatización";
  return (
    <div
      className={cn("relative flex animate-slide-up", inbound ? "justify-start" : "justify-end", lugar.primero && "mt-2", reacciones.length > 0 && "mb-3", seleccion && "pl-9", seleccion && !seleccionable && "opacity-50", seleccionable && "cursor-pointer")}
      onClick={
        seleccionable
          ? (e) => {
              // Tocar el reproductor, un enlace o la imagen no marca el mensaje: eso es otra acción.
              if (!(e.target as HTMLElement).closest("button, a, audio, video")) seleccion?.onAlternar();
            }
          : undefined
      }
    >
      {seleccionable ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={seleccion?.marcado}
          aria-label="Seleccionar mensaje"
          onClick={(e) => {
            e.stopPropagation();
            seleccion?.onAlternar();
          }}
          className={cn("absolute top-1/2 left-1 grid size-6 -translate-y-1/2 place-items-center rounded-full border-2 transition", seleccion?.marcado ? "border-brand bg-brand text-white" : "border-foreground/50 bg-surface")}
        >
          {seleccion?.marcado ? <Check className="size-4" strokeWidth={3} /> : null}
        </button>
      ) : null}
      <div className={cn("flex max-w-[78%] min-w-0 flex-col", inbound ? "items-start" : "items-end")}>
      <div
        data-lado={inbound ? "cliente" : "equipo"}
        className={cn(
          // Como en WhatsApp: el color dice quién habla y la primera burbuja de cada tanda lleva punta hacia su lado.
          "group/burbuja relative max-w-full rounded-lg px-3.5 py-2 text-[14px] leading-relaxed shadow-card",
          // Lo que envía el equipo (o Redzy) va en verde suave o en el color de la marca, según eligió la persona; lo del cliente, en blanco.
          inbound ? "bg-bubble-in" : "burbuja-enviada",
          lugar.primero && cn("burbuja-punta", inbound ? "rounded-tl-none" : "rounded-tr-none"),
          m.status === "FAILED" && "ring-1 ring-danger/40",
          m.optimistic && "opacity-80",
        )}
      >
        <div className="burbuja-contenido">
        {/* B2 · Lo escribió la persona desde la app de su teléfono, no desde Redzy: se marca con icono y texto (no solo color). */}
        {!inbound && m.fromPhone ? (
          <p className="mb-1 flex">
            <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-current/50 bg-foreground/5 px-2 py-0.5 text-[11px] leading-4 font-semibold">
              <Smartphone className="size-3.5 shrink-0" aria-hidden /> Desde el teléfono
            </span>
          </p>
        ) : null}
        {m.type === "TEMPLATE" ? <p className="mb-0.5 text-[11px] font-semibold text-muted">Plantilla · {nombreLegible(m.templateName ?? "")}</p> : null}
        {/* Solo se ve dentro del CRM: el mensaje salió de una difusión. */}
        {nombreDeDifusion(m) ? <p className="mb-0.5 text-[11px] font-semibold break-words text-muted">Difusión: {nombreDeDifusion(m)}</p> : null}
        {/* Solo se ve dentro del CRM: al cliente le llega como un mensaje normal. */}
        {esReenviado(m) ? (
          <p className="mb-0.5 flex items-center gap-1 text-[11px] font-medium text-muted italic">
            <Forward className="size-3" /> Reenviado
          </p>
        ) : null}
        <Cita payload={m.payload} />
        <Contenido m={m} />
        <LeidoPorLaIa m={m} />
        {m.type === "TEMPLATE" ? <BotonesDePlantilla payload={m.payload} /> : null}
        {m.status === "FAILED" && m.error ? <p className="mt-1 text-[11px] text-danger">{m.error}</p> : null}
        </div>
        {acciones && !seleccion && m.type !== "TEMPLATE" ? <AtajosAlLado m={m} acciones={acciones} inbound={inbound} /> : null}
        {acciones && !seleccion && m.type !== "TEMPLATE" && (acciones.puedeResponder || esStickerGuardable(m) || (acciones.onReenviar && esReenviable(m)) || acciones.onDestacar) ? <MenuDeMensaje m={m} acciones={acciones} /> : null}
        {reacciones.length > 0 ? (
          <span className={cn("absolute -bottom-3.5 flex gap-1", inbound ? "left-2" : "right-2")}>
            {reacciones.map((r) => (
              <span
                key={r.actor}
                role="img"
                aria-label={`${r.actor === "USER" ? "Tu equipo reaccionó con" : "Reaccionó con"} ${r.emoji}`}
                className={cn("rounded-full border bg-surface px-1.5 py-px text-[14px] leading-5 shadow-card", r.actor === "USER" ? "border-brand/40" : "border-border")}
              >
                {r.emoji}
              </span>
            ))}
          </span>
        ) : null}
      </div>
      {/* Debajo del globo: la hora y, en lo que envía el equipo, quién lo envió (un asesor, Redzy o una automatización). Solo se ve dentro del CRM. */}
      {lugar.conHora || reacciones.length > 0 ? (
      <div data-testid="hora-del-mensaje" className={cn("mt-1 flex items-center gap-1 px-1 text-[11px] text-muted", reacciones.length > 0 && "mt-4")}>
        {m.starredAt ? <Star className="size-3 fill-amber-400 text-amber-500" aria-label="Mensaje destacado" /> : null}
        <span>{time}</span>
        {quien ? (
          <>
            <span aria-hidden>·</span>
            <span className="min-w-0 truncate font-medium">{quien}</span>
          </>
        ) : null}
        {!inbound ? <StatusIcon status={m.status} /> : null}
      </div>
      ) : null}
      </div>
    </div>
  );
}
