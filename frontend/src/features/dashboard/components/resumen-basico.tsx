"use client";

import Image from "next/image";
import Link from "next/link";
import { type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Skeleton } from "@/components/ui/primitives";
import { PageContainer } from "@/components/layout/page-header";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import { useQuestions } from "@/features/ai-agent/hooks/use-ai-agent";
import { useBroadcasts, useBroadcastsAccess } from "@/features/broadcasts/hooks/use-broadcasts";
import { useTemplates } from "@/features/inbox/hooks/use-inbox";
import { useChannels } from "@/features/settings/hooks/use-settings";
import { useRedzy } from "@/features/redzy";
import { PrimerosPasos } from "@/features/ayuda/components/primeros-pasos";
import { usePrimerosPasos } from "@/features/ayuda/hooks/use-ayuda";
import { cn } from "@/lib/utils";
import type { Resumen } from "../api/analytics.service";
import { useOverview, useResumen } from "../hooks/use-analytics";

type Pose = "surf" | "malabares" | "reloj" | "pesca" | "telescopio" | "orquesta" | "planta" | "avion" | "enredo" | "flotador";

/** La pose es decoración: el texto de al lado ya lo dice todo. */
function Redzy({ pose, size = 112, className }: { pose: Pose; size?: number; className?: string }) {
  return <Image src={`/redzy/resumen/${pose}.webp`} alt="" data-testid={`redzy-${pose}`} width={size} height={size} unoptimized className={cn("shrink-0 object-contain", className)} style={{ width: size, height: size }} />;
}

function Panel({ testId, titulo, detalle, pose, poseClass, children }: { testId: string; titulo: string; detalle?: string; pose?: Pose; poseClass?: string; children: ReactNode }) {
  return (
    <Card data-testid={testId} className="min-w-0">
      <CardHeader title={titulo} description={detalle} action={pose ? <Redzy pose={pose} size={88} className={poseClass} /> : undefined} />
      <div className="px-5 pt-2 pb-4">{children}</div>
    </Card>
  );
}

const fila = "flex min-h-11 items-center justify-between gap-3 border-t border-border py-1.5 text-sm first:border-t-0";
const enlace = "inline-flex min-h-11 shrink-0 items-center font-semibold text-brand";
const nombreDe = (n: string | null) => n ?? "Cliente";
const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

