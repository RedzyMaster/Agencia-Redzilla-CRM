"use client";

import { useState } from "react";
import { BarChart3, Bot, CreditCard, Inbox, LayoutDashboard, LockKeyhole, Megaphone, MessageCircle, Rocket, Route, Send, Sparkles, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Input } from "@/components/ui/primitives";
import { PageContainer } from "@/components/layout/page-header";
import { IconoWhatsApp } from "@/features/auth/components/canal-icons";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import { VentanaDeBienvenida } from "@/features/bienvenida/components/ventana-de-bienvenida";
import { useTour } from "@/features/bienvenida/store/tour.store";
import { esPlanDemo } from "@/features/shell/planes";
import { Fila, Heroe, Titulo } from "@/features/shell/components/piezas-cuenta";
import { useNumeroSoporte } from "@/features/shell/hooks/use-numero-soporte";
import { enlaceDeAyuda, enlaceDeSoporte } from "@/features/shell/soporte";
import { cn } from "@/lib/utils";
import { NOVEDADES, PREGUNTAS, TEMAS, buscarPreguntas, type TemaId } from "../preguntas";
import { Aprende } from "./aprende";

const ICONO_DEL_TEMA: Record<TemaId, typeof Rocket> = { empezar: Rocket, chats: Inbox, difusiones: Megaphone, redzy: Bot, pagos: CreditCard, cuenta: LockKeyhole };
const ICONO_DE_NOVEDAD = [Megaphone, BarChart3, LayoutDashboard];
const PROBLEMAS = ["Algo no funciona", "No sé cómo seguir", "Mi pago", "WhatsApp o plantillas", "Falta algo"];

const chip = (activo: boolean) => cn("min-h-11 cursor-pointer rounded-full border px-4 text-[13px] font-semibold", activo ? "border-transparent bg-foreground text-background" : "border-border");

