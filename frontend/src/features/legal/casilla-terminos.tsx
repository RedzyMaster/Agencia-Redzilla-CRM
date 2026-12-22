"use client";

import { forwardRef } from "react";

export const FALTA_ACEPTAR = "Marca la casilla para aceptar los términos.";

/** Zona táctil de 44 px. La frase cabe en un renglón: en dos, las zonas de los enlaces se montarían. */
const ENLACE = "-my-3 inline-block py-3 font-semibold underline underline-offset-2";

/**
 * S8 · Casilla obligatoria antes de crear un acceso. Los dos textos abren en otra pestaña, para no perder lo ya escrito.
 * Los enlaces van fuera del `label`: tocarlos nunca marca ni desmarca la casilla.
 */
export const CasillaTerminos = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { error?: string }>(function CasillaTerminos({ error, ...props }, ref) {
  return (
    <div>
      <div className="flex min-h-11 items-center text-left text-sm leading-5">
        <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
          <input ref={ref} type="checkbox" aria-label="Acepto los términos y la privacidad" aria-invalid={!!error} className="size-5 accent-(--acento,var(--color-brand,#e52228))" {...props} />
        </label>
        <p>
          Acepto los{" "}
          <a href="/terminos" target="_blank" rel="noopener" className={ENLACE}>
            términos
          </a>{" "}
          y la{" "}
          <a href="/privacidad" target="_blank" rel="noopener" className={ENLACE}>
            privacidad
          </a>
          .
        </p>
      </div>
      {error ? (
        <p role="alert" className="text-xs leading-4 text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
});
