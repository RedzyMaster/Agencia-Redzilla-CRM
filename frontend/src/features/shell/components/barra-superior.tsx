"use client";

import { usePathname } from "next/navigation";
import { Switch as SwitchPrimitive } from "radix-ui";
import Link from "next/link";
import { Bell, Check, LifeBuoy, PanelLeftClose, Settings, type LucideIcon } from "lucide-react";
import { prepararSonido, sonarMensaje } from "@/features/inbox/lib/sonido";
import { usePushPreferences } from "@/features/push/hooks/use-push-preferences";
import { cn } from "@/lib/utils";
import { tituloDeRuta } from "../navigation";
import { useMenu } from "../hooks/use-menu";
import { useEncabezado } from "../store/encabezado.store";
import { aplicarModoCompacto } from "../modo-compacto";
import { ContadorDePrueba } from "./contador-de-prueba";
import { useBarra, type FuncionDeBarra } from "../store/barra.store";
import { AyudaFlotante } from "./ayuda-flotante";

/** Funciones de la derecha. «Notificaciones» enciende o apaga el sonido y los avisos de la Bandeja (el silencio general). */
const FUNCIONES: { id: FuncionDeBarra; label: string; icon: LucideIcon }[] = [
  { id: "notificaciones", label: "Notificaciones", icon: Bell },
  { id: "compacto", label: "Compactar", icon: PanelLeftClose },
  // Enciende o apaga los tres botones flotantes de abajo a la derecha: Soporte, Redzy y Tour.
  { id: "ayuda", label: "Ayuda", icon: LifeBuoy },
];

/** Separador gris fino, el mismo tono que las líneas del menú lateral. */
const Separador = ({ className }: { className?: string }) => <span aria-hidden className={cn("mx-3 h-4 w-px shrink-0 bg-white/[0.16]", className)} />;

/** [Visual 3] Interruptor con un ícono dentro de la bolita. [Animación 10] Apagado, el texto y el ícono se atenúan poco a poco. */
function Interruptor({ activo, onChange, label, icon: Icono }: { activo: boolean; onChange: (v: boolean) => void; label: string; icon: LucideIcon }) {
  return (
    <SwitchPrimitive.Root
      checked={activo}
      onCheckedChange={onChange}
      aria-label={label}
      className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full bg-white/25 transition-colors duration-500 data-[state=checked]:bg-brand"
    >
      <SwitchPrimitive.Thumb className="grid size-4 translate-x-[2px] place-items-center rounded-full bg-white text-neutral-500 shadow transition-all duration-300 data-[state=checked]:translate-x-[18px] data-[state=checked]:text-brand">
        {activo ? <Check className="size-2.5" strokeWidth={3.5} aria-hidden /> : <Icono className="size-2.5" aria-hidden />}
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  );
}

/** Franja oscura de arriba: continúa el color del menú lateral. A la izquierda, dónde estás; a la derecha, los interruptores. Solo en pantallas grandes. */
export function BarraSuperior() {
  const rutaActual = usePathname();
  const titulo = tituloDeRuta(rutaActual);
  const miga = useEncabezado((e) => e.miga);
  const activas = useBarra((s) => s.activas);
  const cambiar = useBarra((s) => s.cambiar);
  const { ajustes } = useMenu();

  // «Notificaciones» apagado = sin sonido y todo silenciado; encendido = suena el tono y se activan los avisos.
  const { data: preferencias, change: cambiarPreferencia } = usePushPreferences();
  const silencio = preferencias?.items.find((i) => i.key === "silencio");
  const estaActiva = (id: FuncionDeBarra) => (id === "notificaciones" ? activas.notificaciones && silencio?.value !== "ON" : activas[id]);

  function alCambiar(id: FuncionDeBarra, valor: boolean) {
    if (id !== "compacto") cambiar(id, valor);
    if (id === "notificaciones") {
      if (silencio) cambiarPreferencia({ key: "silencio", value: valor ? "OFF" : "ON" });
      // Al encender suena el tono una vez, para saber cómo se oirá (y despierta el audio del navegador).
      if (valor) {
        prepararSonido();
        sonarMensaje();
      }
    }
    // Modo compacto: solo contrae o abre el menú lateral principal.
    if (id === "compacto") {
      aplicarModoCompacto(valor);
    }
  }

  return (
    <>
    <header className="hidden h-[50px] shrink-0 overflow-y-hidden bg-sidebar text-[13px] font-medium [scrollbar-gutter:stable] md:block">
      {/* Mismo ancho y márgenes que el contenido de las páginas (banners, tarjetas y botones), para que los bordes queden alineados. */}
      <div className="mx-auto flex h-full w-full max-w-7xl items-center px-8">
        {/* Solo dónde estás: la cuenta ya se ve en el menú lateral. */}
        {/* La marca roja sujeta el título para que no quede suelto en la franja. */}
        {titulo ? (
          <p data-testid="miga" className="truncate text-[17px] before:mr-3 before:inline-block before:h-[22px] before:w-1 before:rounded-full before:bg-brand before:align-[-4px] before:content-['']">
            <span className={miga ? "text-white/60" : "text-white"}>{titulo}</span>
            {miga ? (
              <span className="text-white">
                <span aria-hidden className="mx-2 text-white/60">›</span>
                {miga}
              </span>
            ) : null}
          </p>
        ) : null}
        <div className="ml-auto flex shrink-0 items-center gap-3 pl-4 text-white xl:gap-5">
          <ContadorDePrueba />
          {FUNCIONES.map(({ id, label, icon: Icono }) => (
            <label key={id} data-tour={id === "ayuda" ? "ayuda" : undefined} className={cn("flex cursor-pointer items-center gap-2 transition-opacity duration-500", !estaActiva(id) && "opacity-55")}>
              <Icono className="size-4" aria-hidden />
              {/* Por debajo de 1280 px no caben los nombres: quedan el ícono y el interruptor. */}
              <span className="max-xl:sr-only">{label}</span>
              <Interruptor activo={estaActiva(id)} onChange={(v) => alCambiar(id, v)} label={label} icon={Icono} />
            </label>
          ))}
          {/* Configuración, al final de la barra (solo para quien tiene permiso). Rojo sólido cuando estás dentro. */}
          {ajustes ? (
            <>
              {/* Menos aire a cada lado del separador: el espacio entre elementos de este grupo ya es de 20 px. */}
              <Separador className="-mx-2" />
              <Link
                href={ajustes.href}
                aria-current={rutaActual.startsWith(ajustes.href) ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg border px-3 py-1 transition",
                  // Botón con borde blanco; al pasar el mouse toma el rojo sólido, igual que cuando estás dentro de Configuración.
                  rutaActual.startsWith(ajustes.href) ? "border-brand bg-brand text-white" : "border-white/70 hover:border-brand hover:bg-brand",
                )}
              >
                <Settings className="size-4" aria-hidden />
                <span className="max-xl:sr-only">{ajustes.label}</span>
              </Link>
            </>
          ) : null}
        </div>
      </div>
    </header>
    {/* Con «Ayuda» encendida salen abajo a la derecha: Soporte, Redzy y Tour. Apagada, se van (entrada al revés) y no se muestran. */}
    <AyudaFlotante visible={activas.ayuda} />
    </>
  );
}
