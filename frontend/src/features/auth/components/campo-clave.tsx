"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

/** Campo de contraseña de las pantallas de cuenta, con el ojo para verla: en el celular es fácil equivocarse al escribirla. */
export function CampoClave({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  const [ver, setVer] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={ver ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={cn(className, "pr-12 [&::-ms-reveal]:hidden")} />
      <button
        type="button"
        // Así el campo no pierde el foco y en el celular el teclado no se cierra.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setVer((v) => !v)}
        aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}
        aria-pressed={ver}
        className="absolute top-0 right-0 grid size-11 place-items-center rounded-xl text-zinc-500 hover:text-zinc-800"
      >
        {ver ? <EyeOff className="size-4" strokeWidth={1.75} /> : <Eye className="size-4" strokeWidth={1.75} />}
      </button>
    </div>
  );
}
