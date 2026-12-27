"use client";

import { useState } from "react";
import { Check, Copy, Loader2, TriangleAlert } from "lucide-react";
import { CodigoQr } from "@/features/settings/components/codigo-qr";
import type { AuthResponse } from "../types";
import { authService, type InicioDeSegundoFactor } from "../api/auth.service";
import { mensajeDeError } from "../mensaje-de-error";

export const CAMPO =
  "h-12 w-full rounded-xl border border-zinc-600 bg-zinc-900 px-4 text-base text-white placeholder:text-zinc-400 outline-none transition focus:border-white focus:ring-4 focus:ring-white/20 disabled:opacity-60";
export const BOTON = "flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#e52228] text-base font-semibold text-white transition active:scale-[0.99] disabled:opacity-70";
const SECUNDARIO = "flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-zinc-600 px-3 text-center text-sm font-medium text-zinc-100 hover:bg-zinc-800";
export const TARJETA = "flex flex-col gap-3 rounded-2xl border border-zinc-700 bg-[#16181d] p-4 sm:p-6";

export function ErrorDeIngreso({ error }: { error: string | null }) {
  return (
    <p role="alert" aria-live="polite" className={error ? "flex items-start gap-2 text-sm text-red-300" : "sr-only"}>
      {error ? (
        <>
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
        </>
      ) : null}
    </p>
  );
}

/**
 * X7 · Segundo paso del ingreso del operador: escribir el código o, la primera vez, añadir Redzy a la aplicación de
 * códigos y guardar los de recuperación. La sesión se entrega a `alEntrar` solo al final.
 */
export function PasoSegundoFactor({ inicio, alEntrar, alVolver }: { inicio: InicioDeSegundoFactor; alEntrar: (s: AuthResponse) => void; alVolver: () => void }) {
  const activando = inicio.paso === "activar";
  const [añadida, setAñadida] = useState(false);
  const [recuperar, setRecuperar] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activada, setActivada] = useState<(AuthResponse & { codigosDeRecuperacion: string[] }) | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    if (!codigo.trim()) {
      setError("Escribe el código.");
      return;
    }
    setError(null);
    setEnviando(true);
    try {
      if (activando) setActivada(await authService.activarSegundoFactor(inicio.desafio, codigo.trim()));
      else return alEntrar(await authService.codigoDeIngreso(inicio.desafio, codigo.trim()));
    } catch (err) {
      setError(mensajeDeError(err));
    }
    setEnviando(false);
  }

  if (activada) return <CodigosDeRecuperacion codigos={activada.codigosDeRecuperacion} alContinuar={() => alEntrar(activada)} />;

  const volver = (
    <button type="button" onClick={alVolver} className="min-h-11 text-sm text-zinc-300 underline underline-offset-4">
      Volver a empezar
    </button>
  );

  if (inicio.paso === "activar" && !añadida) {
    return (
      <section className={TARJETA}>
        <h1 className="font-display text-xl font-bold">Activa tu segundo factor</h1>
        <p className="text-sm text-zinc-300">Paso 1 de 3. Abre tu aplicación de códigos (Google Authenticator, Microsoft Authenticator u otra) y añade Redzy.</p>
        <button type="button" onClick={() => setAñadida(true)} className={BOTON}>
          Ya la añadí
        </button>
        {/* Abre la aplicación de este mismo aparato: en un computador (puntero fino) no lleva a ningún lado. */}
        <a href={inicio.url} className={`${SECUNDARIO} pointer-fine:hidden`}>
          Abrir mi aplicación en este teléfono
        </a>
        <p className="text-sm text-zinc-300">Para escanear: abre la aplicación de códigos en tu teléfono, toca «+», elige «Escanear un código QR» y apunta a este código. La cámara normal no sirve.</p>
        <div className="[&_a]:hidden">
          <CodigoQr enlace={inicio.url} alt="Código QR para tu aplicación de códigos" archivo="redzy-admin.png" />
        </div>
        <p className="text-sm text-zinc-300">Si no puedes escanear, en la aplicación toca «+», elige «Ingresar clave de configuración» y escribe:</p>
        <p data-testid="clave-manual" className="rounded-xl bg-zinc-900 p-3 text-center font-mono text-base break-words text-white select-all">
          {inicio.secreto.match(/.{1,4}/g)!.join(" ")}
        </p>
        {volver}
      </section>
    );
  }

  return (
    <form onSubmit={enviar} noValidate className={TARJETA}>
      <h1 className="font-display text-xl font-bold">{activando ? "Confirma el código" : "Escribe tu código"}</h1>
      <p className="text-sm text-zinc-300">
        {activando
          ? "Paso 2 de 3. Escribe las 6 cifras que muestra tu aplicación para Redzy."
          : recuperar
            ? "Escribe uno de tus códigos de recuperación. Cada uno sirve una sola vez."
            : "Las 6 cifras que muestra tu aplicación de códigos para Redzy."}
      </p>
      <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-200">
        {recuperar ? "Código de recuperación" : "Código de 6 cifras"}
        <input
          // La llave cambia con el modo: así el celular abre el teclado que corresponde.
          key={recuperar ? "recuperar" : "codigo"}
          type="text"
          inputMode={recuperar ? "text" : "numeric"}
          autoComplete={recuperar ? "off" : "one-time-code"}
          autoCapitalize={recuperar ? "characters" : "none"}
          autoCorrect="off"
          spellCheck={false}
          autoFocus
          maxLength={recuperar ? 14 : 7}
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          placeholder={recuperar ? "XXXXX-XXXXX" : "000000"}
          className={`${CAMPO} text-center font-mono tracking-widest`}
          disabled={enviando}
        />
      </label>
      <ErrorDeIngreso error={error} />
      <button type="submit" disabled={enviando} className={BOTON}>
        {enviando ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
        {enviando ? "Comprobando…" : activando ? "Activar" : "Entrar"}
      </button>
      {activando ? (
        <button type="button" onClick={() => setAñadida(false)} className={SECUNDARIO}>
          Volver a ver el código QR
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            setRecuperar((v) => !v);
            setCodigo("");
            setError(null);
          }}
          className={SECUNDARIO}
        >
          {recuperar ? "Usar mi aplicación de códigos" : "No tengo mi teléfono: usar un código de recuperación"}
        </button>
      )}
      {recuperar ? <p className="text-sm text-zinc-300">Si no te quedan códigos, pide a otro operador o a la persona responsable que reinicie tu segundo factor.</p> : null}
      {volver}
    </form>
  );
}

