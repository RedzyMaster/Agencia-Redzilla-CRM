"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, Check, ChevronRight, ImagePlus, MessageCircle, Palette, Pipette, Settings, Timer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { HojaInferior } from "@/components/ui/hoja-inferior";
import { Popover } from "@/components/ui/overlays";
import { Input } from "@/components/ui/primitives";
import { COLOR_DE_FONDO_VALIDO, FONDOS, useVista, type FondoChat } from "@/features/shell/store/vista.store";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { useAccountSettings } from "@/features/settings/hooks/use-settings";
import { ColorDeLosMensajes, NOMBRE_DEL_COLOR } from "./color-de-los-mensajes";
import { resumenDeTiempos, TiemposDeRespuesta } from "./tiempos-de-respuesta";
import { reducirImagen } from "@/lib/reducir-imagen";
import { hexAHsl, hslAHex } from "../lib/color-hsl";
import { useMediaQuery } from "@/lib/use-media";
import { cn } from "@/lib/utils";

/** Cómo se ve en miniatura cada fondo (una aproximación del que se pinta detrás de los mensajes). */
const MINIATURAS: Record<(typeof FONDOS)[number]["id"], CSSProperties> = {
  defecto: { backgroundColor: "var(--chat-bg)", backgroundImage: "var(--patron-url)", backgroundSize: "64px 64px" },
  puntos: { backgroundColor: "var(--chat-bg)", backgroundImage: "radial-gradient(rgba(113,113,122,.45) 1px, transparent 1px)", backgroundSize: "7px 7px" },
  liso: { backgroundColor: "var(--chat-bg)" },
  beige: { backgroundColor: "#e9dec7", backgroundImage: "radial-gradient(rgba(138,115,80,.35) 1px, transparent 1px)", backgroundSize: "7px 7px" },
  marca: { backgroundColor: "color-mix(in oklab, var(--brand) 14%, var(--chat-bg))" },
  ondas: { backgroundColor: "var(--chat-bg)", backgroundImage: "repeating-radial-gradient(circle at 0 100%, transparent 0 6px, color-mix(in oklab, var(--brand) 30%, transparent) 6px 7px)" },
};

/** Colores suaves para el fondo del chat; cualquier otro se elige con el selector. */
const COLORES_SUAVES = ["#fef3c7", "#dcfce7", "#dbeafe", "#fce7f3", "#ede9fe", "#ffedd5", "#475569", "#1f2937"];

/** El botón deslizante de los controles de color: una bolita blanca con sombra sobre la franja de colores. */
const DESLIZADOR = "h-3.5 w-full cursor-pointer appearance-none rounded-full shadow-inner ring-1 ring-black/10 outline-none focus-visible:ring-2 focus-visible:ring-brand [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-transparent [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_rgba(0,0,0,.25),0_2px_6px_rgba(0,0,0,.35)] [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-transparent";

/** Una muestra del fondo: cuadrito con su nombre; la elegida lleva borde de la marca y una palomita. */
function Muestra({ nombre, elegida, onClick, estilo, children }: { nombre: string; elegida: boolean; onClick: () => void; estilo?: CSSProperties; children?: ReactNode }) {
  return (
    <button type="button" aria-label={nombre} aria-pressed={elegida} onClick={onClick} className="group flex min-w-0 cursor-pointer flex-col items-center gap-1 rounded-lg p-0.5 text-center">
      <span
        style={estilo}
        className={cn("relative grid h-11 w-full place-items-center overflow-hidden rounded-lg border-2 bg-cover bg-center transition group-hover:border-foreground/50", elegida ? "border-brand ring-2 ring-brand/30" : "border-border-input")}
      >
        {children}
        {elegida ? (
          <span aria-hidden className="absolute top-0.5 right-0.5 grid size-4 place-items-center rounded-full bg-brand text-brand-foreground">
            <Check className="size-3" strokeWidth={4} />
          </span>
        ) : null}
      </span>
      <span className={cn("-mx-1 w-[calc(100%+0.5rem)] truncate text-[10.5px] leading-tight tracking-tight", elegida ? "font-semibold text-foreground" : "text-muted")}>{nombre}</span>
    </button>
  );
}

