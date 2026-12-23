"use client";

import Image from "next/image";

/** Lo que se ve en la Bandeja cuando no hay ningún chat abierto: Redzy y el título «Elige una Conversación» con su explicación. */
export function BandejaVacia() {
  return (
    <div className="hidden flex-1 flex-col items-center justify-center gap-4 overflow-y-auto bg-surface-2/40 bandeja-puntos px-6 py-6 text-center lg:flex">
      <Image src="/redzy/elige-conversacion-v2.webp" alt="Redzy, listo para ayudarte" width={560} height={560} priority className="size-60 object-contain" />
      <div>
        <h2 className="font-display font-extrabold">
          <span className="block text-base leading-none font-semibold text-muted">Elige una</span> <span className="block text-3xl leading-none text-brand">Conversación</span>
        </h2>
        <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-muted">
          <span className="block font-bold italic">Redzy ya tiene todo preparado para ti.</span>
          Descubre todos los Chats en tu bandeja y utiliza la variedad de recursos que tienes como lo son las etiquetas para ver las oportunidades de cada cliente antes de entrar al chat.
        </p>
      </div>
    </div>
  );
}
