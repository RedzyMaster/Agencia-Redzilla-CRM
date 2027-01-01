"use client";

import type { ComponentProps } from "react";
import { Input } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

/** Los 6 números del correo, en una sola casilla: así se pueden pegar de una vez y el celular los ofrece solo. */
export function CampoCodigo({ className, onInput, ...props }: Omit<ComponentProps<"input">, "type">) {
  return (
    <Input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      aria-label="Código de 6 números"
      placeholder="000000"
      onInput={(e) => {
        e.currentTarget.value = e.currentTarget.value.replace(/\D/g, "").slice(0, 6);
        onInput?.(e);
      }}
      className={cn(className, "text-center font-mono text-lg tracking-[0.5em]")}
    />
  );
}
