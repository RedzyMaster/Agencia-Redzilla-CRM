"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ENTRADA_ESCALA_KEY, marcarEntradaSinChat } from "@/features/shell/entrada";
import { aplicarModoCompacto } from "@/features/shell/modo-compacto";
import { useBarra } from "@/features/shell/store/barra.store";
import { colapsarSeccionesDeFiltros } from "@/features/inbox/components/panel-de-filtros-base";
import { Check, Eye, EyeOff, Loader2, Lock, Mail, TriangleAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/primitives";
import { inboxService } from "@/features/inbox/api/inbox.service";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { authService } from "../api/auth.service";
import { useBotonALaVista } from "../teclado";
import { mensajeDeError } from "../mensaje-de-error";
import { destinoDeEntrada } from "../google";
import { destinoConPasos } from "../destino-con-pasos";
import { useAvisoDeGoogle } from "../use-aviso-de-google";
import { useAvisoDeFacebook } from "../use-aviso-de-facebook";
import { BotonGoogle } from "./boton-google";
import { CampoCodigo } from "./campo-codigo";
import { BotonFacebook } from "./boton-facebook";
import { useSession } from "../store/session.store";

const correo = z.string().email("Escribe un correo válido");
/** Cada paso del ingreso exige solo lo que muestra. */
const ESQUEMAS = {
  correo: z.object({ email: correo, password: z.string(), codigo: z.string() }),
  codigo: z.object({ email: correo, password: z.string(), codigo: z.string().regex(/^\d{6}$/, "Escribe los 6 números") }),
  clave: z.object({ email: correo, password: z.string().min(1, "Escribe tu contraseña"), codigo: z.string() }),
};
type Values = z.infer<typeof ESQUEMAS.correo>;

const DEMO_USERS = [
  { email: "gerente@redzilla.co", label: "Gerente" },
  { email: "asesor1@redzilla.co", label: "Asesor" },
  { email: "operador@redzy.app", label: "Operador" },
];

/** J1 · El acceso «Correo» (entrar con un enlace) queda oculto en el plan Básico: todavía no envía nada. */
const ACCESO_CON_ENLACE: boolean = false;

/** La llave del pedido sobrevive a recargar o a «Usar otro correo»: si ya no se puede enviar otro, el código recibido sigue sirviendo. */
const LLAVE = "redzy.solicitud:";
const llaveGuardada = (email: string) => {
  try {
    return window.sessionStorage.getItem(LLAVE + email.trim().toLowerCase()) ?? undefined;
  } catch {
    return undefined;
  }
};
async function pedirConLlave(email: string) {
  const { solicitud } = await authService.pedirCodigo(email, llaveGuardada(email));
  try {
    window.sessionStorage.setItem(LLAVE + email.trim().toLowerCase(), solicitud);
  } catch {
    /* sin almacenamiento: vale mientras no se recargue */
  }
  return solicitud;
}

/** Amplía la zona táctil a 44 px sin cambiar cómo se ve. */
const TOQUE = "relative after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2";

/** [13] Al enfocar un campo se ilumina su borde y se pintan de rojo su etiqueta y su ícono. */
const CAMPO = "group/campo login-chat [&_label]:transition-colors [&_label]:font-semibold [&_label]:text-zinc-700 group-focus-within/campo:[&_label]:text-[color:var(--acento)]";
const ENTRADA = "h-11 rounded-xl border-border-input bg-white text-zinc-800 placeholder:text-zinc-400 focus:border-(--acento) focus:ring-(--acento)/15";
const ICONO = "pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted transition-colors group-focus-within/campo:text-(--acento)";

const SECUNDARIO = "inline-flex min-h-9 items-center px-1 text-xs font-medium text-zinc-500 underline-offset-2 hover:text-(--acento) hover:underline max-sm:min-h-11";

export function LoginForm() {
  const router = useRouter();
  const setSession = useSession((s) => s.setSession);
  const [error, setError] = useState<string | null>(null);
  const [verClave, setVerClave] = useState(false);
  const [ok, setOk] = useState(false); // [12] botón en estado de éxito
  const [sacude, setSacude] = useState(false); // [14] sacudida del formulario
  const [mayus, setMayus] = useState(false); // [B-20] mayúsculas activadas
  const [animClave, setAnimClave] = useState(false); // [B-18] efecto al mostrar/ocultar la contraseña
  const [recuperar, setRecuperar] = useState(false); // [E-3] ventana «¿Olvidaste tu contraseña?»
  const [enlace, setEnlace] = useState(false); // [O-1] ventana «Entra con un enlace»
  const [correoEnl, setCorreoEnl] = useState("");
  const [msgEnl, setMsgEnl] = useState<string | null>(null);
  const [correoRec, setCorreoRec] = useState("");
  const [msgRec, setMsgRec] = useState<string | null>(null);
  const [enviandoRec, setEnviandoRec] = useState(false);
  const avisoGoogle = useAvisoDeGoogle(); // A8 · si Google devolvió un problema (negó el permiso, falló…)
  const avisoFacebook = useAvisoDeFacebook(); // A9 · lo mismo con Facebook
  /** La contraseña solo aparece si el servidor la tiene encendida (o no puede enviar correos). */
  const [conClave, setConClave] = useState(false);
  const [hayCodigo, setHayCodigo] = useState(true);
  const [hayClave, setHayClave] = useState(false);
  /** La llave del pedido: el código solo sirve junto con ella. */
  const solicitud = useRef<string | undefined>(undefined);
  const [pedido, setPedido] = useState(false); // ya se envió el código
  const [reenvio, setReenvio] = useState<"listo" | "enviando" | "hecho">("listo");
  const paso = conClave ? "clave" : pedido ? "codigo" : "correo";
  const form = useForm<Values>({ resolver: zodResolver(ESQUEMAS[paso]), defaultValues: { email: "", password: "", codigo: "" } });
  const formulario = useRef<HTMLFormElement>(null);
  useBotonALaVista(formulario);

  useEffect(
    () => () => {
      document.body.removeAttribute("data-login-error");
      document.body.removeAttribute("data-login-exito");
      document.body.removeAttribute("data-login-saliendo");
    },
    [],
  );

  useEffect(() => {
    let vigente = true;
    // Si no se puede preguntar, se queda solo el código: pedirlo dirá qué pasa.
    authService
      .codigoDisponible()
      .then((r) => {
        if (!vigente) return;
        setHayClave(r.clave);
        if (r.disponible) return;
        setHayCodigo(false);
        setConClave(true);
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, []);

  const cambiarDePaso = (cambios: { conClave?: boolean }) => {
    setError(null);
    setPedido(false);
    setReenvio("listo");
    form.setValue("codigo", "");
    form.clearErrors();
    if (cambios.conClave !== undefined) setConClave(cambios.conClave);
  };

  const reenviarCodigo = async () => {
    setError(null);
    setReenvio("enviando");
    try {
      solicitud.current = await pedirConLlave(form.getValues("email"));
      setReenvio("hecho");
    } catch (e) {
      setError(mensajeDeError(e));
      setReenvio("listo");
    }
  };

  /** [B-4] Marca de «error»: el panel muestra «¡Ups!» y el personaje sacude la cabeza unos segundos. */
  const marcarError = () => {
    document.body.setAttribute("data-login-error", "1");
    setTimeout(() => document.body.removeAttribute("data-login-error"), 2800);
  };

  const sacudir = () => {
    setSacude(true);
    setTimeout(() => setSacude(false), 500);
  };

  const onSubmit = form.handleSubmit(
    async (values) => {
      setError(null);
      try {
        if (paso === "correo") {
          solicitud.current = await pedirConLlave(values.email);
          setPedido(true);
          return;
        }
        const res = paso === "clave" ? await authService.login(values.email, values.password) : await authService.entrarConCodigo(values.email, values.codigo, solicitud.current ?? "");
        setOk(true);
        // Todo lo que tarda se adelanta mientras corren las animaciones (unos 2,6 s), para que al abrirse las puertas la Bandeja ya esté lista:
        // la sesión se guarda ya, la sección se precarga (en desarrollo, pidiéndola para que se compile) y se piden los chats sin responder.
        // X1 · Los conteos de la Bandeja solo se piden si hay una cuenta propia: las ajenas del operador piden motivo.
        const tieneCuentas = res.user.accounts.some((a) => !a.porOperador);
        // Quien no tiene ninguna cuenta ni es del equipo de la plataforma no tiene a dónde entrar: antes caía en el panel de empresas.
        const destino = destinoDeEntrada(res.user);
        if (!destino) {
          void authService.logout().catch(() => undefined);
          throw new Error("Tu usuario todavía no tiene ninguna cuenta activa. Pide a quien te invitó que te la active.");
        }
        setSession(res.accessToken, res.user);
        // U10: quien tiene primeros pasos por hacer entra al Resumen. Se pregunta ya, mientras corren las animaciones.
        const destinoFinal = destinoConPasos(res.user);
        router.prefetch(destino);
        router.prefetch("/inicio");
        if (process.env.NODE_ENV === "development") void fetch(destino).catch(() => null);
        const conteo = tieneCuentas ? inboxService.counts().catch(() => null) : Promise.resolve(null);
        // [H-6] El dinosaurio celebra un momento; [K-2] luego la tarjeta se abre como puerta doble y se entra al sistema.
        document.body.setAttribute("data-login-exito", "1");
        await new Promise((r) => setTimeout(r, 1700));
        document.body.setAttribute("data-login-saliendo", "1");
        // Las puertas tardan 500 ms: la Bandeja se pide a mitad de camino y aparece (desenfocada) justo cuando ya casi están abiertas.
        await new Promise((r) => setTimeout(r, 250));
        try {
          window.sessionStorage.setItem(ENTRADA_ESCALA_KEY, "1");
        } catch {
          /* almacenamiento no disponible: se entra sin el efecto */
        }
        marcarEntradaSinChat();
        // «Compactar» y «Ayuda» entran siempre apagadas al iniciar sesión.
        aplicarModoCompacto(false);
        useBarra.getState().cambiar("ayuda", false);
        // Las secciones de la columna de filtros (Asesores, Asignación, Etiquetas…) también entran recogidas.
        colapsarSeccionesDeFiltros();
        // Se entra de inmediato; la bienvenida sale cuando llega el dato (o, si tarda, sin cifra), sin hacer esperar a nadie.
        // En el primer ingreso saluda Redzy con la ventana de bienvenida (C1): este aviso se queda para los demás ingresos.
        if (res.user.bienvenidaVista)
        void Promise.race([conteo, new Promise<null>((r) => setTimeout(() => r(null), 1500))]).then((c) => {
          const pendientes = c?.unanswered ?? c?.unread;
          toast(`¡Hola, ${res.user.name.split(" ")[0]}!`, {
            className: "toast-bienvenida",
            description: typeof pendientes === "number" ? (pendientes > 0 ? `Tienes ${pendientes} ${pendientes === 1 ? "chat" : "chats"} sin responder.` : "Estás al día: no tienes chats sin responder.") : "Qué bueno verte de nuevo.",
          });
        });
        router.replace((await destinoFinal) ?? destino);
      } catch (e) {
        // Si el servidor no responde (error 5xx) se avisa con claridad, en vez del mensaje genérico.
        // El límite de intentos y la falta de conexión llegan en inglés: se traducen. Lo que escribe esta pantalla se deja igual.
        // En el ingreso cualquier 5xx es «no responde», también un 503 de mantenimiento, que llega en inglés.
        const caido = e instanceof ApiError && e.status >= 500;
        setError(caido ? "No pudimos conectar con el servidor. Intenta de nuevo en un momento." : e instanceof ApiError || e instanceof TypeError ? mensajeDeError(e) : (e as Error).message);
        sacudir();
        marcarError();
      }
    },
    () => {
      sacudir();
      marcarError();
    },
  );

  const enviando = form.formState.isSubmitting;

  const enviarEnlace = () => {
    if (!z.string().email().safeParse(correoEnl).success) {
      setMsgEnl("Escribe un correo válido.");
      return;
    }
    // Todavía no existe el envío de correos en el sistema: se dice con claridad en vez de simular que se envió.
    setMsgEnl("Todavía no podemos enviar el enlace por correo. Mientras tanto, ingresa con tu contraseña.");
  };

  const enviarRecuperacion = async () => {
    if (!z.string().email().safeParse(correoRec.trim()).success) {
      setMsgRec("Escribe un correo válido.");
      return;
    }
    setEnviandoRec(true);
    setMsgRec(null);
    try {
      await authService.forgotPassword(correoRec.trim());
      setMsgRec("Si ese correo tiene cuenta, te enviamos un enlace. Revisa también la carpeta de spam.");
    } catch (e) {
      setMsgRec(mensajeDeError(e));
    } finally {
      setEnviandoRec(false);
    }
  };

  return (
    <>
    <form ref={formulario} onSubmit={onSubmit} className={cn("space-y-2 text-left", sacude && "login-sacude-form")} noValidate>
      <div className={CAMPO} style={{ animationDelay: "240ms" }}>
        <Field label="Correo">
          <div className="relative">
            <Mail className={ICONO} strokeWidth={1.75} />
            <Input type="email" autoComplete="email" placeholder="Correo de Acceso" autoFocus readOnly={paso === "codigo"} className={cn(ENTRADA, "pl-10 read-only:bg-zinc-50 read-only:text-zinc-500")} {...form.register("email")} />
          </div>
          {/* [M-4] El renglón del error siempre ocupa su lugar: así nada se mueve cuando aparece o se quita */}
          <p className="mt-1 h-4 text-xs leading-4 text-danger">{form.formState.errors.email?.message}</p>
        </Field>
      </div>
      {paso === "codigo" ? (
        <div className={CAMPO}>
          <Field label="Código que te enviamos">
            <CampoCodigo autoFocus enterKeyHint="go" className={ENTRADA} {...form.register("codigo")} />
            <p className={cn("mt-1 min-h-4 text-xs leading-4", form.formState.errors.codigo ? "text-danger" : "text-zinc-500")}>
              {form.formState.errors.codigo?.message ?? (reenvio === "hecho" ? "Te enviamos otro. Vale el más reciente." : "Si tu correo tiene cuenta, llega en un momento. Mira en spam.")}
            </p>
          </Field>
        </div>
      ) : null}
      {conClave ? (
      <div className={CAMPO} style={{ animationDelay: "320ms" }}>
        <Field label="Contraseña">
          <div className="relative">
            <Lock className={ICONO} strokeWidth={1.75} />
            <Input type={verClave ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="Tu contraseña" className={cn(ENTRADA, "pr-10 pl-10 [&::-ms-reveal]:hidden", animClave && "login-clave-cambia")}
              onKeyUp={(e) => setMayus(e.getModifierState("CapsLock"))}
              {...form.register("password", { onBlur: () => setMayus(false) })}
            />
            <button
              type="button"
              onClick={() => {
                setVerClave((v) => !v);
                setAnimClave(true);
                setTimeout(() => setAnimClave(false), 400);
              }}
              aria-label={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
              aria-pressed={verClave}
              className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted max-md:after:absolute max-md:after:top-1/2 max-md:after:left-1/2 max-md:after:size-11 max-md:after:-translate-x-1/2 max-md:after:-translate-y-1/2 transition hover:bg-surface-2 hover:text-foreground"
            >
              {verClave ? <EyeOff className="size-4" strokeWidth={1.75} /> : <Eye className="size-4" strokeWidth={1.75} />}
            </button>
          </div>
          <p className={cn("mt-1 flex h-4 items-center gap-1.5 text-xs leading-4", form.formState.errors.password ? "text-danger" : "login-aviso font-medium text-amber-600")}>
            {form.formState.errors.password?.message ??
              (mayus ? (
                <>
                  <TriangleAlert className="size-3.5" strokeWidth={2} /> Tienes las mayúsculas activadas
                </>
              ) : null)}
          </p>
        </Field>
      </div>
      ) : null}
      {/* [E-3] Enlace de recuperación · [M-4] el mensaje de error comparte este renglón, que no cambia de alto */}
      <div className="flex min-h-9 items-start justify-between gap-3">
        <div className="min-w-0 flex-1 text-left">
          {error ? (
            <p role="alert" className="rounded-md bg-danger/10 px-2 py-1 text-[11px] leading-3.5 text-danger">
              {error}
            </p>
          ) : null}
        </div>
        {conClave ? (
          <button
            type="button"
            onClick={() => {
              setCorreoRec(form.getValues("email"));
              setMsgRec(null);
              setRecuperar(true);
            }}
            className={cn("shrink-0 pt-1 text-xs font-medium text-zinc-500 underline-offset-2 hover:text-(--acento) hover:underline", TOQUE)}
          >
            ¿Olvidaste tu contraseña?
          </button>
        ) : paso === "codigo" ? (
          <button type="button" disabled={reenvio === "enviando"} onClick={() => void reenviarCodigo()} className={cn("shrink-0 pt-1 text-xs font-medium text-zinc-500 underline-offset-2 hover:text-(--acento) hover:underline disabled:opacity-50", TOQUE)}>
            Reenviar código
          </button>
        ) : null}
      </div>
      <div className="login-chat" style={{ animationDelay: "400ms" }}>
        {/* [12] Botón con estados: Ingresar → girando → éxito */}
        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={enviando || ok}
          className={cn("h-11 w-full rounded-xl bg-(--acento) text-base shadow-none transition-colors hover:bg-black hover:brightness-100 disabled:opacity-100", ok && "bg-[#16a34a] hover:bg-[#16a34a]")}
        >
          {ok ? (
            <>
              <Check className="size-5 animate-pop" strokeWidth={2.5} /> ¡Listo!
            </>
          ) : enviando ? (
            <>
              <Loader2 className="size-5 animate-spin" /> {paso === "correo" ? "Enviando…" : "Ingresando…"}
            </>
          ) : paso === "correo" ? (
            "Enviarme el código"
          ) : (
            "Ingresar"
          )}
        </Button>
        {hayCodigo && (hayClave || paso === "codigo") ? (
          <div className="flex flex-wrap justify-center gap-x-4">
            {paso === "codigo" ? (
              <button type="button" onClick={() => cambiarDePaso({})} className={SECUNDARIO}>
                Usar otro correo
              </button>
            ) : null}
            {hayClave ? (
              <button type="button" onClick={() => cambiarDePaso({ conClave: !conClave })} className={SECUNDARIO}>
                {conClave ? "Entrar con un código al correo" : "Entrar con contraseña"}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {/* [C-5] Otros accesos */}
      <div className="login-chat" style={{ animationDelay: "440ms" }}>
        <div className="mb-3 flex items-center gap-3 text-xs text-zinc-500">
          <span className="h-px flex-1 bg-zinc-200" /> <span className="login-aviso max-w-[16rem] text-center">o ingresa con</span> <span className="h-px flex-1 bg-zinc-200" />
        </div>
        {/* A8 · Google ya entra de verdad: es un enlace que abre el selector de cuentas de Google */}
        {/* Web: los accesos en una sola línea · celular: uno debajo del otro, como antes */}
        <div className={cn("grid grid-cols-1 gap-2", ACCESO_CON_ENLACE ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
        <BotonGoogle origen="login" compacto />
        {/* A9 · Facebook entra de verdad: otro enlace, a su pantalla de permiso */}
        <BotonFacebook origen="login" compacto />
          {/* [O-1] Acceso con enlace por correo */}
          {ACCESO_CON_ENLACE ? <button
            type="button"
            onClick={() => {
              setCorreoEnl(form.getValues("email"));
              setMsgEnl(null);
              setEnlace(true);
            }}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white text-[13px] font-semibold text-zinc-700 transition hover:border-(--acento) hover:text-(--acento)"
          >
            <Mail className="size-5" strokeWidth={1.75} /> Correo
          </button> : null}
        </div>
        {avisoGoogle ?? avisoFacebook ? (
          <p role="alert" className="mt-2 rounded-md bg-danger/10 px-2 py-1.5 text-xs leading-4 break-words text-danger">
            {avisoGoogle ?? avisoFacebook}
          </p>
        ) : null}
      </div>
      <p className="login-chat flex flex-wrap items-center justify-center gap-x-1 text-sm text-zinc-600" style={{ animationDelay: "480ms" }}>
        ¿No tienes cuenta?
        <Link href="/registro" className="inline-flex min-h-11 items-center px-1 font-bold text-(--acento) underline-offset-2 hover:underline sm:min-h-8">
          Crear cuenta
        </Link>
      </p>
      {process.env.NODE_ENV !== "production" && hayClave ? (
        <div data-solo-desarrollo className="login-chat rounded-xl border border-dashed border-zinc-300 p-2.5" style={{ animationDelay: "520ms" }}>
          <p className="text-center text-xs text-zinc-500">Demo · contraseña <code className="font-mono">Redzy2026!</code></p>
          <div className="mt-2 flex flex-wrap justify-center gap-1.5">
            {DEMO_USERS.map((u) => (
              <button
                type="button"
                key={u.email}
                className="rounded-md bg-zinc-100 px-2 py-1 text-xs text-zinc-700 hover:bg-zinc-200"
                onClick={() => {
                  cambiarDePaso({ conClave: true });
                  form.setValue("email", u.email);
                  form.setValue("password", "Redzy2026!");
                }}
              >
                {u.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </form>

      {/* [E-3] Ventana que se desliza desde abajo */}
      <div aria-hidden={!recuperar && !enlace} className={cn("absolute inset-0 z-30 bg-black/35 max-sm:fixed transition-opacity duration-300", recuperar || enlace ? "opacity-100" : "pointer-events-none opacity-0")} onClick={() => { setRecuperar(false); setEnlace(false); }} />
      <div
        role="dialog"
        aria-label="Recuperar contraseña"
        aria-hidden={!recuperar}
        // J1 · En el celular la ventana sale desde el borde de la pantalla: al final de la tarjeta quedaba fuera de la vista.
        className={cn("absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-white p-6 text-left shadow-[0_-24px_60px_-24px_rgba(0,0,0,0.45)] transition-[transform,visibility] duration-300 ease-out max-sm:fixed max-sm:max-h-dvh max-sm:overflow-y-auto", recuperar ? "translate-y-0" : "invisible pointer-events-none translate-y-full")}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-display text-lg font-extrabold text-[#17171a]">Recupera tu acceso</p>
            <p className="mt-1 text-sm text-zinc-600">Escribe tu correo y te ayudamos a volver a entrar.</p>
          </div>
          <button type="button" onClick={() => setRecuperar(false)} aria-label="Cerrar" tabIndex={recuperar ? 0 : -1} className={cn("grid size-8 place-items-center rounded-md text-zinc-500 hover:bg-zinc-100", TOQUE)}>
            <X className="size-4" />
          </button>
        </div>
        <Input type="email" inputMode="email" autoComplete="email" aria-label="Correo de tu cuenta" enterKeyHint="send" placeholder="Correo de Acceso" value={correoRec} onChange={(e) => setCorreoRec(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void enviarRecuperacion(); }} className={cn(ENTRADA, "mt-4")} tabIndex={recuperar ? 0 : -1} />
        {msgRec ? <p role="status" className="login-aviso mt-2 text-xs text-zinc-600">{msgRec}</p> : null}
        <Button type="button" variant="primary" size="lg" loading={enviandoRec} onClick={() => void enviarRecuperacion()} tabIndex={recuperar ? 0 : -1} className="mt-4 h-11 w-full rounded-xl bg-(--acento) text-base shadow-none hover:bg-black hover:brightness-100">
          Enviar instrucciones
        </Button>
      </div>

      {/* [O-1] Ventana «Entra con un enlace» */}
      {ACCESO_CON_ENLACE ? <div
        role="dialog"
        aria-label="Entrar con enlace"
        aria-hidden={!enlace}
        className={cn("absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-white p-6 text-left shadow-[0_-24px_60px_-24px_rgba(0,0,0,0.45)] transition-[transform,visibility] duration-300 ease-out", enlace ? "translate-y-0" : "invisible pointer-events-none translate-y-full")}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-display text-lg font-extrabold text-[#17171a]">Entra sin contraseña</p>
            <p className="mt-1 text-sm text-zinc-600">Escribe tu correo y te enviamos un enlace para entrar con un solo clic.</p>
          </div>
          <button type="button" onClick={() => setEnlace(false)} aria-label="Cerrar" className="grid size-8 place-items-center rounded-md text-zinc-500 hover:bg-zinc-100">
            <X className="size-4" />
          </button>
        </div>
        <Input type="email" placeholder="Correo de Acceso" value={correoEnl} onChange={(e) => setCorreoEnl(e.target.value)} className={cn(ENTRADA, "mt-4")} tabIndex={enlace ? 0 : -1} />
        {msgEnl ? <p role="status" className="login-aviso mt-2 text-xs text-zinc-600">{msgEnl}</p> : null}
        <Button type="button" variant="primary" size="lg" onClick={enviarEnlace} tabIndex={enlace ? 0 : -1} className="mt-4 h-11 w-full rounded-xl bg-(--acento) text-base shadow-none hover:bg-black hover:brightness-100">
          Enviarme el enlace
        </Button>
      </div> : null}
    </>
  );
}
