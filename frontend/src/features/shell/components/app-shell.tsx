"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { refreshSession } from "@/lib/api/client";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import { Isotype } from "@/components/brand/brand";
import { Sidebar } from "./sidebar";
import { cn } from "@/lib/utils";
import { MobileNav, estaEnUnChat } from "./mobile-nav";
import { RealtimeBridge } from "./realtime-bridge";
import { AvisoDeLlamada } from "@/features/calls";
import { VistaSync } from "./vista-sync";
import { TituloConPendientes } from "./titulo-con-pendientes";
import { CommandPalette } from "./command-palette";
import { BarraSuperior } from "./barra-superior";
import { EncabezadoMovil } from "./contador-de-prueba";
import { AvisoDePrueba } from "./aviso-de-prueba";
import { AvisoDeGracia } from "./aviso-de-gracia";
import { useEstadoDelPlan } from "../hooks/use-estado-del-plan";
import { ENTRADA_ESCALA_KEY } from "../entrada";
import { PushBootstrap } from "@/features/push";
import { PantallaBloqueada } from "./pantalla-bloqueada";
import { fueraDelBasico } from "../navigation";
import { BienvenidaDePrimerIngreso } from "@/features/bienvenida/components/ventana-de-bienvenida";
import { useBienvenidaPendiente } from "@/features/bienvenida/hooks/use-bienvenida-pendiente";
import { PedirWhatsappDueno, useWhatsappPendiente } from "@/features/perfil/components/pedir-whatsapp-dueno";
import { PanelRedzy } from "@/features/redzy";
import { TourRedzy } from "@/features/bienvenida/components/tour-redzy";
import { AvisoDeSoporte } from "@/features/admin-tenants/components/aviso-de-soporte";

/** Aplica el color de la marca blanca de la cuenta activa (cambia color y logo, nunca la estructura). */
function BrandingStyle() {
  const account = useActiveAccount();
  const color = account?.branding?.primaryColor ?? account?.agency.branding?.primaryColor;
  useEffect(() => {
    if (color) document.documentElement.style.setProperty("--brand", color);
    else document.documentElement.style.removeProperty("--brand");
  }, [color]);
  return null;
}

