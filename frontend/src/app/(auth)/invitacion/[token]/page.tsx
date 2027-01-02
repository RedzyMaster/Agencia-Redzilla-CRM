"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/brand/brand";
import { Button } from "@/components/ui/button";
import { ElegirFoto } from "@/components/ui/elegir-foto";
import { Field, Input } from "@/components/ui/primitives";
import { authService } from "@/features/auth/api/auth.service";
import { BotonFacebook } from "@/features/auth/components/boton-facebook";
import { BotonGoogle } from "@/features/auth/components/boton-google";
import { CampoCodigo } from "@/features/auth/components/campo-codigo";
import { CAMPO_ACCESO } from "@/features/auth/components/acceso-marco";
import { mensajeDeError } from "@/features/auth/mensaje-de-error";
import { useAvisoDeFacebook } from "@/features/auth/use-aviso-de-facebook";
import { useAvisoDeGoogle } from "@/features/auth/use-aviso-de-google";
import { useLlaveDelEnlace } from "@/features/auth/use-llave-del-enlace";
import { useSession } from "@/features/auth/store/session.store";
import { CasillaTerminos, FALTA_ACEPTAR } from "@/features/legal/casilla-terminos";
import { VERSION_TERMINOS } from "@/features/legal/version";

export default function InvitationPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const setSession = useSession((s) => s.setSession);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [codigo, setCodigo] = useState("");
  /** Con correo en el servidor se confirma con un código; sin él, con contraseña. */
  const [conCodigo, setConCodigo] = useState(false);
  const [correo, setCorreo] = useState("");
  const [envio, setEnvio] = useState<"sin-pedir" | "enviando" | "enviado">("sin-pedir");
  const [foto, setFoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  /** S8 · Solo al dueño se le pide aceptar. `null` mientras se averigua. */
  const [pideTerminos, setPideTerminos] = useState<boolean | null>(null);
  const [acepto, setAcepto] = useState(false);
  const [falta, setFalta] = useState(false);
  const avisoDeGoogle = useAvisoDeGoogle();
  const avisoDeFacebook = useAvisoDeFacebook();
  // Quien vuelve de «Continuar con Facebook» trae su enlace después de `#`: falta confirmar el correo con el código.
  const llaveDeFacebook = useLlaveDelEnlace();
  const [sinFacebook, setSinFacebook] = useState(false);
  const facebook = llaveDeFacebook && !sinFacebook ? llaveDeFacebook : null;
  const [nombreDeFacebook, setNombreDeFacebook] = useState("");

  useEffect(() => {
    if (!llaveDeFacebook) return;
    authService
      .facebookPending(llaveDeFacebook)
      .then((r) => {
        setName((n) => n || r.name);
        setNombreDeFacebook(r.name);
      })
      .catch(() => {
        setSinFacebook(true);
        setError("No se pudo conectar Facebook. Inténtalo de nuevo o sigue con el código.");
      });
  }, [llaveDeFacebook]);

  /** El propietario acepta los términos antes de salir a Google o Facebook: a la vuelta ya no hay dónde pedírselos. */
  function antesDeSalir(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!pideTerminos) return;
    e.preventDefault();
    if (!acepto) return setFalta(true);
    const destino = e.currentTarget.href;
    authService
      .terminosDeInvitacion(token, VERSION_TERMINOS)
      .then(() => window.location.assign(destino))
      .catch((err) => setError(mensajeDeError(err)));
  }
  const origen = { invitacion: token };

  useEffect(() => {
    let vigente = true;
    authService
      .invitationPreview(token)
      .then((r) => {
        if (!vigente) return;
        setPideTerminos(r.pideTerminos);
        setConCodigo(!!r.conCodigo);
        setCorreo(r.correo ?? "");
      })
      .catch((e) => {
        if (!vigente) return;
        setPideTerminos(false);
        setError((e as Error).message);
      });
    return () => {
      vigente = false;
    };
  }, [token]);

  async function pedirCodigo() {
    // Si el reenvío falla, la casilla sigue ahí: el código que ya llegó todavía sirve.
    const antes = envio;
    setError(null);
    setEnvio("enviando");
    try {
      await authService.pedirCodigoDeInvitacion(token);
      setEnvio("enviado");
    } catch (e) {
      setError(mensajeDeError(e));
      setEnvio(antes);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pideTerminos && !acepto) return setFalta(true);
    if (conCodigo && codigo.length !== 6) return setError("Pide el código y escribe los 6 números.");
    setLoading(true);
    setError(null);
    try {
      const res = await authService.acceptInvitation(token, name, conCodigo ? { codigo, ...(facebook ? { facebook } : {}) } : { password }, pideTerminos ? VERSION_TERMINOS : undefined, foto ?? undefined);
      setSession(res.accessToken, res.user);
      router.replace("/bandeja");
    } catch (err) {
      const mensaje = mensajeDeError(err);
      setError(mensaje);
      // La conexión con Facebook ya no sirve: se vuelve a ofrecer el botón y se puede seguir sin él.
      if (facebook && mensaje.includes("Facebook")) setSinFacebook(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 py-8">
        <Logo className="mb-6 h-9" />
        <h1 className="font-display text-2xl font-extrabold">Únete a tu equipo</h1>
        <p className="text-sm text-muted">{conCodigo ? "Confirma tu correo para empezar a atender clientes." : "Crea tu contraseña para empezar a atender clientes."}</p>
        {pideTerminos ? <CasillaTerminos checked={acepto} onChange={(e) => { setAcepto(e.target.checked); setFalta(false); }} error={falta ? FALTA_ACEPTAR : undefined} /> : null}
        {pideTerminos !== null ? (
          <div className="space-y-2">
            <BotonGoogle origen={origen} onClick={antesDeSalir} />
            {/* Con Facebook la primera vez se confirma con el código: sin correo en el servidor no se ofrece. */}
            {conCodigo && !facebook ? <BotonFacebook origen={origen} onClick={antesDeSalir} /> : null}
            {avisoDeGoogle || avisoDeFacebook ? <p role="alert" className="text-sm text-danger">{avisoDeGoogle ?? avisoDeFacebook}</p> : null}
            {facebook ? <p role="status" className="text-sm font-semibold">Facebook conectado{nombreDeFacebook ? ` (${nombreDeFacebook})` : ""}. Para terminar, confirma tu correo con el código.</p> : null}
            <p className="pt-1 text-center text-[12px] text-muted">o con tu correo</p>
          </div>
        ) : null}
        <div className="space-y-1">
          <ElegirFoto nombre={name} foto={foto} onCambio={setFoto} ocupado={loading} />
          <p className="text-[12px] text-muted">La foto es opcional. Si ya tienes cuenta en Redzy, se queda la que tenías.</p>
        </div>
        <Field label="Tu nombre">
          <Input aria-label="Tu nombre" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
        </Field>
        {conCodigo ? (
          <div className="space-y-2">
            {envio === "enviado" ? (
              <Field label="Código que te enviamos" hint={`Lo enviamos a ${correo}. Vence en 10 minutos; mira en spam.`}>
                <CampoCodigo autoFocus enterKeyHint="go" value={codigo} onChange={(e) => setCodigo(e.target.value)} className={CAMPO_ACCESO} />
              </Field>
            ) : (
              <p className="text-sm text-muted">Te enviaremos un código a {correo}.</p>
            )}
            <Button type="button" variant={envio === "enviado" ? "ghost" : "secondary"} className="h-11 w-full" loading={envio === "enviando"} onClick={() => void pedirCodigo()}>
              {envio === "enviado" ? "Reenviar código" : "Enviarme el código"}
            </Button>
          </div>
        ) : (
          <Field label="Contraseña" hint="Mínimo 10 caracteres. Si ya tienes cuenta en Redzy, escribe la de siempre.">
            <Input type="password" aria-label="Contraseña" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={10} />
          </Field>
        )}
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <Button type="submit" variant="primary" size="lg" className="h-11 w-full" loading={loading} disabled={pideTerminos === null}>
          Crear mi cuenta
        </Button>
      </form>
    </main>
  );
}
