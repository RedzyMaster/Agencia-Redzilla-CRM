"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Bell, KeyRound, Laptop, Mail, MessageCircle, ShieldCheck, SunMoon } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Aviso, Card, CardHeader, Input } from "@/components/ui/primitives";
import { useSettingsMutations } from "@/features/settings/hooks/use-settings";
import { PageContainer } from "@/components/layout/page-header";
import { authService } from "@/features/auth/api/auth.service";
import { IconoGoogle } from "@/features/auth/components/canal-icons";
import { mensajeDeError } from "@/features/auth/mensaje-de-error";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import { cambiarTema } from "@/features/shell/cambiar-tema";
import { Fila, Heroe, Titulo } from "@/features/shell/components/piezas-cuenta";
import { useBarra } from "@/features/shell/store/barra.store";
import { perfilService } from "./api/perfil.service";
import { CampoWhatsapp } from "./components/campo-whatsapp";
import { formatearWhatsapp } from "./whatsapp-dueno";

const ROL: Record<string, string> = { OWNER: "Propietario", ADMIN: "Administrador", MANAGER: "Gerente", ADVISOR: "Asesor", VIEWER: "Solo lectura" };

function TuNombre({ actual }: { actual: string }) {
  const setNombre = useSession((s) => s.setNombre);
  const [nombre, setValor] = useState(actual);
  const [estado, setEstado] = useState<"listo" | "guardando" | "guardado">("listo");
  const [error, setError] = useState<string | null>(null);
  const limpio = nombre.trim();
  return (
    <form
      className="space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (limpio.length < 2) return;
        setEstado("guardando");
        setError(null);
        try {
          setNombre((await perfilService.guardarNombre(limpio)).name);
          setEstado("guardado");
        } catch (err) {
          setError(mensajeDeError(err));
          setEstado("listo");
        }
      }}
    >
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          aria-label="Tu nombre"
          value={nombre}
          maxLength={80}
          onChange={(e) => {
            setValor(e.target.value);
            setEstado("listo");
          }}
        />
        <Button type="submit" variant="secondary" className="min-h-11 shrink-0" disabled={limpio.length < 2 || limpio === actual} loading={estado === "guardando"}>
          Guardar tu nombre
        </Button>
      </div>
      {estado === "guardado" ? <p role="status" className="text-[13px] text-success">Nombre guardado.</p> : null}
      {error ? <Aviso tone="danger">{error}</Aviso> : null}
    </form>
  );
}

const sinSuscripcion = () => () => {};

/** Preferencias de este navegador: tema y sonido de los mensajes. */
function Preferencias() {
  const { resolvedTheme, setTheme } = useTheme();
  const montado = useSyncExternalStore(sinSuscripcion, () => true, () => false);
  const sonido = useBarra((s) => s.activas.notificaciones);
  const cambiar = useBarra((s) => s.cambiar);
  const oscuro = montado && resolvedTheme === "dark";
  return (
    <Card>
      <CardHeader title="En este equipo" description="Solo cambian este navegador." />
      <ul className="mt-2 divide-y divide-border pb-2">
        <Fila como="li" icono={<SunMoon />} titulo="Tema" estado="Claro u oscuro.">
          <Button type="button" variant="secondary" className="min-h-11" onClick={() => cambiarTema(setTheme, oscuro ? "light" : "dark")}>
            {oscuro ? "Oscuro" : "Claro"}
          </Button>
        </Fila>
        <Fila como="li" icono={<Bell />} titulo="Sonido de mensajes" estado="Suena cuando llega un chat.">
          <Button type="button" variant="secondary" className="min-h-11" aria-pressed={montado && sonido} onClick={() => cambiar("notificaciones", !sonido)}>
            {!montado || sonido ? "Activado" : "Apagado"}
          </Button>
        </Fila>
      </ul>
    </Card>
  );
}