export function AppShell({ children }: { children: ReactNode }) {
  const status = useSession((s) => s.status);
  const user = useSession((s) => s.user);
  const cuentaActiva = useActiveAccount();
  const router = useRouter();
  const pathname = usePathname();
  const [paletteOpen, setPaletteOpen] = useState(false);
  // Justo después de iniciar sesión, la pantalla aparece al 50 % de opacidad y llega al 100 % (la marca la deja el formulario de acceso).
  const [entrada] = useState(() => {
    try {
      return typeof window !== "undefined" && window.sessionStorage.getItem(ENTRADA_ESCALA_KEY) === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (entrada) window.sessionStorage.removeItem(ENTRADA_ESCALA_KEY);
  }, [entrada]);
  // Cuenta bloqueada por falta de pago (A4): en cualquier ruta solo se ve la pantalla de bloqueo (pagar, desconectar, asistencia).
  const { bloqueada } = useEstadoDelPlan();
  // La ayuda sigue abierta con la cuenta bloqueada (A4): quien no puede pagar todavía necesita poder pedir ayuda.
  const bloqueoVisible = bloqueada && !pathname.startsWith("/ayuda");
  // Bienvenida (C1): primer ingreso de cada persona. Sale antes que el aviso de instalar la app, que espera a que la persona la haya visto (también en Suscripción).
  const bienvenidaPendiente = useBienvenidaPendiente(bloqueada, pathname);
  // P4: el WhatsApp del dueño se pide justo después de la bienvenida.
  const whatsappPendiente = useWhatsappPendiente(bloqueada, pathname, bienvenidaPendiente);
  // Si la bienvenida aún no estaba vista al entrar, este es el primer ingreso: las franjas esperan al siguiente.
  const [vistaAlEntrar, setVistaAlEntrar] = useState<boolean | null>(null);
  if (user && vistaAlEntrar === null) setVistaAlEntrar(Boolean(user.bienvenidaVista));

  // J5 · Un aviso dice de qué cuenta es (`?cuenta=`): se entra a ella, o se dice claro que no se puede. El dato se quita de la dirección.
  const qc = useQueryClient();
  useEffect(() => {
    if (!user) return;
    const url = new URL(window.location.href);
    const pedida = url.searchParams.get("cuenta");
    if (!pedida) return;
    url.searchParams.delete("cuenta");
    window.history.replaceState(null, "", url.pathname + url.search);
    const cuenta = user.accounts.find((a) => a.id === pedida && !a.porOperador);
    if (!cuenta) {
      toast.error("Ese aviso es de una cuenta a la que no tienes acceso");
      router.replace("/inicio");
      return;
    }
    const { activeAccountId, setActiveAccount } = useSession.getState();
    setActiveAccount(cuenta.id);
    if (activeAccountId !== cuenta.id) qc.clear();
    toast(`Estás en «${cuenta.name}»`);
  }, [user, pathname, router, qc]);

  // Sin red al abrir la app la sesión no se pierde: se queda cargando y se reintenta al volver la señal o la pestaña.
  useEffect(() => {
    if (status !== "loading") return;
    const reintentar = () => void refreshSession();
    const cada = setInterval(reintentar, 8_000);
    window.addEventListener("online", reintentar);
    document.addEventListener("visibilitychange", reintentar);
    return () => {
      clearInterval(cada);
      window.removeEventListener("online", reintentar);
      document.removeEventListener("visibilitychange", reintentar);
    };
  }, [status]);

  useEffect(() => {
    if (status === "loading") void refreshSession();
    if (status === "anonymous") router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname]);

  // X2 · Sin cuentas y sin ser del equipo de la plataforma no hay nada que mostrar en la app (ni /admin escrito a mano): pantalla neutra.
  const sinCuenta = status === "authenticated" && !!user && !user.isPlatformAdmin && user.accounts.length === 0;
  useEffect(() => {
    if (sinCuenta) router.replace("/sin-cuenta");
  }, [sinCuenta, router]);

  // R1 · A lo que el plan no incluye no se llega ni escribiendo la dirección.
  const fueraDelPlan = Boolean(cuentaActiva?.basico) && fueraDelBasico(pathname);
  useEffect(() => {
    if (fueraDelPlan) router.replace("/inicio");
  }, [fueraDelPlan, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (status !== "authenticated" || !user || sinCuenta) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <Isotype size={64} className="animate-pulse" />
        <Loader2 className="size-5 animate-spin text-muted" />
      </div>
    );
  }

  return (
    <div className={cn("flex h-dvh overflow-hidden", entrada && "entrada-opacidad")}>
      <BrandingStyle />
      {bloqueada ? null : (
        <>
          <RealtimeBridge />
          <AvisoDeLlamada />
          <VistaSync />
          <TituloConPendientes />
        </>
      )}
      <Sidebar onOpenPalette={() => setPaletteOpen(true)} />
      {/* El menú lateral y la barra de arriba forman un marco oscuro; el contenido se asoma con la esquina de arriba a la izquierda curva. */}
      <div className="flex min-w-0 flex-1 flex-col md:bg-sidebar">
        <BarraSuperior />
        <EncabezadoMovil compacto={bloqueada || estaEnUnChat(pathname)} />
        {/* X5 · En la cuenta de otro, el aviso no se va en ninguna pantalla: va fijo arriba, fuera de lo que se desplaza, así que no tapa títulos ni la barra de escribir. Con él, la esquina curva pasa del contenido al aviso. */}
        <AvisoDeSoporte />
        {/* J5 · La llave por cuenta hace que, al cambiar, la pantalla se monte de cero: nada escrito, elegido ni filtrado pasa a la otra. */}
        <main key={cuentaActiva?.id} className={cn("relative flex min-w-0 flex-1 flex-col overflow-y-auto bg-background md:rounded-tl-[28px] md:pb-0 md:peer-data-[modo]:rounded-tl-none", estaEnUnChat(pathname) ? "pb-0" : "pb-16")}>
          {bloqueoVisible ? <PantallaBloqueada /> : (
            <>
              {/* U5: la franja de instalar/avisos va arriba del contenido, no sale en el primer ingreso y en celular se esconde dentro de un chat (la caja de escribir necesita el alto). El registro del dispositivo corre siempre. */}
              {bloqueada ? null : <PushBootstrap mostrarAviso={Boolean(vistaAlEntrar)} enChat={estaEnUnChat(pathname)} />}
              {estaEnUnChat(pathname) ? null : <AvisoDePrueba />}
              {estaEnUnChat(pathname) ? null : <AvisoDeGracia />}
              {fueraDelPlan ? null : children}
            </>
          )}
        </main>
      </div>
      <MobileNav />
      <BienvenidaDePrimerIngreso open={bienvenidaPendiente} />
      <PedirWhatsappDueno open={whatsappPendiente} />
      {bloqueada ? null : <TourRedzy key={`tour-${cuentaActiva?.id}`} />}
      {bloqueada ? null : <CommandPalette key={`buscar-${cuentaActiva?.id}`} open={paletteOpen} onOpenChange={setPaletteOpen} />}
      {bloqueada || cuentaActiva?.role === "VIEWER" ? null : <PanelRedzy key={`redzy-${cuentaActiva?.id}`} />}
    </div>
  );
}
