"use client";

import Link from "next/link";
import { useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/primitives";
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
import { useResumen } from "../hooks/use-analytics";
import { corta, FiltroDeFechas, SIETE_DIAS, type Eleccion } from "./resumen/fechas";
import { Barras, Calor, COLOR, Columnas, Evolucion, Rosca } from "./resumen/graficas";
import { chip, Cifras, enlace, fila, Panel, plural, Redzy, tarjeta, type Dato } from "./resumen/piezas";

type Detalle = NonNullable<Resumen["detalle"]>;

const nombreDe = (n: string | null) => n ?? "Cliente";

function saludo() {
  const h = new Date().getHours();
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

function queda(cierra: string) {
  const min = Math.max(0, Math.round((new Date(cierra).getTime() - Date.now()) / 60_000));
  return min < 60 ? `quedan ${min} min` : `quedan ${Math.floor(min / 60)} h`;
}

const duracion = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`);
const flecha = (d: number) => (d > 0 ? "▲" : "▼");
const cambio = (d: number, unidad = "") => (d ? `${flecha(d)} ${Math.abs(d)}${unidad} ${d > 0 ? "más" : "menos"}` : "Igual que antes");
const sube = (d: number) => (d ? d > 0 : undefined);
/** «6 de cada 10», sin redondear a ninguno o a todos cuando no lo son. */
function deCadaDiez(n: number, total: number) {
  if (!total) return undefined;
  const d = Math.round((n / total) * 10);
  if (n && !d) return "menos de 1 de cada 10";
  return d === 10 && n < total ? "casi todos" : `${d} de cada 10`;
}
const enPorciento = (n: number, total: number) => (total ? `${Math.round((n / total) * 100)} %` : undefined);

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
    <Card data-testid="saludo" data-compacto={compacto} className={cn(tarjeta, "flex items-center gap-1.5 border-0 bg-linear-115 from-[#1c1c20] via-[#2a1113] to-[#8f1116] p-[18px] text-white md:gap-5 md:px-8 md:py-[26px]", compacto && "max-md:p-3")}>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-[#f3c6c8]">
          {saludo()}, {user?.name.split(" ")[0]}
        </p>
        <h2 className={cn("mt-1 max-w-[24ch] font-display text-[19px] leading-snug font-extrabold tracking-tight md:text-3xl", compacto && "max-md:text-base")}>{frase}</h2>
        <div className={cn("mt-3 flex flex-wrap gap-2 md:mt-4", compacto && "max-md:hidden")}>
          <Button variant="primary" className="h-11 max-w-full" asChild>
            <Link href={primero ? `/bandeja/${primero.conversationId}` : "/bandeja"}>
              <span className="truncate">{primero ? `Responder a ${nombreDe(primero.name).split(" ")[0]}` : "Ir a la bandeja"}</span>
            </Link>
          </Button>
          <button type="button" className="h-11 rounded-xl border border-white/25 bg-white/10 px-4 text-sm font-semibold hover:bg-white/20" onClick={abrirRedzy}>
            Pregúntale a Redzy
          </button>
        </div>
      </div>
      <Redzy pose={pose} grande className={cn("drop-shadow-xl", compacto && "max-md:!size-16")} />
    </Card>
  );
}

function Inicial({ nombre }: { nombre: string }) {
  return (
    <span aria-hidden className="grid size-[38px] shrink-0 place-items-center rounded-full bg-surface-2 font-semibold">
      {nombre[0]}
    </span>
  );
}

function PorResponder({ data }: { data: Resumen["porResponder"] }) {
  return (
    <Panel testId="por-responder" titulo="Por responder" detalle="Primero los que están por cerrar las 24 h" pose="flotador" className="lg:col-span-7">
      {data.chats.length ? (
        <ul>
          {data.chats.map((c) => (
            <li key={c.conversationId} className="border-t border-border first:border-t-0">
              <Link href={`/bandeja/${c.conversationId}`} className="flex min-h-[60px] items-center gap-3 py-2">
                <Inicial nombre={nombreDe(c.name)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{nombreDe(c.name)}</span>
                  <span className="block truncate text-[12.5px] text-muted">{c.preview ?? "Te envió un archivo"}</span>
                </span>
                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[12px] font-medium", c.urgent ? "bg-danger/10 text-danger" : "bg-surface-2 text-muted")}>{queda(c.closesAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-surface-2 px-3 py-2 text-[13px]">Todo al día. Nadie espera respuesta dentro de las 24 h.</p>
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
    <Panel testId="quieren-comprar" titulo="Quieren comprar" detalle="Marcados en los últimos 7 días" pose="pesca" className="lg:col-span-5">
      <ul>
        {data.map((c) => (
          <li key={c.conversationId} className="border-t border-border first:border-t-0">
            <Link href={`/bandeja/${c.conversationId}`} className="flex min-h-[60px] items-center gap-3 py-2">
              <Inicial nombre={nombreDe(c.name)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{nombreDe(c.name)}</span>
                <span className="block truncate text-[12.5px] text-muted">{c.tag}</span>
              </span>
              <span className={chip()}>Abrir</span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Solo aparece si algo está mal. Va en «Hoy»: un número desconectado no puede quedar escondido en otra pestaña. */
function Avisos() {
  const { data: canales } = useChannels();
  const { data: plantillas } = useTemplates();
  const caido = canales?.find((c) => c.status !== "CONNECTED");
  const rechazadas = plantillas?.filter((p) => p.status === "REJECTED") ?? [];
  if (!caido && !rechazadas.length) return null;
  return (
    <Panel testId="avisos" titulo="Requiere tu atención" pose="enredo" className="max-md:[&_header_img]:hidden max-md:[&_header]:min-h-0 max-md:[&_header]:pt-4">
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

/* --- Las cifras de cada pestaña --- */

const serie = (d: Detalle | null, f: (x: Detalle["porDia"][number]) => number) => d?.porDia.map(f);

function datoEscribieron({ cifras, detalle }: Resumen): Dato {
  return { titulo: "Te escribieron", valor: cifras.escribieron.value, pie: cambio(cifras.escribieron.change, " %"), bien: sube(cifras.escribieron.change), href: "/informes", linea: serie(detalle, (x) => x.nuevos + x.recurrentes) };
}

function datoQuieren({ cifras, detalle }: Resumen): Dato {
  const d = cifras.quieren.value - cifras.quieren.previous;
  return { titulo: "Quieren comprar", valor: cifras.quieren.value, pie: cambio(d), bien: sube(d), href: "/contactos", linea: serie(detalle, (x) => x.quieren) };
}

function datoRespuesta({ cifras, detalle }: Resumen, titulo: string): Dato {
  const { minutes, previous } = cifras.respuesta;
  const dif = minutes != null && previous != null ? minutes - previous : 0;
  return { titulo, valor: minutes == null ? "—" : duracion(minutes), pie: dif ? `${flecha(dif)} ${duracion(Math.abs(dif))} más ${dif < 0 ? "rápido" : "lento"}` : "Tiempo típico", bien: dif ? dif < 0 : undefined, href: "/informes", linea: detalle?.porDia.map((x) => x.minutos).filter((x): x is number => x != null) };
}

function datosDeHoy(data: Resumen): Dato[] {
  const n = data.cifras.contactosNuevos;
  return [datoEscribieron(data), { titulo: "Contactos nuevos", valor: n.value, pie: cambio(n.change, " %"), bien: sube(n.change), href: "/contactos", linea: serie(data.detalle, (x) => x.creados) }, datoRespuesta(data, "Tardas en contestar"), datoQuieren(data)];
}

/* --- Pestañas --- */

function Hoy({ data, compacto, esAsesor }: { data: Resumen; compacto: boolean; esAsesor: boolean }) {
  const conCompradores = data.compradores.length > 0;
  return (
    <>
      <Saludo data={data} compacto={compacto} />
      {esAsesor ? null : <Avisos />}
      <Cifras datos={datosDeHoy(data)} testId="cifras-resumen" />
      <div className={cn("grid grid-cols-1 gap-3 md:gap-[18px]", conCompradores ? "lg:grid-cols-12" : "[&>*]:col-span-1")}>
        <PorResponder data={data.porResponder} />
        <Compradores data={data.compradores} />
      </div>
      {data.enVentana ? (
        <Card data-testid="en-ventana" className={cn(tarjeta, "flex flex-wrap items-center gap-3.5 px-[22px] py-4")}>
          <p className="min-w-[200px] flex-1 text-sm">
            <b>
              {data.enVentana} {plural(data.enVentana, "persona puede", "personas pueden")} recibir un mensaje normal ahora
            </b>
            <span className="block text-[13px] text-muted">Escribieron en las últimas 24 h: no necesitas plantilla.</span>
          </p>
          <Button className="h-11" asChild>
            <Link href="/bandeja">Escribirles</Link>
          </Button>
        </Card>
      ) : null}
    </>
  );
}

const rejilla = "grid grid-cols-1 gap-3 md:gap-[18px] lg:grid-cols-12";

function Clientes({ data, d, etiquetas, cuando }: { data: Resumen; d: Detalle; etiquetas: string[]; cuando: string }) {
  const { interes } = d;
  const chats = d.origen.reduce((s, o) => s + o.chats, 0);
  const colores = [COLOR.azul, COLOR.rojo, COLOR.verde, "#d97706", COLOR.gris];
  return (
    <>
      <Cifras datos={[{ titulo: "Contactos en total", valor: d.contactos, pie: `${data.cifras.contactosNuevos.value} nuevos`, bien: data.cifras.contactosNuevos.value > 0 || undefined, href: "/contactos" }, datoEscribieron(data), { titulo: "Volvieron a escribir", valor: d.volvieron, pie: deCadaDiez(d.volvieron, interes.escribieron), href: "/contactos" }, datoQuieren(data)]} />
      <div className={rejilla}>
        <Panel testId="por-dia" titulo={`Quién te escribió cada ${cuando}`} detalle="Nuevos y los que volvieron" pose="surf" className="lg:col-span-8">
          <Columnas apiladas etiquetas={etiquetas} series={[{ nombre: "Nuevos", color: COLOR.rojo, valores: d.porDia.map((x) => x.nuevos) }, { nombre: "Ya eran clientes", color: COLOR.azul, valores: d.porDia.map((x) => x.recurrentes) }]} />
        </Panel>
        <Panel testId="interes" titulo="Qué tan interesados están" detalle="De los que te escribieron" className="lg:col-span-4">
          <Barras
            filas={[
              { nombre: "Te escribieron", valor: interes.escribieron, color: COLOR.rojo },
              { nombre: "Tienen una duda", valor: interes.duda, color: COLOR.rojo, nota: enPorciento(interes.duda, interes.escribieron) },
              { nombre: "Preguntaron precio", valor: interes.precio, color: COLOR.rojo, nota: enPorciento(interes.precio, interes.escribieron) },
              { nombre: "Listos para comprar", valor: interes.comprar, color: COLOR.rojo, nota: enPorciento(interes.comprar, interes.escribieron) },
              { nombre: "Reclamo o queja", valor: interes.reclamo, color: COLOR.gris, nota: enPorciento(interes.reclamo, interes.escribieron) },
            ]}
          />
        </Panel>
        <Panel testId="origen" titulo="De dónde llegaron" detalle="Para saber qué publicidad funciona" className="lg:col-span-5">
          {chats ? <Rosca centro={String(chats)} bajo={plural(chats, "chat", "chats")} partes={d.origen.map((o, i) => ({ nombre: o.fuente, valor: o.chats, color: colores[i] ?? COLOR.gris }))} /> : <p className="text-sm text-muted">Nadie escribió en estas fechas.</p>}
        </Panel>
        <Panel testId="horas" titulo="¿A qué hora te escriben?" detalle="Últimos 30 días. Más oscuro, más mensajes" pose="telescopio" className="lg:col-span-7">
          <Calor horas={data.horas} />
        </Panel>
      </div>
    </>
  );
}

function RedzyYLaIa({ sola, aPersona, sinRespuesta }: { sola: number; aPersona: number; sinRespuesta: number }) {
  const role = useActiveAccount()?.role;
  const { data: preguntas } = useQuestions(role === "OWNER" || role === "ADMIN" || role === "MANAGER");
  const sinResponder = preguntas?.pending.length ?? 0;
  return (
    <Panel testId="redzy-y-la-ia" titulo="Redzy y la IA" detalle="Lo que hizo por ti" pose="planta" className="lg:col-span-4">
      <dl className="grid grid-cols-3 gap-2 text-center">
        {(
          [
            ["atendidos sola", sola],
            ["pasó a persona", aPersona],
            ["sin respuesta", sinRespuesta],
          ] as const
        ).map(([n, v]) => (
          <div key={n} className="flex flex-col-reverse justify-end rounded-xl bg-surface-2 px-1 py-3">
            <dt className="text-xs text-muted">{n}</dt>
            <dd className="font-display text-2xl font-extrabold tabular">{v}</dd>
          </div>
        ))}
      </dl>
      {sinResponder ? (
        <Button className="mt-auto h-11 w-full" asChild>
          <Link href="/agente-ia?pestana=aprendizaje">
            Enseñarle {sinResponder === 1 ? "la pregunta" : `las ${sinResponder} preguntas`}
          </Link>
        </Button>
      ) : null}
    </Panel>
  );
}

function Atencion({ data, d, etiquetas, cuando }: { data: Resumen; d: Detalle; etiquetas: string[]; cuando: string }) {
  const { pronto, prontoAntes } = data.cifras.respuesta;
  const puntos = pronto != null && prontoAntes != null ? pronto - prontoAntes : 0;
  const { quien, rapidez } = d;
  const atendidos = quien.equipo + quien.ia + quien.automatico;
  const chats = atendidos + quien.sin;
  const { closed, closingSoon, waiting } = data.porResponder;
  return (
    <>
      <Cifras
        datos={[
          datoRespuesta(data, "Primera respuesta"),
          { titulo: "En menos de 15 min", valor: pronto == null ? "—" : `${pronto} %`, pie: puntos ? `${flecha(puntos)} ${Math.abs(puntos)} puntos` : "De cada turno", bien: sube(puntos), href: "/informes", linea: d.porDia.map((x) => x.pronto).filter((x): x is number => x != null) },
          { titulo: "Esperando ahora", valor: waiting, pie: closingSoon ? `${closingSoon} ${plural(closingSoon, "urgente", "urgentes")}` : undefined, bien: closingSoon ? false : undefined, href: "/bandeja" },
          { titulo: "Pasaron las 24 h", valor: closed, pie: closed ? "solo plantilla" : undefined, bien: closed ? false : undefined, href: "/bandeja" },
        ]}
      />
      <div className={rejilla}>
        <Panel testId="evolucion" titulo="¿Vas más rápido?" detalle="Tiempo típico de primera respuesta. Más abajo, mejor" pose="reloj" className="lg:col-span-8">
          <Evolucion etiquetas={etiquetas} valores={d.porDia.map((x) => x.minutos)} texto={duracion} />
        </Panel>
        <Panel testId="quien-contesto" titulo="Quién contestó" detalle="Tu equipo o la IA" className="lg:col-span-4">
          {chats ? (
            <Rosca centro={`${Math.round((atendidos / chats) * 100)} %`} bajo="atendidos" partes={[{ nombre: "Tu equipo", valor: quien.equipo, color: COLOR.azul }, { nombre: "La IA sola", valor: quien.ia, color: COLOR.verde }, ...(quien.automatico ? [{ nombre: "Mensaje automático", valor: quien.automatico, color: "#d97706" }] : []), { nombre: "Sin respuesta", valor: quien.sin, color: COLOR.gris }]} />
          ) : (
            <p className="text-sm text-muted">Nadie escribió en estas fechas.</p>
          )}
        </Panel>
        <Panel testId="rapidez" titulo="Qué tan rápido contestas" detalle="Cada vez que un cliente te escribe" className="lg:col-span-4">
          <Barras
            filas={[
              { nombre: "Menos de 15 minutos", valor: rapidez.menos15, color: "#9f1419" },
              { nombre: "Entre 15 min y 1 hora", valor: rapidez.hasta60, color: COLOR.rojo },
              { nombre: "Más de 1 hora", valor: rapidez.mas60, color: "#f08a8d" },
              { nombre: "Sin respuesta", valor: rapidez.sin, color: COLOR.gris },
            ]}
          />
        </Panel>
        {data.equipo ? (
          <Panel testId="equipo-ahora" titulo="Tu equipo" detalle="Lo que contestó cada quien en estas fechas" pose="orquesta" className="lg:col-span-4">
            <table className="w-full text-[13px]">
              <thead className="text-left text-muted">
                <tr>
                  <th className="py-1.5 font-medium">Persona</th>
                  <th className="font-medium">Chats</th>
                  <th className="font-medium">Tarda</th>
                  <th className="font-medium">Le esperan</th>
                </tr>
              </thead>
              <tbody>
                {data.equipo.personas.map((p) => (
                  <tr key={p.userId} className="border-t border-border">
                    <td className="max-w-0 truncate py-2.5 pr-2">{p.name}</td>
                    <td className="tabular">{p.chats}</td>
                    <td className="whitespace-nowrap">{p.minutos == null ? "—" : duracion(p.minutos)}</td>
                    <td>
                      <span className={chip(!p.waiting)}>{p.waiting || "al día"}</span>
                    </td>
                  </tr>
                ))}
                {data.equipo.sinAsignar ? (
                  <tr className="border-t border-border">
                    <td className="py-2.5" colSpan={3}>
                      Sin asignar
                    </td>
                    <td>
                      <span className={chip(false)}>{data.equipo.sinAsignar}</span>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </Panel>
        ) : null}
        <RedzyYLaIa sola={quien.ia} aPersona={d.aPersona} sinRespuesta={quien.sin} />
      </div>
    </>
  );
}

function Mensajes({ d, etiquetas, cuando, difusiones }: { d: Detalle; etiquetas: string[]; cuando: string; difusiones: ReturnType<typeof useDifusiones> }) {
  const [ultima, anterior] = difusiones;
  const recibidos = d.porDia.reduce((s, x) => s + x.recibidos, 0);
  const enviados = d.porDia.reduce((s, x) => s + x.enviados, 0);
  const c = ultima?.counters;
  const leidas = (x: { sent: number; read: number }) => Math.round((x.read / x.sent) * 100);
  // Una que aún se está enviando no se compara: sus lecturas apenas van llegando.
  const terminadas = ultima?.status === "FINISHED" && anterior?.status === "FINISHED";
  const puntos = c && terminadas ? leidas(c) - leidas(anterior.counters) : 0;
  const contra = (ahora: number, antes: number) => (antes ? Math.round(((ahora - antes) / antes) * 100) : null);
  const [dRec, dEnv] = [contra(recibidos, d.antes.recibidos), contra(enviados, d.antes.enviados)];
  return (
    <>
      <Cifras
        datos={[
          { titulo: "Mensajes recibidos", valor: recibidos, pie: dRec == null ? undefined : cambio(dRec, " %"), bien: sube(dRec ?? 0), href: "/bandeja", linea: d.porDia.map((x) => x.recibidos) },
          { titulo: "Mensajes enviados", valor: enviados, pie: dEnv == null ? undefined : cambio(dEnv, " %"), bien: sube(dEnv ?? 0), href: "/bandeja", linea: d.porDia.map((x) => x.enviados) },
          { titulo: "Difusiones leídas", valor: c ? (enPorciento(c.read, c.sent) ?? "—") : "—", pie: puntos ? `${flecha(puntos)} ${Math.abs(puntos)} puntos` : c ? "la última" : undefined, bien: sube(puntos), href: "/difusiones" },
          { titulo: "Respondieron", valor: c ? c.replied : "—", pie: c ? `de ${c.sent} envíos` : "Sin difusiones", href: "/difusiones" },
        ]}
      />
      <div className={rejilla}>
        <Panel testId="mensajes-por-dia" titulo={`Mensajes por ${cuando}`} detalle="Lo que entra y lo que sale" className={ultima ? "lg:col-span-8" : "lg:col-span-12"}>
          <Columnas etiquetas={etiquetas} series={[{ nombre: "Recibidos", color: COLOR.rojo, valores: d.porDia.map((x) => x.recibidos) }, { nombre: "Enviados", color: COLOR.azul, valores: d.porDia.map((x) => x.enviados) }]} />
        </Panel>
        {ultima && c ? (
          <Panel testId="ultima-difusion" titulo="Última difusión" detalle={ultima.name} pose="avion" className="lg:col-span-4">
            <Barras
              filas={[
                { nombre: "Enviados", valor: c.sent, color: COLOR.rojo },
                { nombre: "Entregados", valor: c.delivered, color: COLOR.rojo, nota: enPorciento(c.delivered, c.sent) },
                { nombre: "Leídos", valor: c.read, color: COLOR.rojo, nota: enPorciento(c.read, c.sent) },
                { nombre: "Respondieron", valor: c.replied, color: COLOR.rojo, nota: enPorciento(c.replied, c.sent) },
              ]}
            />
            <Link href="/difusiones" className={cn(enlace, "mt-auto text-sm")}>
              Ver difusiones
            </Link>
          </Panel>
        ) : null}
      </div>
    </>
  );
}

/** Las difusiones que ya salieron, de la enviada más reciente a la más vieja. */
function useDifusiones() {
  const { canSend } = useBroadcastsAccess();
  const { data } = useBroadcasts(canSend);
  const cuando = (b: { startedAt: string | null; createdAt: string }) => b.startedAt ?? b.createdAt;
  return data?.filter((b) => b.counters.sent > 0).sort((a, b) => cuando(b).localeCompare(cuando(a))) ?? [];
}

const PESTANAS = [
  { id: "hoy", nombre: "Hoy" },
  { id: "clientes", nombre: "Clientes" },
  { id: "atencion", nombre: "Atención" },
  { id: "mensajes", nombre: "Mensajes" },
] as const;
type Pestana = (typeof PESTANAS)[number]["id"];

function Pestanas({ actual, onCambio, pies }: { actual: Pestana; onCambio: (p: Pestana) => void; pies: Record<Pestana, string> }) {
  const teclas = (e: KeyboardEvent<HTMLDivElement>) => {
    const paso = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!paso) return;
    const i = (PESTANAS.findIndex((p) => p.id === actual) + paso + PESTANAS.length) % PESTANAS.length;
    onCambio(PESTANAS[i].id);
    (e.currentTarget.children[i] as HTMLElement).focus();
  };
  return (
    <div role="tablist" aria-label="Secciones del resumen" onKeyDown={teclas} className="flex border-b border-border md:gap-8">
      {PESTANAS.map((p) => {
        const activa = p.id === actual;
        return (
          <button key={p.id} id={`tab-${p.id}`} type="button" role="tab" aria-selected={activa} aria-controls="panel-resumen" tabIndex={activa ? 0 : -1} onClick={() => onCambio(p.id)} className={cn("-mb-px min-h-11 flex-1 border-b-4 pb-2 text-center md:flex-none md:text-left", activa ? "border-brand" : "border-transparent")}>
            <span className={cn("block font-display text-[15px] font-extrabold tracking-tight md:text-xl", !activa && "text-muted")}>{p.nombre}</span>
            <span className={cn("hidden text-[13px] md:block", activa ? "font-semibold text-brand" : "text-muted")}>{pies[p.id]}</span>
          </button>
        );
      })}
    </div>
  );
}

function piesDe(data: Resumen): Record<Pestana, string> {
  const { waiting } = data.porResponder;
  const { minutes } = data.cifras.respuesta;
  const mensajes = data.detalle?.porDia.reduce((s, x) => s + x.recibidos + x.enviados, 0) ?? 0;
  return {
    hoy: waiting ? `${waiting} ${plural(waiting, "espera", "esperan")}` : "Al día",
    clientes: `${data.cifras.escribieron.value} escribieron`,
    atencion: minutes == null ? "Sin respuestas aún" : `${duracion(minutes)} en contestar`,
    mensajes: `${mensajes} en total`,
  };
}

/** A1 · El Resumen del Básico: qué atender hoy y cómo va el negocio. El asesor ve solo «Hoy», con lo suyo. */
export function ResumenBasico() {
  const esAsesor = useActiveAccount()?.role === "ADVISOR";
  const cuenta = useActiveAccount()?.name;
  const [eleccion, setEleccion] = useState<Eleccion>(SIETE_DIAS);
  const [pestana, setPestana] = useState<Pestana>("hoy");
  const { data, isPending, isError, refetch } = useResumen(eleccion.fechas);
  const difusiones = useDifusiones();
  // U10 · Con la cuenta incompleta, los primeros pasos van arriba y en celular el saludo se achica.
  const pasos = usePrimerosPasos(!esAsesor);
  const conPasos = !esAsesor && (pasos.isLoading || pasos.data?.visible === true);
  const detalle = data?.detalle;
  const actual = detalle ? pestana : "hoy";
  const cuando = data?.periodo.unidad === "week" ? "semana" : "día";
  const etiquetas = detalle?.porDia.map((x) => (data?.periodo.unidad === "week" || detalle.porDia.length > 10 ? corta(x.dia) : String(Number(x.dia.slice(8))))) ?? [];
  return (
    <PageContainer className="min-h-full space-y-3 bg-surface md:space-y-[18px]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[11.5px] font-semibold tracking-wider text-muted uppercase max-md:hidden">{cuenta}</p>
          <h1 className="font-display text-2xl font-extrabold tracking-tight md:text-4xl">
            Tu negocio<span className="text-brand">, de un vistazo</span>
          </h1>
        </div>
        <FiltroDeFechas eleccion={eleccion} periodo={data?.periodo} onCambio={setEleccion} />
      </header>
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
          {detalle ? <Pestanas actual={actual} onCambio={setPestana} pies={piesDe(data)} /> : null}
          <div id="panel-resumen" role={detalle ? "tabpanel" : undefined} aria-labelledby={detalle ? `tab-${actual}` : undefined} className="space-y-4 md:space-y-5">
            {actual === "hoy" || !detalle ? <Hoy data={data} compacto={conPasos} esAsesor={esAsesor} /> : null}
            {detalle && actual === "clientes" ? <Clientes data={data} d={detalle} etiquetas={etiquetas} cuando={cuando} /> : null}
            {detalle && actual === "atencion" ? <Atencion data={data} d={detalle} etiquetas={etiquetas} cuando={cuando} /> : null}
            {detalle && actual === "mensajes" ? <Mensajes d={detalle} etiquetas={etiquetas} cuando={cuando} difusiones={difusiones} /> : null}
          </div>
        </>
      )}
    </PageContainer>
  );
}