function NombreDelNegocio({ actual }: { actual: string }) {
  const { updateAccount } = useSettingsMutations();
  const [nombre, setNombre] = useState(actual);
  return (
    <form
      className="flex flex-col gap-2 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (nombre.trim().length >= 2) updateAccount.mutate({ name: nombre.trim() });
      }}
    >
      <Input aria-label="Nombre del negocio" value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} />
      <Button type="submit" variant="secondary" className="min-h-11 shrink-0" disabled={nombre.trim().length < 2} loading={updateAccount.isPending}>
        Guardar nombre
      </Button>
    </form>
  );
}

/** Perfil de la persona: quién es, sus datos, con qué entra y sus preferencias. */
export function PerfilPage() {
  const user = useSession((s) => s.user);
  const cuenta = useActiveAccount();
  const [estado, setEstado] = useState<"listo" | "enviando" | "enviado">("listo");
  const [error, setError] = useState<string | null>(null);
  const [sesiones, setSesiones] = useState<{ estado: "listo" | "cerrando" | "cerradas"; error?: string }>({ estado: "listo" });

  if (!user) return null;

  // La contraseña se crea o cambia con el enlace que llega al correo: así una sesión abierta que alguien se llevó no puede fijar una.
  const enviarEnlace = async () => {
    setEstado("enviando");
    setError(null);
    try {
      await authService.forgotPassword(user.email);
      setEstado("enviado");
    } catch (e) {
      setError(mensajeDeError(e));
      setEstado("listo");
    }
  };

  const cerrarOtras = async () => {
    setSesiones({ estado: "cerrando" });
    try {
      await perfilService.cerrarOtrasSesiones();
      setSesiones({ estado: "cerradas" });
    } catch (e) {
      setSesiones({ estado: "listo", error: mensajeDeError(e) });
    }
  };

  const verbo = user.tienePassword ? "Cambiar contraseña" : "Crear contraseña";
  const esDueno = cuenta?.role === "OWNER";
  const falta = esDueno && !user.whatsapp ? "tu WhatsApp para avisos" : !user.conGoogle && !user.tienePassword ? "una forma de entrar" : null;
  return (
    <PageContainer className="max-w-4xl space-y-4">
      <Titulo sobre="Tu cuenta" titulo="Perfil" />
      <Heroe
        imagen="/redzy/saluda.webp"
        accion={
          falta === "tu WhatsApp para avisos" ? (
            <Button asChild variant="secondary" className="min-h-11 w-full">
              <a href="#whatsapp-avisos">Completar</a>
            </Button>
          ) : null
        }
      >
        <p className="text-xl font-bold break-words">
          {user.name}
          {cuenta?.role ? <span className="font-medium text-white/80"> · {ROL[cuenta.role] ?? cuenta.role}</span> : null}
        </p>
        <p className="text-[13px] break-all text-white/80">{cuenta ? `${cuenta.name} · ` : ""}{user.email}</p>
        <p className="mt-2 text-[13px] text-white/80">{falta ? `Te falta ${falta}.` : "Tu perfil está completo."}</p>
      </Heroe>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
        <Card>
          <CardHeader title="Tus datos" />
          <div className="space-y-4 px-5 pt-3 pb-5 text-sm">
            <div className="space-y-1">
              <p className="text-[13px] text-muted">Tu nombre</p>
              <TuNombre actual={user.name} />
            </div>
            {cuenta ? (
              <div className="space-y-1">
                <p className="text-[13px] text-muted">Negocio</p>
                {/* R1 · En el Básico no está «Cuenta y marca»: el nombre se cambia aquí. */}
                {cuenta.basico && (cuenta.role === "OWNER" || cuenta.role === "ADMIN") ? (
                  <NombreDelNegocio key={cuenta.name} actual={cuenta.name} />
                ) : (
                  <p className="font-medium break-words">{cuenta.name}</p>
                )}
                {cuenta.basico ? null : (
                  <p className="text-[13px] text-muted">
                    Para cambiar el nombre del negocio, ve a{" "}
                    <Link href="/ajustes" className="inline-flex min-h-11 items-center font-semibold text-brand underline-offset-2 hover:underline md:min-h-0">
                      Ajustes
                    </Link>
                    .
                  </p>
                )}
              </div>
            ) : null}
            <div>
              <p className="text-[13px] text-muted">Correo (con el que entras)</p>
              <p className="font-medium break-all">{user.email}</p>
            </div>
          </div>
        </Card>
        {esDueno ? <Preferencias /> : null}
        </div>

        <div className="space-y-4">
          {esDueno ? (
            <Card id="whatsapp-avisos" className="scroll-mt-4">
              <CardHeader title="WhatsApp para avisos" description="El número al que te avisamos del cobro de tu plan." />
              <div className="space-y-3 px-5 pt-3 pb-5">
                <p className="flex flex-wrap items-center gap-2 text-sm" data-testid="whatsapp-estado">
                  <MessageCircle className="size-4 shrink-0 text-muted" />
                  {user.whatsapp ? <span className="font-medium break-words">{formatearWhatsapp(user.whatsapp)}</span> : <span className="font-medium text-warning">Pendiente: aún no dejas tu WhatsApp.</span>}
                </p>
                <CampoWhatsapp key={user.whatsapp ?? "sin-numero"} textoBoton={user.whatsapp ? "Cambiar WhatsApp" : "Guardar WhatsApp"} />
              </div>
            </Card>
          ) : (
            <Preferencias />
          )}
        </div>
      </div>

      <Card>
        <CardHeader title="Seguridad" description="Con qué puedes entrar a tu cuenta." />
        <ul className="mt-2 divide-y divide-border pb-2">
          <Fila como="li" icono={<IconoGoogle className="size-5" />} titulo="Google" estado={user.conGoogle ? "Entras con tu cuenta de Google." : "No usas Google para entrar."} />
          <Fila
            como="li"
            icono={<KeyRound />}
            titulo="Contraseña"
            estado={user.tienePassword ? "Tienes una contraseña." : "Todavía no tienes contraseña. Es opcional: puedes seguir entrando solo con Google."}
          >
            <Button type="button" variant="secondary" className="min-h-11 w-full sm:w-auto" loading={estado === "enviando"} disabled={estado === "enviado"} onClick={enviarEnlace}>
              <Mail className="size-4" /> {verbo}
            </Button>
          </Fila>
          <Fila como="li" icono={<Laptop />} titulo="Otros dispositivos" estado="¿Entraste en un computador ajeno? Ciérralo desde aquí.">
            <Button type="button" variant="secondary" className="min-h-11 w-full sm:w-auto" loading={sesiones.estado === "cerrando"} disabled={sesiones.estado === "cerradas"} onClick={cerrarOtras}>
              Cerrar las demás sesiones
            </Button>
          </Fila>
        </ul>
        <div className="space-y-2 px-5 pb-5">
          {sesiones.estado === "cerradas" ? <Aviso tone="info">Listo. Los demás dispositivos se salen en unos minutos; aquí sigues dentro.</Aviso> : null}
          {sesiones.error ? <Aviso tone="danger">{sesiones.error}</Aviso> : null}
          {estado === "enviado" ? (
            <Aviso tone="info">
              <ShieldCheck className="mr-1 inline size-4" /> Te enviamos un enlace a <strong className="break-all">{user.email}</strong>. Sirve una sola vez y vence en 1 hora. Revisa también el spam.
            </Aviso>
          ) : (
            <p className="text-[13px] text-muted">Te enviamos un enlace a tu correo para {user.tienePassword ? "cambiar la contraseña" : "crear la contraseña"}.</p>
          )}
          {error ? <Aviso tone="danger">{error}</Aviso> : null}
        </div>
      </Card>
    </PageContainer>
  );
}