/** «Reportar un problema»: arma el mensaje y lo abre en el WhatsApp de soporte. No guarda nada en el CRM. */
function Reportar({ cuenta, numero }: { cuenta?: string; numero?: string | null }) {
  const [tipo, setTipo] = useState(PROBLEMAS[0]);
  const [texto, setTexto] = useState("");
  const mensaje = `Hola, necesito ayuda con Redzilla CRM.${cuenta ? ` Mi cuenta es «${cuenta}».` : ""}\nTema: ${tipo}\n${texto.trim()}`;
  return (
    <Card>
      <CardHeader title="Reportar un problema" description="Se envía por WhatsApp con el nombre de tu cuenta." />
      <div className="space-y-3 px-5 pt-3 pb-5">
        <div className="flex flex-wrap gap-2">
          {PROBLEMAS.map((p) => (
            <button key={p} type="button" aria-pressed={tipo === p} onClick={() => setTipo(p)} className={chip(tipo === p)}>
              {p}
            </button>
          ))}
        </div>
        <textarea
          aria-label="Cuéntanos qué pasa"
          rows={4}
          maxLength={800}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="¿Qué estabas haciendo y qué pasó?"
          className="w-full rounded-xl border border-border bg-surface p-3 text-sm"
        />
        <Button asChild variant="primary" className="min-h-11 w-full sm:w-auto">
          <a href={enlaceDeSoporte(mensaje, numero)} target="_blank" rel="noopener noreferrer">
            <Send className="size-4" /> Enviar a soporte
          </a>
        </Button>
      </div>
    </Card>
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
  const iniciarTour = useTour((s) => s.iniciar);
  const tourVisto = useSession((s) => s.user?.tourVisto ?? false);
  const pago = Boolean(cuenta?.plan) && !esPlanDemo(cuenta?.plan);
  const grupo = cuenta?.grupoSoporteUrl?.startsWith("https://chat.whatsapp.com/") ? cuenta.grupoSoporteUrl : null;
  const preguntas = buscarPreguntas(PREGUNTAS, busqueda, tema);

  return (
    <PageContainer className="max-w-3xl space-y-4">
      <Titulo sobre={cuenta?.name} titulo="Centro de ayuda" />

      <Heroe imagen="/redzy/informes/inventor.webp">
        <p className="text-xl font-bold">¿En qué te ayudamos?</p>
        <p className="mb-2 text-[13px] text-white/80">Busca en las preguntas frecuentes.</p>
        <Input type="search" aria-label="Buscar en la ayuda" placeholder="Por ejemplo: difusión" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="min-h-11 bg-white text-black" />
      </Heroe>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {TEMAS.map((t) => {
          const Icono = ICONO_DEL_TEMA[t.id];
          const activo = tema === t.id;
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={activo}
              onClick={() => setTema(activo ? null : t.id)}
              className={cn("min-w-0 cursor-pointer rounded-2xl border bg-surface p-4 text-left transition-colors hover:border-brand", activo ? "border-brand ring-1 ring-brand" : "border-border")}
            >
              <span className="grid size-10 place-items-center rounded-xl bg-surface-2">
                <Icono className="size-5" aria-hidden />
              </span>
              <span className="mt-2 block text-sm font-bold break-words">{t.nombre}</span>
              <span className="block text-[13px] break-words text-muted">{t.detalle}</span>
            </button>
          );
        })}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Preguntas frecuentes" description={tema ? "Toca otra vez el tema para verlas todas." : undefined} />
          <div className="divide-y divide-border px-5 pt-2 pb-3">
            {preguntas.length ? (
              preguntas.map((p) => (
                <details key={p.pregunta}>
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">{p.pregunta}</summary>
                  <p className="pb-3 text-[13px] text-muted">{p.respuesta}</p>
                </details>
              ))
            ) : (
              <p className="py-3 text-[13px] text-muted">No encontramos esa pregunta. Escríbenos y te ayudamos.</p>
            )}
          </div>
        </Card>
        <Reportar cuenta={cuenta?.name} numero={numeroSoporte} />
      </div>

      <Card className="px-5 pb-5">
        <Aprende />
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Habla con nosotros" description="El mensaje ya lleva el nombre de tu cuenta." />
          <div className="flex flex-col gap-3 px-5 py-4">
            <Button asChild variant="primary" size="lg" className="h-12 sm:w-fit">
              <a href={enlaceDeAyuda(cuenta?.name, numeroSoporte)} target="_blank" rel="noopener noreferrer">
                <IconoWhatsApp className="size-4" /> Escribir por WhatsApp
              </a>
            </Button>
            <p className="flex items-center gap-2 text-[13px] text-muted">
              <MessageCircle className="size-4 shrink-0" aria-hidden />
              {!pago ? "Al pagar tendrás un grupo de soporte dedicado." : grupo ? "Tu grupo de soporte dedicado ya está listo." : "Tu grupo estará listo pronto."}
            </p>
            {pago && grupo ? (
              <Button asChild size="lg" className="h-12 sm:w-fit">
                <a href={grupo} target="_blank" rel="noopener noreferrer">
                  <Users /> Abrir mi grupo de soporte
                </a>
              </Button>
            ) : null}
          </div>
          <div className="border-t border-border">
            <p className="px-5 pt-3 text-sm font-semibold">Bienvenida y tour</p>
            <p className="px-5 text-[13px] text-muted">
              {tourVisto ? "Redzy te da la bienvenida otra vez. Ya hiciste el tour: puedes repetirlo cuando quieras." : basico ? "Redzy te da la bienvenida otra vez y te señala Bandeja, Contactos, Redzy y Ayuda." : "Redzy te da la bienvenida otra vez y te señala Bandeja, Contactos, Embudo, Redzy y Ayuda."}
            </p>
            <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:flex-wrap">
              <Button size="lg" className="h-12 w-full sm:w-fit" onClick={() => setBienvenida(true)}>
                <Sparkles /> Ver la bienvenida otra vez
              </Button>
              <Button size="lg" className="h-12 w-full sm:w-fit" onClick={iniciarTour}>
                <Route /> Repetir tour
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Novedades" description="Lo último que mejoramos." />
          <div className="mt-2 divide-y divide-border pb-2">
            {NOVEDADES.map((n, i) => {
              const Icono = ICONO_DE_NOVEDAD[i % ICONO_DE_NOVEDAD.length];
              return <Fila key={n.titulo} icono={<Icono aria-hidden />} titulo={n.titulo} estado={n.fecha} />;
            })}
          </div>
        </Card>
      </div>

      <VentanaDeBienvenida open={bienvenida} onCerrar={() => setBienvenida(false)} />
    </PageContainer>
  );
}
