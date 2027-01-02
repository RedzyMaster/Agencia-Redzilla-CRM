"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { BarChart3, Bot, ChevronDown, CircleHelp, Compass, CreditCard, HelpCircle, Inbox, LayoutDashboard, Lightbulb, LockKeyhole, Megaphone, MessagesSquare, PlayCircle, Rocket, Route, Send, Sparkles, TriangleAlert, Users, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/primitives";
import { PageContainer } from "@/components/layout/page-header";
import { IconoWhatsApp } from "@/features/auth/components/canal-icons";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import { VentanaDeBienvenida } from "@/features/bienvenida/components/ventana-de-bienvenida";
import { useTour } from "@/features/bienvenida/store/tour.store";
import { esPlanDemo } from "@/features/shell/planes";
import { BOTON_DEL_HEROE, Encabezado, EnEncabezado } from "@/features/shell/components/encabezado";
import { Cabecera, Fila, PestanasDeCuenta } from "@/features/shell/components/piezas-cuenta";
import { useNumeroSoporte } from "@/features/shell/hooks/use-numero-soporte";
import { enlaceDeAyuda, enlaceDeSoporte } from "@/features/shell/soporte";
import { cn } from "@/lib/utils";
import { NOVEDADES, PREGUNTAS, TEMAS, buscarPreguntas, type TemaId } from "../preguntas";
import { Aprende } from "./aprende";

const ICONO_DEL_TEMA: Record<TemaId, typeof Rocket> = { empezar: Rocket, chats: Inbox, difusiones: Megaphone, redzy: Bot, pagos: CreditCard, cuenta: LockKeyhole };
const ICONO_DE_NOVEDAD = [Megaphone, BarChart3, LayoutDashboard];
const PROBLEMAS = [
  { nombre: "Algo no funciona", icono: TriangleAlert },
  { nombre: "No sé cómo seguir", icono: CircleHelp },
  { nombre: "Mi pago", icono: Wallet },
  { nombre: "WhatsApp o plantillas", icono: MessagesSquare },
  { nombre: "Falta algo", icono: Lightbulb },
];

const PASO = "text-[11px] font-bold tracking-widest text-muted uppercase";

/** «Reportar un problema» en dos pasos: de qué es y qué pasó. Arma el mensaje y lo abre en el WhatsApp de soporte; no guarda nada en el CRM. */
function Reportar({ cuenta, numero }: { cuenta?: string; numero?: string | null }) {
  const [tipo, setTipo] = useState(PROBLEMAS[0].nombre);
  const [texto, setTexto] = useState("");
  const mensaje = `Hola, necesito ayuda con Redzilla CRM.${cuenta ? ` Mi cuenta es «${cuenta}».` : ""}\nTema: ${tipo}\n${texto.trim()}`;
  return (
    <Card className="flex min-w-0 flex-col">
      <Cabecera icono={<TriangleAlert />} titulo="Reportar un problema" detalle="En dos pasos, por WhatsApp." />
      <div className="flex flex-1 flex-col gap-4 px-5 pt-4 pb-5">
        <fieldset className="space-y-2">
          <legend className={PASO}>1 · ¿Sobre qué es?</legend>
          <div className="grid gap-2 pt-2 sm:grid-cols-2">
            {PROBLEMAS.map(({ nombre, icono: Icono }, i) => (
              <button
                key={nombre}
                type="button"
                aria-pressed={tipo === nombre}
                onClick={() => setTipo(nombre)}
                className={cn(
                  "flex min-h-12 min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border px-3 text-left text-[13px] font-semibold transition-colors hover:border-brand",
                  tipo === nombre ? "border-brand bg-brand/10 text-brand" : "border-border",
                  i === PROBLEMAS.length - 1 && "sm:col-span-2",
                )}
              >
                <Icono className="size-4 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">{nombre}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-1 flex-col gap-2">
          <span className={PASO}>2 · Cuéntanos qué pasó</span>
          <textarea
            aria-label="Cuéntanos qué pasa"
            rows={4}
            maxLength={800}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="¿Qué estabas haciendo y qué pasó?"
            className="min-h-28 w-full flex-1 rounded-xl border border-border bg-surface p-3 text-sm"
          />
        </label>
        <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[12px] text-muted">Se envía con el nombre de tu cuenta.</p>
          <Button asChild variant="primary" className="h-12 w-full shrink-0 px-6 sm:w-auto">
            <a href={enlaceDeSoporte(mensaje, numero)} target="_blank" rel="noopener noreferrer">
              <Send className="size-4" /> Enviar a soporte
            </a>
          </Button>
        </div>
      </div>
    </Card>
  );
}

const SECCIONES = [
  { id: "preguntas", nombre: "Preguntas", icono: HelpCircle },
  { id: "reportar", nombre: "Reportar un problema", icono: TriangleAlert },
  { id: "aprende", nombre: "Aprende", icono: PlayCircle },
  { id: "tour", nombre: "Tour y grupo", icono: Compass },
] as const;
type Seccion = (typeof SECCIONES)[number]["id"];

function Panel({ id, activa, children }: { id: Seccion; activa: Seccion; children: ReactNode }) {
  return (
    <div id={`ayuda-${id}`} role="tabpanel" aria-labelledby={`tab-${id}`} hidden={id !== activa} className="space-y-4">
      {children}
    </div>
  );
}

/** Las secciones del Centro de ayuda: una a la vista, con flechas para moverse como en cualquier juego de pestañas. */
function Secciones({ activa, elegir }: { activa: Seccion; elegir: (s: Seccion) => void }) {
  const mover = (e: KeyboardEvent<HTMLDivElement>) => {
    const paso = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!paso) return;
    e.preventDefault();
    const siguiente = SECCIONES[(SECCIONES.findIndex((s) => s.id === activa) + paso + SECCIONES.length) % SECCIONES.length].id;
    elegir(siguiente);
    document.getElementById(`tab-${siguiente}`)?.focus();
  };
  return (
    <div role="tablist" aria-label="Secciones de la ayuda" onKeyDown={mover} className="grid grid-cols-2 gap-x-1 border-b border-border sm:flex sm:gap-4">
      {SECCIONES.map(({ id, nombre, icono: Icono }) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`tab-${id}`}
          aria-selected={id === activa}
          aria-controls={`ayuda-${id}`}
          tabIndex={id === activa ? 0 : -1}
          onClick={() => elegir(id)}
          className={cn("flex min-h-12 min-w-0 cursor-pointer items-center gap-2 border-b-4 px-2 text-left text-sm font-bold sm:shrink-0 sm:whitespace-nowrap", id === activa ? "border-brand text-foreground" : "border-transparent text-muted hover:text-foreground")}
        >
          <Icono className={cn("size-4", id === activa && "text-brand")} aria-hidden />
          {nombre}
        </button>
      ))}
    </div>
  );
}

