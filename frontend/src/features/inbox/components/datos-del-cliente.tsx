"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, Fingerprint, Phone } from "lucide-react";
import { toast } from "sonner";
import { formatPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import { abreviarId, datosDelCliente, telefonoParaCopiar } from "../lib/datos-del-cliente";
import type { ChannelType } from "../types";

const PASTILLA = "inline-flex h-[22px] items-center gap-1 text-[12px] font-semibold tabular-nums";

/** La misma pastilla sin copiar: solo se lee. */
function Dato({ etiqueta, icono, texto, completo, tono }: { etiqueta: string; icono: ReactNode; texto: string; completo: string; tono: string }) {
  return (
    <span title={`${etiqueta}: ${completo}`} className={cn(PASTILLA, "shrink-0", tono)}>
      <span aria-hidden className="[&_svg]:size-3.5">{icono}</span>
      <span>{texto}</span>
    </span>
  );
}

/** Un dato del cliente en una pastilla de color: se copia con un toque y por un momento muestra el ✓. */
function Chip({ etiqueta, icono, texto, completo, copia, tono, encoge }: { etiqueta: string; icono?: ReactNode; texto: string; completo: string; copia: string; tono: string; encoge?: boolean }) {
  const [copiado, setCopiado] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (temporizador.current && clearTimeout(temporizador.current)), []);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(copia);
    } catch {
      toast.error("No se pudo copiar. Cópialo a mano.");
      return;
    }
    toast.success(`${etiqueta} copiado`);
    setCopiado(true);
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setCopiado(false), 1600);
  }
  return (
    <button
      type="button"
      onClick={copiar}
      title={`${etiqueta}: ${completo} · toca para copiar`}
      aria-label={`${texto}, copiar ${etiqueta.toLowerCase()}`}
      className={cn(PASTILLA, "group -mx-1 cursor-pointer rounded-md px-1 transition hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand", encoge ? "min-w-0 shrink max-sm:shrink-0" : "shrink-0", tono)}
    >
      {icono ? <span aria-hidden className="[&_svg]:size-3.5">{icono}</span> : null}
      <span className={encoge ? "min-w-0 truncate" : undefined}>{texto}</span>
      {/* El icono de copiar está plegado y, al pasar el mouse (o enfocar), el dato se abre para darle sitio. */}
      <span aria-hidden className={cn("shrink-0 overflow-hidden transition-[width,opacity] duration-200 group-hover:w-3.5 group-hover:opacity-100 group-focus-visible:w-3.5 group-focus-visible:opacity-100 [&_svg]:size-3.5", copiado ? "w-3.5 opacity-100" : "w-0 opacity-0 [@media(hover:none)]:w-3.5 [@media(hover:none)]:opacity-60")}>{copiado ? <Check /> : <Copy />}</span>
    </button>
  );
}

/**
 * Debajo del nombre del chat, en texto suelto, separados por una raya fina: el teléfono, el ID y el usuario del cliente (el canal va junto al nombre).
 * Lo que el cliente no tiene no se muestra. Si no caben, el usuario (la última pastilla) se acorta con «…» en vez de cortarse a medias; el resto se desliza de lado.
 */
export function DatosDelCliente({ identificadores, canal, soloTelefono = false, envuelve = false, telefonoSinCopiar = false }: { identificadores: readonly { type: string; value: string }[]; canal: ChannelType; soloTelefono?: boolean; envuelve?: boolean; telefonoSinCopiar?: boolean }) {
  const { telefono, id, usuario } = datosDelCliente(identificadores, canal);
  if (!telefono && !(!soloTelefono && (id || usuario))) return null;
  const datos: { clave: string; nodo: ReactNode }[] = [];
  if (telefono && telefonoSinCopiar) datos.push({ clave: "tel", nodo: <Dato etiqueta="Teléfono" icono={<Phone />} texto={formatPhone(telefono)} completo={formatPhone(telefono)} tono="text-success" /> });
  else if (telefono) datos.push({ clave: "tel", nodo: <Chip key={telefono} etiqueta="Teléfono" icono={<Phone />} texto={formatPhone(telefono)} completo={formatPhone(telefono)} copia={telefonoParaCopiar(telefono)} tono="text-success" /> });
  if (id && !soloTelefono) datos.push({ clave: "id", nodo: <Chip key={id} etiqueta="ID" icono={<Fingerprint />} texto={abreviarId(id)} completo={id} copia={id} tono="text-info" /> });
  if (usuario && !soloTelefono) datos.push({ clave: "usuario", nodo: <Chip key={usuario} etiqueta="Usuario" icono={null} encoge texto={`@${usuario}`} completo={`@${usuario}`} copia={`@${usuario}`} tono="text-violet-700 dark:text-violet-300" /> });
  return (
    // El relleno con margen negativo deja sitio para el aro de foco (el desplazamiento lateral recorta lo que sobresale).
    <div data-testid="datos-del-cliente" className={cn("-mx-1 -mt-0.5 -mb-1 flex items-center gap-2 px-1 py-1", envuelve ? "flex-wrap" : "overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden")}>
      {datos.map((d, i) => (
        <Fragment key={d.clave}>
          {i > 0 ? <span aria-hidden className="h-3.5 w-px shrink-0 bg-border" /> : null}
          {d.nodo}
        </Fragment>
      ))}
    </div>
  );
}
