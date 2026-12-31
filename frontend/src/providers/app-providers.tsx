"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { Tooltip } from "radix-ui";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import "@/lib/zod-sin-eval";
import { ApiError } from "@/lib/api/client";
import { sobreLaCaja } from "@/lib/caja-de-escribir";
import { esRutaAdmin } from "@/features/admin-shell/navigation";

let browserQueryClient: QueryClient | undefined;

function makeClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 20_000,
        refetchOnWindowFocus: false,
        retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
      },
    },
  });
}

export function getQueryClient() {
  if (typeof window === "undefined") return makeClient();
  browserQueryClient ??= makeClient();
  return browserQueryClient;
}

export function AppProviders({ children }: { children: ReactNode }) {
  // X4 · El administrador va siempre en oscuro: es su aspecto propio y no toca el tema que la persona eligió en la app de clientes.
  const enAdmin = esRutaAdmin(usePathname());
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem forcedTheme={enAdmin ? "dark" : undefined}>
      <QueryClientProvider client={getQueryClient()}>
        <Tooltip.Provider delayDuration={300}>
          {children}
          {/* Abajo a la izquierda y en el color pleno de la marca, para que se noten. */}
          <Toaster
            position="bottom-left"
            offset={{ bottom: "24px", left: "24px" }}
            mobileOffset={sobreLaCaja(16)}
            closeButton
            toastOptions={{
              className: "font-sans",
              classNames: {
                toast: "!border-brand !bg-brand !text-white !shadow-pop",
                title: "!font-semibold !text-white",
                description: "!text-white/85",
                icon: "!text-white",
                actionButton: "!bg-white !font-semibold !text-brand",
                cancelButton: "!bg-white/20 !text-white",
                closeButton: "!border-brand !bg-white !text-brand",
              },
            }}
          />
        </Tooltip.Provider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
