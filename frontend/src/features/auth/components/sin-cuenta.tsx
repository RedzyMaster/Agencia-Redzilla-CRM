"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LifeBuoy, LogOut } from "lucide-react";
import { Isotype, Mascot } from "@/components/brand/brand";
import { Button } from "@/components/ui/button";
import { refreshSession } from "@/lib/api/client";
import { useCerrarSesion } from "@/features/shell/hooks/use-cerrar-sesion";
import { useNumeroSoporte } from "@/features/shell/hooks/use-numero-soporte";
import { enlaceDeAyuda } from "@/features/shell/soporte";
import { destinoDeEntrada } from "../google";
import { useSession } from "../store/session.store";

/**
 * X2 · Pantalla neutra para quien es de una agencia y no tiene ninguna cuenta: todavía no hay panel de agencias, y mandarla al
 * administrador solo le daba un 403. Sin menú ni barra inferior: explica en una frase y deja cerrar la sesión o escribir a soporte.
 */
export function SinCuenta() {
  const router = useRouter();
  const status = useSession((s) => s.status);
  const user = useSession((s) => s.user);
  const numeroSoporte = useNumeroSoporte();
  const cerrarSesion = useCerrarSesion();
  const [saliendo, setSaliendo] = useState(false);

  useEffect(() => {
    if (status === "anonymous") router.replace("/login");
    if (status !== "loading") return;
    // Sin red al abrir no se pierde la sesión: se reintenta cada 8 s y al volver la señal, como en el resto de la app.
    void refreshSession();
    const reintentar = () => void refreshSession();
    const cada = setInterval(reintentar, 8_000);
    window.addEventListener("online", reintentar);
    return () => {
      clearInterval(cada);
      window.removeEventListener("online", reintentar);
    };
  }, [status, router]);

  // Quien sí tiene a dónde entrar (cuentas o equipo de la plataforma) no se queda aquí.
  const destino = user ? destinoDeEntrada(user) : null;
  const sobra = destino !== null && destino !== "/sin-cuenta";
  useEffect(() => {
    if (sobra) router.replace(destino);
  }, [sobra, destino, router]);

  if (status !== "authenticated" || !user || sobra) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Isotype size={64} className="animate-pulse" />
      </div>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 py-6 text-center" data-testid="pantalla-sin-cuenta">
      <Mascot pose="orden" size={96} className="shadow-card sm:size-[132px]" />
      <div className="max-w-md space-y-2">
        <h1 className="font-display text-xl font-bold sm:text-2xl">Tu acceso aún no está disponible</h1>
        <p className="text-sm text-foreground/80">
          {user.agencies.length > 0
            ? "Tu usuario es de una agencia, pero todavía no tiene una cuenta de empresa a la que entrar, y el panel para agencias aún no está listo."
            : "Tu usuario todavía no tiene una cuenta de empresa a la que entrar."}
        </p>
        <p className="text-sm text-foreground/80">Cuando tu acceso esté activo te avisaremos. Si necesitas ayuda, escríbenos.</p>
      </div>
      <div className="flex w-full max-w-sm flex-col gap-2.5">
        <Button asChild variant="primary" size="lg" className="h-12 w-full text-base">
          <a href={enlaceDeAyuda(user.agencies[0]?.name, numeroSoporte)} target="_blank" rel="noopener noreferrer">
            <LifeBuoy /> Escribir a soporte
          </a>
        </Button>
        <Button
          size="lg"
          className="h-12 w-full text-base"
          loading={saliendo}
          onClick={() => {
            setSaliendo(true);
            void cerrarSesion().catch(() => setSaliendo(false));
          }}
        >
          <LogOut /> Cerrar sesión
        </Button>
      </div>
    </main>
  );
}
