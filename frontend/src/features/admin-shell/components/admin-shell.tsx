"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog as DialogPrimitive } from "radix-ui";
import { ChevronDown, Loader2, LogOut, Menu, ShieldCheck, Undo2, X } from "lucide-react";
import { refreshSession } from "@/lib/api/client";
import { useSession } from "@/features/auth/store/session.store";
import { destinoDeEntrada } from "@/features/auth/google";
import { Isotype } from "@/components/brand/brand";
import { DropdownContent, DropdownItem, DropdownLabel, DropdownMenu, DropdownSeparator, DropdownTrigger } from "@/components/ui/overlays";
import { useCerrarSesion } from "@/features/shell/hooks/use-cerrar-sesion";
import { cn } from "@/lib/utils";
import { ADMIN_NAV, INICIO_ADMIN } from "../navigation";

const NOMBRE = "Administración de la plataforma";

const esActiva = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/**
 * X4 · El marco del administrador de la plataforma: otra plataforma, no una sección de la app de clientes. Trae su propia
 * barra, su propio menú (en celular sube desde abajo) y su propio aspecto (oscuro fijo), y no monta nada de clientes:
 * ni bandeja, ni Redzy, ni avisos del plan, ni buscador. Además es la guarda de pantalla: aquí solo entra un operador.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const status = useSession((s) => s.status);
  const user = useSession((s) => s.user);
  const router = useRouter();
  const pathname = usePathname();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const botonMenu = useRef<HTMLButtonElement>(null);

  // Sin red al abrir, la sesión no se pierde: se queda cargando y se reintenta al volver la señal o la pestaña.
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

  // Guarda de pantalla: sin sesión, al ingreso; con sesión pero sin ser operador, fuera (a su Bandeja o a la pantalla neutra).
  const esOperador = status === "authenticated" && !!user?.isPlatformAdmin;
  useEffect(() => {
    if (status === "loading") void refreshSession();
    else if (status === "anonymous") router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (user && !user.isPlatformAdmin) router.replace(destinoDeEntrada(user) ?? "/sin-cuenta");
  }, [status, user, router, pathname]);

  // Aspecto propio: los tonos del administrador (globals.css) y el rojo de Redzilla, nunca el color de marca blanca de una cuenta.
  useEffect(() => {
    if (!esOperador) return;
    const raiz = document.documentElement;
    const marca = raiz.style.getPropertyValue("--brand");
    raiz.dataset.entorno = "admin";
    raiz.style.removeProperty("--brand");
    return () => {
      delete raiz.dataset.entorno;
      if (marca) raiz.style.setProperty("--brand", marca);
    };
  }, [esOperador]);

  if (!esOperador || !user) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#0d0e11]">
        <Isotype variant="white" size={64} className="animate-pulse" />
        <Loader2 className="size-5 animate-spin text-zinc-400" />
      </div>
    );
  }

  return (
    <div data-testid="admin-shell" className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-sidebar text-white">
        {/* La franja roja de arriba y la etiqueta dicen siempre dónde se está: esto no es la app de clientes. */}
        <div aria-hidden className="h-1 bg-brand" />
        <div className="mx-auto flex min-h-14 w-full max-w-7xl items-center gap-3 px-4 py-1.5 md:px-8">
          <Link href={INICIO_ADMIN} aria-label="Inicio del administrador" className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/5">
            <Isotype variant="white" size={30} />
          </Link>
          <p className="flex min-w-0 items-center gap-1.5 rounded-xl border border-zinc-600 px-2.5 py-1 text-xs leading-tight font-semibold tracking-wide text-zinc-100 uppercase">
            <ShieldCheck className="size-4 shrink-0 text-brand" aria-hidden />
            <span className="min-w-0 break-words">{NOMBRE}</span>
          </p>
          <div className="ml-auto flex shrink-0 items-center">
            <SesionDeOperador className="hidden md:flex" />
            <button
              ref={botonMenu}
              type="button"
              onClick={() => setMenuAbierto(true)}
              aria-label="Menú del administrador"
              aria-haspopup="dialog"
              aria-expanded={menuAbierto}
              className="flex size-11 items-center justify-center rounded-lg text-white transition hover:bg-white/10 active:bg-white/15 md:hidden"
            >
              <Menu className="size-6" aria-hidden />
            </button>
          </div>
        </div>
        <nav aria-label="Secciones del administrador" className="hidden md:block">
          <ul className="mx-auto flex w-full max-w-7xl flex-wrap gap-1 px-4 md:px-8">
            {ADMIN_NAV.map((s) => {
              const activa = esActiva(pathname, s.href);
              return (
                <li key={s.href}>
                  <Link
                    href={s.href}
                    aria-current={activa ? "page" : undefined}
                    className={cn(
                      "flex h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium transition",
                      activa ? "border-brand text-white" : "border-transparent text-zinc-300 hover:border-zinc-600 hover:text-white",
                    )}
                  >
                    <s.icon className={cn("size-[18px]", activa ? "text-brand" : "text-zinc-400")} aria-hidden />
                    {s.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>

      {/* En celular se deja aire al final: los avisos emergentes salen abajo y no deben tapar el último botón de la pantalla. */}
      <main className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">{children}</main>

      <MenuMovil abierto={menuAbierto} alCambiar={setMenuAbierto} pathname={pathname} vuelveA={botonMenu} />
    </div>
  );
}

/** La cuenta propia del operador, si la tiene (entró por la dirección de clientes siendo también un cliente más). */
function useIrAMiCuenta(): (() => void) | null {
  const propia = useSession((s) => s.user?.accounts.find((a) => !a.porOperador));
  const setActiveAccount = useSession((s) => s.setActiveAccount);
  const router = useRouter();
  const qc = useQueryClient();
  if (!propia) return null;
  return () => {
    setActiveAccount(propia.id);
    qc.clear();
    router.push("/bandeja");
  };
}

/** En computador: quién tiene la sesión abierta y cómo cerrarla. */
function SesionDeOperador({ className }: { className?: string }) {
  const user = useSession((s) => s.user);
  const cerrarSesion = useCerrarSesion();
  const irAMiCuenta = useIrAMiCuenta();
  if (!user) return null;
  return (
    <DropdownMenu>
      <DropdownTrigger
        aria-label={`Mi sesión de operador: ${user.name}`}
        className={cn("h-11 max-w-64 items-center gap-2 rounded-lg px-3 text-sm font-medium text-zinc-100 transition hover:bg-white/10", className)}
      >
        <span className="truncate">{user.name}</span>
        <ChevronDown className="size-4 shrink-0 text-zinc-400" aria-hidden />
      </DropdownTrigger>
      <DropdownContent align="end" className="w-64">
        <DropdownLabel>Operador</DropdownLabel>
        <p className="px-2.5 pb-2 text-sm break-words text-foreground">{user.email}</p>
        <DropdownSeparator />
        {irAMiCuenta ? (
          <DropdownItem onSelect={irAMiCuenta} className="min-h-11">
            <Undo2 />
            Ir a mi cuenta
          </DropdownItem>
        ) : null}
        <DropdownItem onSelect={cerrarSesion} className="min-h-11 text-red-400">
          <LogOut className="!text-red-400" />
          Cerrar sesión
        </DropdownItem>
      </DropdownContent>
    </DropdownMenu>
  );
}

/** En celular: el menú sube desde abajo, con filas de 48 px, y se cierra con su botón, tocando fuera o al elegir. */
function MenuMovil({ abierto, alCambiar, pathname, vuelveA }: { abierto: boolean; alCambiar: (v: boolean) => void; pathname: string; vuelveA: RefObject<HTMLButtonElement | null> }) {
  const user = useSession((s) => s.user);
  const cerrarSesion = useCerrarSesion();
  const irAMiCuenta = useIrAMiCuenta();
  const cerrar = () => alCambiar(false);
  return (
    <DialogPrimitive.Root open={abierto} onOpenChange={alCambiar}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 animate-fade-in bg-black/60 md:hidden" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          // Al cerrar, el foco vuelve al botón que lo abrió (teclado y lector de pantalla no se quedan sin sitio).
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            vuelveA.current?.focus();
          }}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] animate-slide-up flex-col rounded-t-2xl border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] text-foreground shadow-pop md:hidden"
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border py-1.5 pr-2 pl-4">
            <DialogPrimitive.Title className="min-w-0 font-display text-base font-bold break-words">{NOMBRE}</DialogPrimitive.Title>
            <DialogPrimitive.Close aria-label="Cerrar" className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-foreground">
              <X className="size-5" aria-hidden />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            <ul>
              {ADMIN_NAV.map((s) => {
                const activa = esActiva(pathname, s.href);
                return (
                  <li key={s.href}>
                    <Link
                      href={s.href}
                      onClick={cerrar}
                      aria-current={activa ? "page" : undefined}
                      className={cn("flex min-h-12 items-center gap-3 rounded-xl px-3 text-base font-medium", activa ? "bg-surface-2 text-foreground" : "text-foreground/90 active:bg-surface-2")}
                    >
                      <s.icon className={cn("size-5 shrink-0", activa ? "text-brand" : "text-muted")} aria-hidden />
                      <span className="min-w-0 break-words">{s.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 border-t border-border px-3 pt-3 pb-1">
              <p className="text-sm font-semibold break-words">{user?.name}</p>
              <p className="text-sm break-words text-muted">{user?.email}</p>
            </div>
            {irAMiCuenta ? (
              <button
                type="button"
                onClick={() => {
                  cerrar();
                  irAMiCuenta();
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-base font-medium active:bg-surface-2"
              >
                <Undo2 className="size-5 shrink-0 text-muted" aria-hidden />
                Ir a mi cuenta
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                cerrar();
                void cerrarSesion();
              }}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-base font-medium text-red-400 active:bg-surface-2"
            >
              <LogOut className="size-5 shrink-0" aria-hidden />
              Cerrar sesión
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
