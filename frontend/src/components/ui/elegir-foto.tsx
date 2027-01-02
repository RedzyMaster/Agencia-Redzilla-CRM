"use client";

import { useId, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/primitives";

const LADO = 160;

/** Recorta al centro y reduce a un JPEG pequeño, en el mismo equipo: el archivo original no sale de aquí. */
export async function reducir(archivo: File): Promise<string> {
  const imagen = await createImageBitmap(archivo);
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = LADO;
  const trazo = lienzo.getContext("2d")!;
  // Las partes transparentes quedan en blanco y no en negro.
  trazo.fillStyle = "#fff";
  trazo.fillRect(0, 0, LADO, LADO);
  const corte = Math.min(imagen.width, imagen.height);
  trazo.drawImage(imagen, (imagen.width - corte) / 2, (imagen.height - corte) / 2, corte, corte, 0, 0, LADO, LADO);
  imagen.close();
  return lienzo.toDataURL("image/jpeg", 0.82);
}

export function ElegirFoto({ nombre, foto, onCambio, ocupado }: { nombre: string; foto: string | null; onCambio: (foto: string | null) => void; ocupado?: boolean }) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Avatar name={nombre || "?"} src={foto} size={64} />
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-4 text-[13px] font-bold has-focus-visible:ring-2 has-focus-visible:ring-brand">
        <Camera aria-hidden className="size-4" />
        {foto ? "Cambiar foto" : "Poner foto"}
        <input
          id={id}
          type="file"
          accept="image/*"
          aria-label="Tu foto"
          disabled={ocupado}
          className="sr-only"
          onChange={async (e) => {
            const archivo = e.target.files?.[0];
            // Así se puede volver a elegir el mismo archivo.
            e.target.value = "";
            if (!archivo) return;
            setError(null);
            try {
              onCambio(await reducir(archivo));
            } catch {
              setError("No se pudo leer esa imagen. Prueba con otra.");
            }
          }}
        />
      </label>
      {foto ? (
        <Button type="button" variant="ghost" className="min-h-11" disabled={ocupado} onClick={() => onCambio(null)}>
          <Trash2 /> Quitar
        </Button>
      ) : null}
      {error ? (
        <p role="alert" className="w-full text-[13px] text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