type Vista = "inicio" | "fondo" | "mensajes" | "tiempos";

/** Una fila del menú de la tuerca, como en WhatsApp: ícono, nombre, cómo está ahora y una flecha; al tocarla se abren sus opciones. */
function Opcion({ icono, titulo, detalle, onClick }: { icono: ReactNode; titulo: string; detalle: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2.5 text-left transition hover:bg-surface-2">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand [&_svg]:size-[18px]">
        {icono}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold">{titulo}</span>
        <span className="block truncate text-[12px] text-muted">{detalle}</span>
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
    </button>
  );
}

/**
 * La tuerca de la Bandeja: una lista corta que dice cómo está cada cosa. «Fondo del chat» (miniaturas, un color o una imagen propia),
 * «Color de los mensajes» (verde suave o el de la marca) y, para quien administra, «Tiempos de respuesta». El sonido y los avisos se encienden
 * y apagan con «Notificaciones» en la barra de arriba. Lo visual se guarda en este navegador.
 */
export function MenuConfiguracion() {
  const fondo = useVista((s) => s.fondo);
  const setFondo = useVista((s) => s.setFondo);
  const fondoPropio = useVista((s) => s.fondoPropio);
  const setFondoPropio = useVista((s) => s.setFondoPropio);
  const fondoBrillo = useVista((s) => s.fondoBrillo);
  const setFondoBrillo = useVista((s) => s.setFondoBrillo);
  const fondoColor = useVista((s) => s.fondoColor);
  const setFondoColor = useVista((s) => s.setFondoColor);
  // Los tiempos de «Vencidas» son de la cuenta: solo los puede cambiar quien administra (el servidor lo exige también).
  const rol = useActiveAccount()?.role;
  const puedeCambiarTiempos = rol === "OWNER" || rol === "ADMIN";
  const { data: cuenta } = useAccountSettings();
  const selectorDeFondo = useRef<HTMLInputElement>(null);
  const [vista, setVista] = useState<Vista>("inicio");
  const [abierto, setAbierto] = useState(false);
  // Los controles para afinar el color (Tono y Claridad) se abren con el cuentagotas.
  const [afinando, setAfinando] = useState(false);
  const esCelular = useMediaQuery("(max-width: 767px)");
  const [codigo, setCodigo] = useState(fondoColor);
  const elegirColor = (hex: string) => {
    setCodigo(hex);
    if (COLOR_DE_FONDO_VALIDO.test(hex)) setFondoColor(hex);
  };
  const escribirCodigo = (texto: string) => {
    const con = texto.trim().startsWith("#") ? texto.trim() : "#" + texto.trim();
    setCodigo(texto);
    if (COLOR_DE_FONDO_VALIDO.test(con)) setFondoColor(con);
  };
  const subirFondo = async (archivo?: File) => {
    if (!archivo) return;
    try {
      setFondoPropio(await reducirImagen(archivo));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo usar esa imagen");
    }
  };
  const elegir = (id: FondoChat) => setFondo(id);
  const colorDeMensajes = useVista((s) => s.colorDeMensajes);
  const titulos: Record<Exclude<Vista, "inicio">, string> = { fondo: "Fondo del Chat", mensajes: "Color de los mensajes", tiempos: "Tiempos de respuesta" };
  const nombreDelFondo = fondo === "propio" ? "Mi Imagen" : fondo === "color" ? "Personalización" : (FONDOS.find((f) => f.id === fondo)?.nombre ?? "Por Defecto");

  const cambiarApertura = (v: boolean) => {
    setAbierto(v);
    // Cada vez que se abre arranca en la lista de botones, no en la última pantalla que se vio.
    if (!v) setVista("inicio");
  };
  const tuerca = (
    <Button variant="secondary" size="sm" aria-label="Configuración de la bandeja" title="Configuración de la bandeja" onClick={esCelular ? () => cambiarApertura(true) : undefined} className={cn("relative size-10 rounded-full border-transparent bg-foreground/[0.045] p-0 text-muted hover:bg-foreground/[0.08] hover:text-foreground max-md:size-11")}>
      <Settings />
    </Button>
  );
  const fondoDelChat = (
        <div className="space-y-3">
          <div className="grid grid-cols-4 gap-1.5">
            {FONDOS.map((f) => (
              <Muestra key={f.id} nombre={f.nombre} elegida={fondo === f.id} onClick={() => elegir(f.id)} estilo={MINIATURAS[f.id]} />
            ))}
            <Muestra nombre="Personalización" elegida={fondo === "color"} onClick={() => setFondoColor(fondoColor)} estilo={{ backgroundColor: fondoColor }}>
              <Pipette className="size-4 text-foreground/60 mix-blend-difference" />
            </Muestra>
            <Muestra
              nombre="Mi Imagen"
              elegida={fondo === "propio"}
              onClick={() => (fondoPropio ? setFondo("propio") : selectorDeFondo.current?.click())}
              estilo={fondoPropio ? { backgroundImage: `url("${fondoPropio}")` } : undefined}
            >
              {fondoPropio ? null : <ImagePlus className="size-4 text-muted" />}
            </Muestra>
          </div>

          <div className="space-y-3 px-0.5">
            <p className="text-[13px] font-bold">Color Personalizado</p>
            <div className="flex items-center gap-2.5">
              {/* El cuentagotas muestra el color de ahora; al tocarlo se abren u ocultan los controles para afinarlo. */}
              <button
                type="button"
                aria-label="Ajustar el color"
                aria-expanded={afinando}
                onClick={() => setAfinando((v) => !v)}
                className={cn("grid size-11 shrink-0 cursor-pointer place-items-center rounded-full shadow-sm ring-1 ring-black/15 transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand", afinando && "ring-2 ring-brand ring-offset-2 ring-offset-surface")}
                style={{ background: fondoColor }}
              >
                <Pipette aria-hidden className="size-[18px] text-white mix-blend-difference" />
              </button>
              <Input aria-label="Código del color de fondo" value={codigo} onChange={(e) => escribirCodigo(e.target.value)} placeholder="#fef3c7" maxLength={7} spellCheck={false} className="h-11 min-w-0 flex-1 rounded-full bg-surface px-4 text-center font-mono text-[15px] tracking-wider uppercase" />
            </div>
            <div className="redzy-plegable" data-abierta={afinando}>
              <div>
                <div className={cn("space-y-3 rounded-xl bg-surface-2/60 p-3", !afinando && "invisible")}>
                  <div>
                    <div className="mb-1.5 flex justify-between text-[11.5px] font-medium text-muted">
                      <span>Tono</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={1}
                      aria-label="Tono del color"
                      tabIndex={afinando ? 0 : -1}
                      value={Math.round(hexAHsl(fondoColor).h)}
                      onChange={(e) => {
                        const { s, l } = hexAHsl(fondoColor);
                        elegirColor(hslAHex({ h: Number(e.target.value), s: Math.max(s, 55), l }));
                      }}
                      className={DESLIZADOR}
                      style={{ background: "linear-gradient(90deg,#f87171,#fbbf24,#a3e635,#34d399,#22d3ee,#60a5fa,#a78bfa,#f472b6,#f87171)" }}
                    />
                  </div>
                  <div>
                    <div className="mb-1.5 flex justify-between text-[11.5px] font-medium text-muted">
                      <span>Oscuro</span>
                      <span>Claro</span>
                    </div>
                    <input
                      type="range"
                      min={12}
                      max={96}
                      step={1}
                      aria-label="Claridad del color"
                      tabIndex={afinando ? 0 : -1}
                      value={Math.round(hexAHsl(fondoColor).l)}
                      onChange={(e) => {
                        const { h, s } = hexAHsl(fondoColor);
                        elegirColor(hslAHex({ h, s: Math.max(s, 25), l: Number(e.target.value) }));
                      }}
                      className={DESLIZADOR}
                      style={{ background: `linear-gradient(90deg, #111827, ${hslAHex({ ...hexAHsl(fondoColor), s: Math.max(hexAHsl(fondoColor).s, 55), l: 50 })}, #ffffff)` }}
                    />
                  </div>
                </div>
              </div>
            </div>
            {/* Una línea de lado a lado separa el código de los colores. */}
            <div aria-hidden className="-mx-3 border-t border-border/90" />
            <div className="grid grid-cols-8 gap-1.5" role="group" aria-label="Colores suaves">
              {COLORES_SUAVES.map((c) => {
                const elegido = fondo === "color" && fondoColor === c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Fondo de color ${c}`}
                    aria-pressed={elegido}
                    onClick={() => elegirColor(c)}
                    className={cn("relative mx-auto grid size-7 cursor-pointer place-items-center rounded-full border border-black/10 shadow-sm transition hover:scale-110", elegido && "ring-2 ring-brand ring-offset-2 ring-offset-surface")}
                    style={{ background: c }}
                  >
                    {elegido ? <Check aria-hidden className="size-3.5 text-brand-foreground mix-blend-difference" strokeWidth={3} /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => selectorDeFondo.current?.click()}
              className="group flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-surface-2 text-[13.5px] font-semibold text-foreground transition hover:bg-brand hover:text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <ImagePlus aria-hidden className="size-[18px] text-brand transition group-hover:text-brand-foreground" strokeWidth={2} />
              {fondoPropio ? "Cambiar mi imagen…" : "Subir mi imagen…"}
            </button>
            {fondoPropio ? (
              <div className="space-y-3 rounded-2xl border border-border bg-surface-2/50 p-2.5">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden className="size-10 shrink-0 rounded-lg border border-border-input bg-cover bg-center" style={{ backgroundImage: `url("${fondoPropio}")` }} />
                  <span className="min-w-0 flex-1 text-[12.5px] leading-tight text-muted">Tu imagen está puesta como fondo</span>
                  <Button variant="ghost" size="sm" aria-label="Quitar mi imagen" title="Quitar mi imagen del fondo" onClick={() => setFondoPropio(null)} className="shrink-0 text-danger hover:text-danger">
                    <Trash2 /> Quitar
                  </Button>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs text-muted">
                    <span>Aclarar</span>
                    <span>Oscurecer</span>
                  </div>
                  <input type="range" min={-70} max={70} step={5} value={fondoBrillo} onChange={(e) => setFondoBrillo(Number(e.target.value))} aria-label="Aclarar u oscurecer mi imagen" className="mt-1 w-full cursor-pointer accent-brand" />
                </div>
              </div>
            ) : null}
          </div>
        </div>
  );
  const contenido = (
    <>
      {vista === "inicio" ? (
        <div className="divide-y divide-border">
          <Opcion icono={<Palette />} titulo="Fondo del chat" detalle={nombreDelFondo} onClick={() => setVista("fondo")} />
          <Opcion icono={<MessageCircle />} titulo="Color de los mensajes" detalle={NOMBRE_DEL_COLOR[colorDeMensajes]} onClick={() => setVista("mensajes")} />
          {puedeCambiarTiempos ? <Opcion icono={<Timer />} titulo="Tiempos de respuesta" detalle={resumenDeTiempos(cuenta)} onClick={() => setVista("tiempos")} /> : null}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon-sm" aria-label="Volver" onClick={() => setVista("inicio")}>
              <ArrowLeft />
            </Button>
            <h3 className="text-[15px] font-bold">{titulos[vista]}</h3>
          </div>

          {vista === "fondo" ? fondoDelChat : null}
          {vista === "mensajes" ? <ColorDeLosMensajes /> : null}
          {vista === "tiempos" && puedeCambiarTiempos ? <TiemposDeRespuesta /> : null}
        </div>
      )}
    </>
  );

  return (
    <>
      {esCelular ? (
        // En celular sube desde abajo, con la hoja común del proyecto.
        <>
          {tuerca}
          <HojaInferior open={abierto} onOpenChange={cambiarApertura} title="Configuración de la bandeja">
            {contenido}
          </HojaInferior>
        </>
      ) : (
        <Popover
          align="end"
          label="Configuración de la bandeja"
          open={abierto}
          onOpenChange={cambiarApertura}
          className={cn("max-h-[85vh] max-w-[calc(100vw-1.5rem)] overflow-y-auto bg-surface p-2", vista === "inicio" ? "w-[19rem]" : "w-[22rem] p-3")}
          trigger={tuerca}
        >
          {contenido}
        </Popover>
      )}
      <input
        ref={selectorDeFondo}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Subir imagen de fondo"
        onChange={(e) => {
          void subirFondo(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </>
  );
}
