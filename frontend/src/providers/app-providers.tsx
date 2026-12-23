"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { Tooltip } from "radix-ui";
import type { ReactNode } from "react";
import "@/lib/zod-sin-eval";
import { ApiError } from "@/lib/api/client";
import { sobreLaCaja } from "@/lib/caja-de-escribir";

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
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
      <QueryClientProvider client={getQueryClient()}>
        <Tooltip.Provider delayDuration={300}>
          {children}
          <Toaster position="bottom-right" offset={sobreLaCaja(24)} mobileOffset={sobreLaCaja(16)} richColors closeButton toastOptions={{ className: "font-sans" }} />
        </Tooltip.Provider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
