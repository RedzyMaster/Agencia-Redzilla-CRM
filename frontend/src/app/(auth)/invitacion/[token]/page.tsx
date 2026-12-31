"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/brand/brand";
import { Button } from "@/components/ui/button";
import { ElegirFoto } from "@/components/ui/elegir-foto";
import { Field, Input } from "@/components/ui/primitives";
import { authService } from "@/features/auth/api/auth.service";
import { useSession } from "@/features/auth/store/session.store";
import { CasillaTerminos, FALTA_ACEPTAR } from "@/features/legal/casilla-terminos";
import { VERSION_TERMINOS } from "@/features/legal/version";

export default function InvitationPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const setSession = useSession((s) => s.setSession);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [foto, setFoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  /** S8 · Solo al dueño se le pide aceptar. `null` mientras se averigua. */
  const [pideTerminos, setPideTerminos] = useState<boolean | null>(null);
  const [acepto, setAcepto] = useState(false);
  const [falta, setFalta] = useState(false);

  useEffect(() => {
    let vigente = true;
    authService
      .invitationPreview(token)
      .then((r) => vigente && setPideTerminos(r.pideTerminos))
      .catch((e) => {
        if (!vigente) return;
        setPideTerminos(false);
        setError((e as Error).message);
      });
    return () => {
      vigente = false;
    };
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pideTerminos && !acepto) return setFalta(true);
    setLoading(true);
    setError(null);
    try {
      const res = await authService.acceptInvitation(token, name, password, pideTerminos ? VERSION_TERMINOS : undefined, foto ?? undefined);
      setSession(res.accessToken, res.user);
      router.replace("/bandeja");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4">
        <Logo className="mb-6 h-9" />
        <h1 className="font-display text-2xl font-extrabold">Únete a tu equipo</h1>
        <p className="text-sm text-muted">Crea tu contraseña para empezar a atender clientes.</p>
        <div className="space-y-1">
          <ElegirFoto nombre={name} foto={foto} onCambio={setFoto} ocupado={loading} />
          <p className="text-[12px] text-muted">La foto es opcional. Si ya tienes cuenta en Redzy, se queda la que tenías.</p>
        </div>
        <Field label="Tu nombre">
          <Input aria-label="Tu nombre" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
        </Field>
        <Field label="Contraseña" hint="Mínimo 10 caracteres. Si ya tienes cuenta en Redzy, escribe la de siempre.">
          <Input type="password" aria-label="Contraseña" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={10} />
        </Field>
        {pideTerminos ? <CasillaTerminos checked={acepto} onChange={(e) => { setAcepto(e.target.checked); setFalta(false); }} error={falta ? FALTA_ACEPTAR : undefined} /> : null}
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <Button type="submit" variant="primary" size="lg" className="h-11 w-full" loading={loading} disabled={pideTerminos === null}>
          Crear mi cuenta
        </Button>
      </form>
    </main>
  );
}
