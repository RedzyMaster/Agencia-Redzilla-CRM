"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/brand";
import { authService, type InicioDeSegundoFactor } from "../api/auth.service";
import { BOTON, CAMPO, ErrorDeIngreso, PasoSegundoFactor, TARJETA } from "./paso-segundo-factor";
import type { AuthResponse } from "../types";
import { mensajeDeError } from "../mensaje-de-error";
import { destinoSeguro } from "@/lib/modo-admin";
import { useSession } from "../store/session.store";

const DESTINO = "/admin/empresas";

/**
 * X3 · Ingreso solo para operadores: sin «Crear cuenta», sin Google ni Facebook. Una columna, campos de 48 px
 * (16 px de letra, para que el celular no acerque la pantalla) y el botón al alcance con el teclado abierto.
 */
export function AdminLoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const setSession = useSession((s) => s.setSession);
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [ver, setVer] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inicio, setInicio] = useState<InicioDeSegundoFactor | null>(null);

  function alEntrar(res: AuthResponse & { codigosRestantes?: number }) {
    setSession(res.accessToken, res.user);
    if (res.codigosRestantes !== undefined) toast.warning(`Te quedan ${res.codigosRestantes} códigos de recuperación.`);
    router.replace(destinoSeguro(params.get("next"), DESTINO));
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    if (!correo.trim() || !clave) {
      setError("Escribe tu correo y tu contraseña.");
      return;
    }
    setError(null);
    setEnviando(true);
    try {
      setInicio(await authService.loginDeOperador(correo.trim(), clave));
      // La contraseña no se guarda en la pantalla mientras se pide el código.
      setClave("");
    } catch (err) {
      setError(mensajeDeError(err));
    }
    setEnviando(false);
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-start bg-[#0d0e11] px-4 pt-6 pb-6 text-white sm:justify-center sm:pt-8">
      <div className="w-full max-w-sm">
        <div className="mb-4 flex flex-col items-center gap-2 text-center">
          <Logo variant="white" className="h-9 object-center" />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-600 px-3 py-1 text-xs font-semibold tracking-wide text-zinc-200 uppercase">
            <ShieldCheck className="size-3.5" aria-hidden /> Administración de la plataforma
          </span>
        </div>

        {inicio ? (
          <PasoSegundoFactor inicio={inicio} alEntrar={alEntrar} alVolver={() => setInicio(null)} />
        ) : (
        <form onSubmit={enviar} noValidate className={TARJETA}>
          <h1 className="font-display text-xl font-bold">Ingreso de operadores</h1>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-200">
            Correo
            <input
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              placeholder="operador@redzy.app"
              className={CAMPO}
              disabled={enviando}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-200">
            Contraseña
            <span className="relative block">
              <input
                type={ver ? "text" : "password"}
                autoComplete="current-password"
                autoCapitalize="none"
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                className={`${CAMPO} pr-14`}
                disabled={enviando}
              />
              <button
                type="button"
                onClick={() => setVer((v) => !v)}
                aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}
                className="absolute top-0 right-0 flex size-12 items-center justify-center rounded-xl text-zinc-300 hover:text-white"
              >
                {ver ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
              </button>
            </span>
          </label>

          <ErrorDeIngreso error={error} />

          <button
            type="submit"
            disabled={enviando}
            className={BOTON}
          >
            {enviando ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
            {enviando ? "Ingresando…" : "Ingresar"}
          </button>
        </form>
        )}

        <p className="mt-4 text-center text-xs text-zinc-400">Acceso solo para el equipo de Redzilla.</p>
      </div>
    </main>
  );
}