function CodigosDeRecuperacion({ codigos, alContinuar }: { codigos: string[]; alContinuar: () => void }) {
  const [copiados, setCopiados] = useState(false);
  const [guardados, setGuardados] = useState(false);
  return (
    <section className={TARJETA}>
      <h1 className="font-display text-xl font-bold">Guarda tus códigos de recuperación</h1>
      <p className="text-sm text-zinc-300">Paso 3 de 3. Son tu entrada si pierdes el teléfono. Se muestran solo esta vez: guárdalos en un lugar seguro.</p>
      <ul aria-label="Códigos de recuperación" className="grid grid-cols-2 gap-2 rounded-xl bg-zinc-900 p-3 text-center font-mono text-sm text-white select-all">
        {codigos.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <button type="button" onClick={() => void navigator.clipboard?.writeText(codigos.join("\n")).then(() => setCopiados(true))} className={SECUNDARIO}>
        {copiados ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />} {copiados ? "Copiados" : "Copiar los códigos"}
      </button>
      <div className="sticky bottom-0 -mx-4 -mb-4 flex flex-col gap-2 rounded-b-2xl border-t border-zinc-700 bg-[#16181d] p-4 sm:-mx-6 sm:-mb-6 sm:px-6">
        <label className="flex min-h-11 items-center gap-3 text-sm text-zinc-100">
          <input type="checkbox" checked={guardados} onChange={(e) => setGuardados(e.target.checked)} className="size-5 shrink-0 accent-[#e52228]" />
          Ya los guardé
        </label>
        <button type="button" onClick={alContinuar} disabled={!guardados} className={BOTON}>
          Entrar
        </button>
      </div>
    </section>
  );
}
