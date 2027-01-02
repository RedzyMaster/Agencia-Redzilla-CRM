"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Bell, Check, Circle, KeyRound, ListChecks, Laptop, Mail, MessageCircle, ShieldCheck, SlidersHorizontal, Smartphone, SunMoon, UserRound } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { ElegirFoto } from "@/components/ui/elegir-foto";
import { Aviso, Card, Input } from "@/components/ui/primitives";
import { PushSettingsBody } from "@/features/push";
import { useSettingsMutations } from "@/features/settings/hooks/use-settings";
import { PageContainer } from "@/components/layout/page-header";
import { authService } from "@/features/auth/api/auth.service";
import { IconoGoogle } from "@/features/auth/components/canal-icons";
import { mensajeDeError } from "@/features/auth/mensaje-de-error";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import { cambiarTema } from "@/features/shell/cambiar-tema";
import { BOTON_DEL_HEROE, Encabezado, EnEncabezado } from "@/features/shell/components/encabezado";
import { Cabecera, PestanasDeCuenta, Fila } from "@/features/shell/components/piezas-cuenta";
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

function TuFoto({ nombre, actual }: { nombre: string; actual: string | null }) {
  const setFoto = useSession((s) => s.setFoto);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <ElegirFoto
        nombre={nombre}
        foto={actual}
        ocupado={guardando}
        onCambio={async (foto) => {
          setGuardando(true);
          setError(null);
          try {
            setFoto((await perfilService.guardarFoto(foto)).avatarUrl);
          } catch (err) {
            setError(mensajeDeError(err));
          }
          setGuardando(false);
        }}
      />
      {error ? <Aviso tone="danger">{error}</Aviso> : null}
    </div>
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
      <Cabecera icono={<SlidersHorizontal />} titulo="En este equipo" detalle="Solo cambian este navegador." />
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

/** Una forma de entrar o de cuidar la cuenta: icono, estado, explicación y su botón. */
function Acceso({ icono, titulo, sello, listo, texto, children }: { icono: React.ReactNode; titulo: string; sello?: string; listo?: boolean; texto: string; children?: React.ReactNode }) {
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand [&_svg]:size-5">{icono}</span>
        {sello ? <span className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-bold ${listo ? "bg-success/15 text-success" : "bg-warning/15 text-foreground"}`}>{listo ? <Check className="size-3" aria-hidden /> : null}{sello}</span> : null}
      </div>
      <div className="flex-1">
        <p className="text-sm font-bold">{titulo}</p>
        <p className="text-[13px] break-words text-muted">{texto}</p>
      </div>
      {children}
    </li>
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
  // Con el código al correo, tener correo ya es tener cómo entrar.
  const conAcceso = Boolean(user.email);
  // Qué tan completo está el perfil: nombre, correo, una forma de entrar y, para quien es dueño, el WhatsApp de avisos.
  const pasos = [Boolean(user.name), Boolean(user.email), Boolean(conAcceso), ...(esDueno ? [Boolean(user.whatsapp)] : [])];
  const porcentaje = Math.round((pasos.filter(Boolean).length / pasos.length) * 100);
  const lista = [
    { nombre: "Nombre", listo: Boolean(user.name), ir: "#tus-datos" },
    { nombre: "Correo", listo: Boolean(user.email), ir: "#tus-datos" },
    { nombre: "Forma de entrar", listo: Boolean(conAcceso), ir: "#seguridad" },
    ...(esDueno ? [{ nombre: "WhatsApp para avisos", listo: Boolean(user.whatsapp), ir: "#whatsapp-avisos" }] : []),
  ];
  const falta = esDueno && !user.whatsapp ? "tu WhatsApp para avisos" : !conAcceso ? "una forma de entrar" : null;
  return (
    <PageContainer className="space-y-4">
      <Encabezado seccion="Perfil" titulo="Hola," resalte={user.name.split(" ")[0]} />
      <PestanasDeCuenta />
      <EnEncabezado
        imagen="/redzy/saluda.webp"
        accion={
          falta ? (
            <Button asChild variant="primary" className={BOTON_DEL_HEROE}>
              <a href={falta === "tu WhatsApp para avisos" ? "#whatsapp-avisos" : "#seguridad"}>Completar</a>
            </Button>
          ) : null
        }
      >
        <p className="text-2xl font-bold break-words">
          {user.name}
          {cuenta?.role ? <span className="font-medium text-white/80"> · {ROL[cuenta.role] ?? cuenta.role}</span> : null}
        </p>
        <p className="text-[13px] break-all text-white/80">{cuenta ? `${cuenta.name} · ` : ""}{user.email}</p>
        <p className="mt-3 text-[13px] text-white/90">
          Tu perfil está al {porcentaje} %. {falta ? `Te falta ${falta}.` : "Todo listo."}
        </p>
        <div role="progressbar" aria-label="Perfil completado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje} className="mt-1.5 h-2.5 max-w-xl overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-white" style={{ width: `${porcentaje}%` }} />
        </div>
      </EnEncabezado>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
        <Card id="tus-datos" className="scroll-mt-4">
          <Cabecera icono={<UserRound />} titulo="Tus datos" detalle="Cómo te ven en tu equipo." />
          <div className="space-y-4 px-5 pt-4 pb-5 text-sm">
            <TuFoto nombre={user.name} actual={user.avatarUrl} />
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
          <Card id="avisos-celular" className="scroll-mt-4">
            <Cabecera icono={<Smartphone />} titulo="Avisos en tu celular" detalle="Abre Redzy en el celular, entra a tu Perfil y actívalos ahí." />
            <div className="px-5 pt-4 pb-5">
              <PushSettingsBody />
            </div>
          </Card>
          {esDueno ? (
            <Card id="whatsapp-avisos" className="scroll-mt-4">
              <Cabecera icono={<MessageCircle />} titulo="WhatsApp para avisos" detalle="El número al que te avisamos del cobro de tu plan." />
              <div className="space-y-3 px-5 pt-4 pb-5">
                <p className={`flex flex-wrap items-center gap-2 rounded-xl px-3 py-2.5 text-sm ${user.whatsapp ? "bg-success/10" : "bg-warning/10"}`} data-testid="whatsapp-estado">
                  <MessageCircle className="size-4 shrink-0 text-muted" />
                  {user.whatsapp ? <span className="font-medium break-words">{formatearWhatsapp(user.whatsapp)}</span> : <span className="font-medium text-warning">Pendiente: aún no dejas tu WhatsApp.</span>}
                </p>
                <CampoWhatsapp key={user.whatsapp ?? "sin-numero"} textoBoton={user.whatsapp ? "Cambiar WhatsApp" : "Guardar WhatsApp"} />
              </div>
            </Card>
          ) : (
            <Preferencias />
          )}
          <Card>
            <Cabecera icono={<ListChecks />} titulo="Qué te falta" detalle={`${pasos.filter(Boolean).length} de ${pasos.length} listos`} />
            <ul className="grid gap-2 px-5 pt-4 pb-5 sm:grid-cols-2" data-testid="te-falta">
              {lista.map((p) => (
                <li key={p.nombre}>
                  <a href={p.ir} className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 text-[13px] font-semibold ${p.listo ? "border-border" : "border-warning/50 bg-warning/10"}`}>
                    {p.listo ? <Check className="size-4 shrink-0 text-success" aria-hidden /> : <Circle className="size-4 shrink-0 text-warning" aria-hidden />}
                    <span className="min-w-0 break-words">{p.nombre}</span>
                    <span className="sr-only">{p.listo ? "listo" : "falta"}</span>
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <Card id="seguridad" className="scroll-mt-4">
        <Cabecera icono={<ShieldCheck />} titulo="Seguridad" detalle="Con qué puedes entrar a tu cuenta." />
        <ul className={`grid gap-3 px-5 py-4 ${user.usaClave ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
          <Acceso icono={<IconoGoogle className="size-5" />} titulo="Google" sello={user.conGoogle ? "Conectado" : "Sin usar"} listo={user.conGoogle} texto={user.conGoogle ? "Entras con tu cuenta de Google." : "No usas Google para entrar."} />
          {user.usaClave ? (
          <Acceso
            icono={<KeyRound />}
            titulo="Contraseña"
            sello={user.tienePassword ? "Creada" : "Opcional"}
            listo={user.tienePassword}
            texto={user.tienePassword ? "Tienes una contraseña." : "Todavía no tienes contraseña. Es opcional: entras con un código a tu correo o con Google."}
          >
            <Button type="button" variant="secondary" className="min-h-11 w-full" loading={estado === "enviando"} disabled={estado === "enviado"} onClick={enviarEnlace}>
              <Mail className="size-4" /> {verbo}
            </Button>
          </Acceso>
          ) : null}
          <Acceso icono={<Laptop />} titulo="Otros dispositivos" texto="¿Entraste en un computador ajeno? Ciérralo desde aquí.">
            <Button type="button" variant="secondary" className="min-h-11 w-full" loading={sesiones.estado === "cerrando"} disabled={sesiones.estado === "cerradas"} onClick={cerrarOtras}>
              Cerrar las demás sesiones
            </Button>
          </Acceso>
        </ul>
        <div className="space-y-2 px-5 pb-5">
          {sesiones.estado === "cerradas" ? <Aviso tone="info">Listo. Los demás dispositivos se salen en unos minutos; aquí sigues dentro.</Aviso> : null}
          {sesiones.error ? <Aviso tone="danger">{sesiones.error}</Aviso> : null}
          {!user.usaClave ? (
            <p className="text-[13px] text-muted">Entras con un código que llega a <strong className="break-all">{user.email}</strong>, o con Google o Facebook. No hay contraseña.</p>
          ) : estado === "enviado" ? (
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