function saludo() {
  const h = new Date().getHours();
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

function queda(cierra: string) {
  const min = Math.max(0, Math.round((new Date(cierra).getTime() - Date.now()) / 60_000));
  return min < 60 ? `quedan ${min} min` : `quedan ${Math.floor(min / 60)} h`;
}

const duracion = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`);

/** Lo más urgente en una frase, con reglas: no gasta IA. */
function urgente(p: Resumen["porResponder"]) {
  const abiertos = p.waiting - p.closed;
  if (abiertos > 0) {
    const cierran = p.closingSoon ? ` ${p.closingSoon} ${plural(p.closingSoon, "se cierra", "se cierran")} en menos de 4 horas.` : "";
    return { pose: "malabares" as const, frase: `${abiertos} ${plural(abiertos, "cliente te espera", "clientes te esperan")}.${cierran}` };
  }
  if (p.closed > 0) return { pose: "surf" as const, frase: `${p.closed} ${plural(p.closed, "chat pasó", "chats pasaron")} las 24 horas: solo ${plural(p.closed, "se le", "se les")} puede escribir con plantilla.` };
  return { pose: "surf" as const, frase: "Nadie está esperando respuesta." };
}

function Saludo({ data, compacto }: { data: Resumen; compacto: boolean }) {
  const user = useSession((s) => s.user);
  const abrirRedzy = useRedzy((s) => s.abrir);
  const { pose, frase } = urgente(data.porResponder);
  const primero = data.porResponder.chats[0];
  return (
    <Card data-testid="saludo" data-compacto={compacto} className={cn("flex items-center gap-3 bg-gradient-to-r from-surface to-brand-soft p-5 md:gap-6 md:px-8", compacto && "max-md:p-3")}>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-muted">
          {saludo()}, {user?.name.split(" ")[0]}
        </p>
        <h1 className={cn("mt-1 font-display text-xl font-extrabold tracking-tight md:text-2xl", compacto && "max-md:text-base")}>{frase}</h1>
        <div className={cn("mt-4 flex flex-wrap gap-2", compacto && "max-md:hidden")}>
          <Button variant="primary" className="h-11 max-w-full" asChild>
            <Link href={primero ? `/bandeja/${primero.conversationId}` : "/bandeja"}>
              <span className="truncate">{primero ? `Responder a ${nombreDe(primero.name).split(" ")[0]}` : "Ir a la bandeja"}</span>
            </Link>
          </Button>
          <Button className="h-11" onClick={abrirRedzy}>
            Pregúntale a Redzy
          </Button>
        </div>
      </div>
      <Redzy pose={pose} size={150} className={cn("max-md:!size-[92px]", compacto && "max-md:!size-16")} />
    </Card>
  );
}

function PorResponder({ data }: { data: Resumen["porResponder"] }) {
  return (
    // En el celular ya hay un Redzy en el saludo: en los paneles que caben en la primera vista se esconde, para que haya uno solo.
    <Panel testId="por-responder" titulo="Por responder" detalle="Primero los que están por cerrar las 24 h" pose={data.chats.length ? "reloj" : "flotador"} poseClass="max-md:hidden">
      {data.chats.length ? (
        <ul>
          {data.chats.map((c) => (
            <li key={c.conversationId} className="border-t border-border first:border-t-0">
              <Link href={`/bandeja/${c.conversationId}`} className="flex min-h-14 items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{nombreDe(c.name)}</span>
                  <span className="block truncate text-[12.5px] text-muted">{c.preview ?? "Te envió un archivo"}</span>
                </span>
                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[12px] font-medium", c.urgent ? "bg-brand-soft text-brand" : "bg-surface-2 text-muted")}>{queda(c.closesAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Todo al día. Nadie espera respuesta dentro de las 24 h.</p>
      )}
      {data.closed ? (
        <div className={cn(fila, "border-t")}>
          <span>
            {data.closed} ya {plural(data.closed, "pasó", "pasaron")} las 24 h: solo plantilla
          </span>
          <Link href="/bandeja" className={enlace}>
            Ver
          </Link>
        </div>
      ) : null}
    </Panel>
  );
}

function Compradores({ data }: { data: Resumen["compradores"] }) {
  if (!data.length) return null;
  return (
    <Panel testId="quieren-comprar" titulo="Quieren comprar" detalle="Marcados en los últimos 7 días" pose="pesca" poseClass="max-md:hidden">
      <ul>
        {data.map((c) => (
          <li key={c.conversationId} className={fila}>
            <span className="min-w-0 truncate">
              <b>{nombreDe(c.name)}</b> <span className="text-muted">· {c.tag}</span>
            </span>
            <Link href={`/bandeja/${c.conversationId}`} className={enlace}>
              Abrir
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Cifra({ titulo, valor, pie, bien, href }: { titulo: string; valor: ReactNode; pie?: string; bien?: boolean; href: string }) {
  return (
    <Link href={href} className="min-w-0">
      <Card className="h-full p-4">
        <p className="text-[12.5px] font-medium text-muted">{titulo}</p>
        <p className="mt-2 font-display text-[26px] leading-none font-bold tabular">{valor}</p>
        {pie ? <p className={cn("mt-2 text-[12px]", bien === undefined ? "text-muted" : bien ? "text-success" : "text-danger")}>{pie}</p> : null}
      </Card>
    </Link>
  );
}

const variacion = (c: number) => (c ? `${Math.abs(c)} % ${c > 0 ? "más" : "menos"} que antes` : "Igual que antes");

function Cifras({ data: { cifras, porResponder } }: { data: Resumen }) {
  const { minutes, previous } = cifras.respuesta;
  const dif = minutes != null && previous != null ? minutes - previous : 0;
  return (
    <section data-testid="cifras-resumen" aria-label="Cifras de los últimos 7 días">
      <p className="mb-2 text-[12.5px] text-muted">Últimos 7 días</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra titulo="Te escribieron" valor={cifras.escribieron.value} pie={variacion(cifras.escribieron.change)} href="/informes" />
        <Cifra titulo="Esperando ahora" valor={cifras.esperando} pie={porResponder.closingSoon ? `${porResponder.closingSoon} ${plural(porResponder.closingSoon, "urgente", "urgentes")}` : undefined} bien={porResponder.closingSoon ? false : undefined} href="/bandeja" />
        <Cifra titulo="Tardas en contestar" valor={minutes == null ? "—" : duracion(minutes)} pie={dif ? `${duracion(Math.abs(dif))} más ${dif < 0 ? "rápido" : "lento"}` : "Tiempo típico"} bien={dif ? dif < 0 : undefined} href="/informes" />
        <Cifra titulo="Contactos nuevos" valor={cifras.contactosNuevos.value} pie={variacion(cifras.contactosNuevos.change)} href="/contactos" />
      </div>
    </section>
  );
}

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const DIAS_LARGOS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábados", "domingos"];
const FRANJAS = [
  { corto: "Mañana", frase: "en la mañana" },
  { corto: "Mediodía", frase: "al mediodía" },
  { corto: "Tarde", frase: "en la tarde" },
  { corto: "Noche", frase: "en la noche" },
];

function Horas({ horas }: { horas: number[][] }) {
  const max = Math.max(...horas.flat());
  if (!max) {
    return (
      <Panel testId="horas" titulo="¿A qué hora te escriben?" pose="telescopio">
        <p className="text-sm text-muted">Cuando te escriban tus clientes, aquí verás a qué horas lo hacen más.</p>
      </Panel>
    );
  }
  const d = horas.findIndex((h) => h.includes(max));
  const f = horas[d].indexOf(max);
  return (
    <Panel testId="horas" titulo="¿A qué hora te escriben?" detalle="Últimos 30 días. Más oscuro, más mensajes" pose="telescopio">
      <div className="grid grid-cols-[4.5rem_repeat(7,minmax(0,1fr))] items-center gap-1 text-[11.5px] text-muted">
        <span />
        {DIAS.map((x) => (
          <span key={x} className="text-center">
            {x}
          </span>
        ))}
        {FRANJAS.map((franja, i) => (
          <div key={franja.corto} className="contents">
            <span>{franja.corto}</span>
            {horas.map((dia, j) => (
              <span
                key={j}
                role="img"
                aria-label={`${DIAS[j]}, ${franja.corto}: ${dia[i]} mensajes`}
                title={`${dia[i]} mensajes`}
                className={cn("h-7 rounded-md", !dia[i] && "bg-surface-2")}
                style={dia[i] ? { background: `color-mix(in srgb, var(--brand) ${Math.round(15 + (dia[i] / max) * 85)}%, transparent)` } : undefined}
              />
            ))}
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm">
        Cuando más te escriben es los <b>{DIAS_LARGOS[d]} {FRANJAS[f].frase}</b>.
      </p>
    </Panel>
  );
}

function Equipo({ data }: { data: NonNullable<Resumen["equipo"]> }) {
  return (
    <Panel testId="equipo-ahora" titulo="Tu equipo ahora" detalle="Chats esperando respuesta" pose="orquesta">
      <ul>
        {data.personas.map((p) => (
          <li key={p.userId} className={fila}>
            <span className="min-w-0 truncate">{p.name}</span>
            {p.waiting ? <b className="tabular">{p.waiting}</b> : <span className="text-success">al día</span>}
          </li>
        ))}
        {data.sinAsignar ? (
          <li className={fila}>
            <span>Sin asignar</span>
            <b className="tabular">{data.sinAsignar}</b>
          </li>
        ) : null}
      </ul>
      <Link href="/informes" className={cn(enlace, "text-sm")}>
        Ver el detalle
      </Link>
    </Panel>
  );
}

function RedzyYLaIa() {
  const role = useActiveAccount()?.role;
  const { data: o } = useOverview("7d");
  const { data: preguntas } = useQuestions(role === "OWNER" || role === "ADMIN" || role === "MANAGER");
  const sola = o?.ai?.resolvedWithoutHuman;
  const sinResponder = preguntas?.pending.length ?? 0;
  if (sola === undefined) return null;
  return (
    <Panel testId="redzy-y-la-ia" titulo="Redzy y la IA" detalle="Últimos 7 días" pose="planta">
      <p className={fila}>
        <span>Chats que atendió sola</span>
        <b className="tabular">{sola}</b>
      </p>
      {sinResponder ? (
        <div className={fila}>
          <span>
            {sinResponder} {plural(sinResponder, "pregunta sin responder", "preguntas sin responder")}
          </span>
          <Link href="/agente-ia?pestana=aprendizaje" className={enlace}>
            Enseñarle
          </Link>
        </div>
      ) : null}
    </Panel>
  );
}

function UltimaDifusion() {
  const { canSend } = useBroadcastsAccess();
  const { data } = useBroadcasts(canSend);
  const ultima = data?.find((b) => b.counters.sent > 0);
  if (!ultima) return null;
  const { sent, delivered, read, replied } = ultima.counters;
  return (
    <Panel testId="ultima-difusion" titulo="Última difusión" detalle={ultima.name} pose="avion">
      <dl className="space-y-2 text-[13px]">
        {(
          [
            ["Enviados", sent],
            ["Entregados", delivered],
            ["Leídos", read],
            ["Respondieron", replied],
          ] as const
        ).map(([n, v]) => (
          <div key={n}>
            <div className="flex justify-between">
              <dt>{n}</dt>
              <dd className="font-bold tabular">{v}</dd>
            </div>
            <div className="h-2 rounded-full bg-surface-2">
              <div className="h-2 rounded-full bg-brand" style={{ width: `${Math.min(100, Math.round((v / sent) * 100))}%` }} />
            </div>
          </div>
        ))}
      </dl>
      <Link href="/difusiones" className={cn(enlace, "text-sm")}>
        Ver difusiones
      </Link>
    </Panel>
  );
}

/** Solo aparece si algo está mal. */
function Avisos() {
  const { data: canales } = useChannels();
  const { data: plantillas } = useTemplates();
  const caido = canales?.find((c) => c.status !== "CONNECTED");
  const rechazadas = plantillas?.filter((p) => p.status === "REJECTED") ?? [];
  if (!caido && !rechazadas.length) return null;
  return (
    <Panel testId="avisos" titulo="Requiere tu atención" pose="enredo" poseClass="max-md:hidden">
      {caido ? (
        <div className={fila}>
          <span>
            <b>{caido.name}</b> está desconectado: no están entrando mensajes.
          </span>
          <Link href="/ajustes?tab=canales" className={enlace}>
            Revisar
          </Link>
        </div>
      ) : null}
      {rechazadas.length ? (
        <div className={fila}>
          <span>
            {rechazadas.length} {plural(rechazadas.length, "plantilla rechazada", "plantillas rechazadas")} por WhatsApp
          </span>
          <Link href="/ajustes?tab=plantillas" className={enlace}>
            Ver
          </Link>
        </div>
      ) : null}
    </Panel>
  );
}

/** A1 · El Resumen del Básico: sirve para actuar hoy. El asesor ve solo la parte de arriba, con lo suyo. */
export function ResumenBasico() {
  const esAsesor = useActiveAccount()?.role === "ADVISOR";
  const { data, isPending, isError, refetch } = useResumen();
  // U10 · Con la cuenta incompleta, los primeros pasos van arriba y en celular el saludo se achica.
  const pasos = usePrimerosPasos(!esAsesor);
  const conPasos = !esAsesor && (pasos.isLoading || pasos.data?.visible === true);
  return (
    <PageContainer className="space-y-4 md:space-y-6">
      {esAsesor ? null : <PrimerosPasos />}
      {isError && !data ? (
        <Card className="flex flex-wrap items-center gap-3 p-5">
          <p className="flex-1 text-sm">No se pudo cargar el resumen.</p>
          <Button className="h-11" onClick={() => void refetch()}>
            Volver a intentar
          </Button>
        </Card>
      ) : isPending || !data ? (
        <div className="space-y-4">
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      ) : (
        <>
          <Saludo data={data} compacto={conPasos} />
          {esAsesor ? null : <Avisos />}
          <div className={cn("grid grid-cols-1 items-start gap-4 md:gap-6", data.compradores.length && "lg:grid-cols-[1.4fr_1fr]")}>
            <PorResponder data={data.porResponder} />
            <Compradores data={data.compradores} />
          </div>
          <Cifras data={data} />
          {esAsesor || !data.equipo ? null : (
            <>
              <div className="grid grid-cols-1 items-start gap-4 md:gap-6 lg:grid-cols-[1.4fr_1fr]">
                <Horas horas={data.horas} />
                <Equipo data={data.equipo} />
              </div>
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-6">
                <RedzyYLaIa />
                <UltimaDifusion />
              </div>
            </>
          )}
        </>
      )}
    </PageContainer>
  );
}