/**
 * Centro de ayuda (C1, módulo M13): buscar en las preguntas frecuentes, reportar un problema, «Aprende», escribir al equipo por WhatsApp,
 * el grupo de soporte de quien paga, volver a ver la bienvenida y las novedades.
 * Sigue abierto con la cuenta bloqueada por falta de pago (A4): la ayuda no se cierra.
 */
export function AyudaPage() {
  const cuenta = useActiveAccount();
  const basico = cuenta?.basico;
  const numeroSoporte = useNumeroSoporte();
  const [bienvenida, setBienvenida] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [tema, setTema] = useState<TemaId | null>(null);
  const [seccion, setSeccion] = useState<Seccion>("preguntas");
  const iniciarTour = useTour((s) => s.iniciar);
  const tourVisto = useSession((s) => s.user?.tourVisto ?? false);
  const pago = Boolean(cuenta?.plan) && !esPlanDemo(cuenta?.plan);
  const grupo = cuenta?.grupoSoporteUrl?.startsWith("https://chat.whatsapp.com/") ? cuenta.grupoSoporteUrl : null;
  const preguntas = buscarPreguntas(PREGUNTAS, busqueda, tema);

  return (
    <PageContainer className="space-y-4">
      <Encabezado seccion="Centro de ayuda" titulo="¿En qué te" resalte="ayudamos?" />
      <PestanasDeCuenta />

      <EnEncabezado
        imagen="/redzy/informes/inventor.webp"
        accion={
          <Button asChild variant="primary" className={BOTON_DEL_HEROE}>
            <a href={enlaceDeAyuda(cuenta?.name, numeroSoporte)} target="_blank" rel="noopener noreferrer">
              <IconoWhatsApp className="size-4" /> Escribir por WhatsApp
            </a>
          </Button>
        }
      >
        <p className="text-xl font-bold">Pregúntale a Redzy</p>
        <p className="mb-3 text-[13px] text-white/80">Busca en las preguntas frecuentes.</p>
        <Input type="search" aria-label="Buscar en la ayuda" placeholder="Por ejemplo: difusión" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setSeccion("preguntas"); }} className="min-h-12 max-w-2xl bg-white text-black placeholder:text-zinc-500" />
      </EnEncabezado>

      <Secciones activa={seccion} elegir={setSeccion} />

      <Panel id="preguntas" activa={seccion}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {TEMAS.map((t) => {
          const Icono = ICONO_DEL_TEMA[t.id];
          const activo = tema === t.id;
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={activo}
              onClick={() => setTema(activo ? null : t.id)}
              className={cn("flex min-w-0 cursor-pointer flex-col items-start gap-2 rounded-3xl border bg-surface p-4 text-left shadow-card transition-colors hover:border-brand sm:flex-row sm:items-center sm:gap-4 sm:p-5", activo ? "border-brand ring-1 ring-brand" : "border-border")}
            >
              <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl", activo ? "bg-brand text-brand-foreground" : "bg-brand/10 text-brand")}>
                <Icono className="size-6" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-bold break-words">{t.nombre}</span>
                <span className="block text-[13px] break-words text-muted">{t.detalle}</span>
              </span>
            </button>
          );
        })}
      </div>

        <Card className="min-w-0">
          <Cabecera icono={<HelpCircle />} titulo="Preguntas frecuentes" detalle={tema ? "Toca otra vez el tema para verlas todas." : "Toca una para ver la respuesta."} />
          <div className="divide-y divide-border px-5 pt-3 pb-3">
            {preguntas.length ? (
              preguntas.map((p) => (
                <details key={p.pregunta} className="group">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold group-open:text-brand [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0">{p.pregunta}</span>
                    <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <p className="pb-3 text-[13px] text-muted">{p.respuesta}</p>
                </details>
              ))
            ) : (
              <p className="py-3 text-[13px] text-muted">No encontramos esa pregunta. Escríbenos y te ayudamos.</p>
            )}
          </div>
        </Card>
      </Panel>

      <Panel id="reportar" activa={seccion}>
        <div className="max-w-3xl">
          <Reportar cuenta={cuenta?.name} numero={numeroSoporte} />
        </div>
      </Panel>

      <Panel id="aprende" activa={seccion}>

      <Card className="px-5 pb-5">
        {/* Solo mientras se mira: así un video no sigue sonando escondido. */}
        {seccion === "aprende" ? <Aprende /> : null}
      </Card>
      </Panel>

      <Panel id="tour" activa={seccion}>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0">
          <Cabecera icono={<Compass />} titulo="Tour y grupo" detalle="Tu grupo de soporte y el recorrido de Redzy." />
          <div className="mt-2 divide-y divide-border pb-2">
            <Fila icono={<Users />} titulo="Tu grupo de soporte" estado={!pago ? "Al pagar tendrás un grupo de soporte dedicado." : grupo ? "Tu grupo de soporte dedicado ya está listo." : "Tu grupo estará listo pronto."}>
              {pago && grupo ? (
                <Button asChild className="h-12 w-full sm:w-auto">
                  <a href={grupo} target="_blank" rel="noopener noreferrer">
                    Abrir mi grupo de soporte
                  </a>
                </Button>
              ) : null}
            </Fila>
            <Fila
              icono={<Compass />}
              titulo="Bienvenida y tour"
              estado={tourVisto ? "Redzy te da la bienvenida otra vez. Ya hiciste el tour: puedes repetirlo cuando quieras." : basico ? "Redzy te da la bienvenida otra vez y te señala Bandeja, Contactos, Redzy y Ayuda." : "Redzy te da la bienvenida otra vez y te señala Bandeja, Contactos, Embudo, Redzy y Ayuda."}
            >
              <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap">
                <Button className="h-12 w-full sm:w-auto" onClick={() => setBienvenida(true)}>
                  <Sparkles /> Ver la bienvenida otra vez
                </Button>
                <Button className="h-12 w-full sm:w-auto" onClick={iniciarTour}>
                  <Route /> Repetir tour
                </Button>
              </div>
            </Fila>
          </div>
        </Card>

        <Card className="min-w-0">
          <Cabecera icono={<Rocket />} titulo="Novedades" detalle="Lo último que mejoramos." />
          <div className="mt-2 divide-y divide-border pb-2">
            {NOVEDADES.map((n, i) => {
              const Icono = ICONO_DE_NOVEDAD[i % ICONO_DE_NOVEDAD.length];
              return <Fila key={n.titulo} icono={<Icono aria-hidden />} titulo={n.titulo} estado={n.fecha} />;
            })}
          </div>
        </Card>
      </div>
      </Panel>

      <VentanaDeBienvenida open={bienvenida} onCerrar={() => setBienvenida(false)} />
    </PageContainer>
  );
}
