"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2, ShieldCheck, TriangleAlert } from "lucide-react";
import { Logo } from "@/components/brand/brand";
import { authService } from "../api/auth.service";
import { mensajeDeError } from "../mensaje-de-error";
import { useSession } from "../store/session.store";

const DESTINO = "/admin/empresas";

/** Solo se vuelve a una página propia: nunca a otra dirección escrita en el enlace. */
function destinoSeguro(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : DESTINO;
}

const CAMPO =
  "h-12 w-full rounded-xl border border-zinc-600 bg-zinc-900 px-4 text-base text-white placeholder:text-zinc-400 outline-none transition focus:border-white focus:ring-4 focus:ring-white/20 disabled:opacity-60";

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
      const res = await authService.login(correo.trim(), clave);
      setSession(res.accessToken, res.user);
      router.replace(destinoSeguro(params.get("next")));
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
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

        <form onSubmit={enviar} noValidate className="flex flex-col gap-3 rounded-2xl border border-zinc-700 bg-[#16181d] p-4 sm:p-6">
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

          <p role="alert" aria-live="polite" className={error ? "flex items-start gap-2 text-sm text-red-300" : "sr-only"}>
            {error ? (
              <>
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
              </>
            ) : null}
          </p>

          <button
            type="submit"
            disabled={enviando}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#e52228] text-base font-semibold text-white transition active:scale-[0.99] disabled:opacity-70"
          >
            {enviando ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
            {enviando ? "Ingresando…" : "Ingresar"}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-zinc-400">Acceso solo para el equipo de Redzilla.</p>
      </div>
    </main>
  );
}
