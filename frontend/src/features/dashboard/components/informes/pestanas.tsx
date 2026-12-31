"use client";

import Link from "next/link";
import { useState } from "react";
import { Avatar, Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import type { Informe, PersonaDelEquipo, Quien } from "../../api/analytics.service";
import { corta } from "../resumen/fechas";
import { chip, tarjeta } from "../resumen/piezas";
import { barrasDe, Barras, Bloque, Calor, Columnas, de100, DE_PERSONA, Kpis, NARANJA, Nota, num, Partida, pct, RedzyDeInforme, ROJO, Tabla, tiempo, TINTA, Vacio, VERDE } from "./piezas";
import { cambioPct, cambioPuntos, cambioTiempo, consejos, DIAS, FRANJAS, lider, PROBLEMA } from "./textos";

const serie = (s: { valor: number | null }[]) => s.map((x) => x.valor);
const antes = (v: number | null) => (v == null ? undefined : `antes ${num(v)}`);
const dia = (s: string) => corta(s);
const partesDeQuien = (q: Quien) => [
  { nombre: "la IA sola", n: q.ia, color: ROJO },
  { nombre: "la IA y una persona", n: q.paso, color: NARANJA },
  { nombre: "tu equipo", n: q.equipo, color: TINTA },
];

function QuienRespondio({ i }: { i: Informe }) {
  const q = i.general.quien;
  return (
    <Bloque titulo="Quién respondió" detalle={`De las ${num(i.general.conversaciones.valor)} conversaciones`} testId="quien">
      <Partida partes={partesDeQuien(q)} />
      {q.sin ? <Nota>{q.sin} todavía sin respuesta.</Nota> : null}
    </Bloque>
  );
}

export function General({ i, verEsperando }: { i: Informe; verEsperando: string }) {
  const g = i.general;
  const pasos = consejos(i);
  return (
    <>
      <Kpis
        datos={[
          { titulo: "Conversaciones", valor: num(g.conversaciones.valor), ...cambioPct(g.conversaciones.valor, g.conversaciones.antes), pie: antes(g.conversaciones.antes), linea: serie(g.conversaciones.serie) },
          { titulo: "Clientes nuevos", valor: num(g.nuevos.valor), ...cambioPct(g.nuevos.valor, g.nuevos.antes), pie: antes(g.nuevos.antes), linea: serie(g.nuevos.serie) },
          { titulo: "Primera respuesta", valor: tiempo(g.minutos.valor), ...cambioTiempo(g.minutos.valor, g.minutos.antes), pie: g.minutos.antes == null ? undefined : `antes ${tiempo(g.minutos.antes)}`, linea: serie(g.minutos.serie) },
          { titulo: "Respondidas en 5 min", valor: pct(g.en5.valor), ...cambioPuntos(g.en5.valor, g.en5.antes), pie: g.en5.antes == null ? undefined : `antes ${g.en5.antes} %`, linea: serie(g.en5.serie) },
        ]}
      />
      {g.sinVentana ? (
        <p data-testid="aviso-ventana" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm">
          <b>
            {g.sinVentana} {g.sinVentana === 1 ? "conversación pasó" : "conversaciones pasaron"} las 24 h sin respuesta.
          </b>{" "}
          Ahora solo puedes escribirles con una plantilla.{" "}
          <Link href={verEsperando} className="font-semibold text-brand">
            Ver quiénes →
          </Link>
        </p>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        <Bloque titulo="Conversaciones por día" detalle="Nuevos y los que volvieron" pose="torre">
          <Columnas
            datos={g.porDia.map((d) => ({ cubo: d.cubo, valores: [d.nuevos, d.antiguos] }))}
            series={[
              { nombre: "Clientes nuevos", color: ROJO },
              { nombre: "Ya eran clientes", color: TINTA },
            ]}
          />
        </Bloque>
        <QuienRespondio i={i} />
      </div>
      <Bloque titulo="Qué hacer el próximo mes" detalle="Sale de tus propios números">
        <Consejos pasos={pasos} />
      </Bloque>
    </>
  );
}

export function Consejos({ pasos }: { pasos: { titulo: string; detalle: string }[] }) {
  if (!pasos.length) return <Vacio>Vas bien: no hay nada urgente que corregir.</Vacio>;
  return (
    <ol>
      {pasos.map((p, n) => (
        <li key={p.titulo} className="flex gap-3 border-t border-border py-3 first:border-t-0">
          <b className="grid size-7 shrink-0 place-items-center rounded-full bg-foreground text-sm text-surface">{n + 1}</b>
          <div>
            <strong className="block">{p.titulo}</strong>
            <span className="text-[13px] text-muted">{p.detalle}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

const CUBETAS = ["Menos de 1 min", "1 a 5 min", "5 a 15 min", "15 a 60 min", "Más de 1 h", "Sin respuesta"];

export const filasDeEspera = (i: Informe) =>
  i.respuestas.reparto.map((n, k) => ({ nombre: CUBETAS[k], n, parte: de100(n, i.respuestas.total), color: k < 2 ? VERDE : k === 5 ? TINTA : ROJO }));

export function Respuestas({ i }: { i: Informe }) {
  const r = i.respuestas;
  const [meta, setMeta] = useState(5);
  const cumplidas = r.metas.find((m) => m.minutos === meta)?.cumplidas ?? null;
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted" role="group" aria-label="Tu meta de respuesta">
        Tu meta:
        {r.metas.map((m) => (
          <button key={m.minutos} type="button" aria-pressed={m.minutos === meta} onClick={() => setMeta(m.minutos)} className={cn("min-h-9 rounded-full border px-3", m.minutos === meta ? "border-foreground bg-foreground text-surface" : "border-border")}>
            {m.minutos < 60 ? `${m.minutos} min` : "1 h"}
          </button>
        ))}
      </div>
      <Kpis
        datos={[
          { titulo: "Primera respuesta", valor: tiempo(r.mediana), ...cambioTiempo(r.mediana, r.medianaAntes), pie: r.medianaAntes == null ? undefined : `antes ${tiempo(r.medianaAntes)}`, linea: serie(r.porDia) },
          { titulo: `Respondidas en ${meta < 60 ? `${meta} min` : "1 h"}`, valor: pct(cumplidas), pie: "tu meta" },
          { titulo: "El 10 % más lento", valor: tiempo(r.lento), pie: "tarda esto o más" },
          { titulo: "Sin respuesta", valor: num(r.sinRespuesta), pie: `de ${num(r.total)} mensajes por contestar` },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Bloque titulo="Cuánto esperaron" detalle="Cada vez que un cliente escribió" pose="meta">
          <Barras filas={r.total ? filasDeEspera(i) : []} />
        </Bloque>
        <Bloque titulo="Cuándo te escriben" detalle="Más rojo, más mensajes">
          <Calor columnas={FRANJAS} filas={DIAS.map((nombre, d) => ({ nombre, valores: r.calor[d] }))} />
        </Bloque>
      </div>
      <Bloque titulo="Dentro y fuera de horario" detalle="Horario de atención: lunes a sábado, de 8 a 6">
        <Tabla
          titulos={["Cuándo escribió el cliente", "Veces", "1.ª respuesta", "En 5 min", "Sin respuesta"]}
          filas={r.horario.map((h) => ({ clave: String(h.dentro), celdas: [<b key="t">{h.dentro ? "En horario de atención" : "Fuera de horario"}</b>, h.mensajes, tiempo(h.minutos), pct(h.en5), h.sinRespuesta] }))}
        />
      </Bloque>
      <Bloque titulo="Primera respuesta por día" detalle="En minutos. La línea punteada es el periodo anterior.">
        <Tiempos i={i} />
      </Bloque>
    </>
  );
}

function Tiempos({ i }: { i: Informe }) {
  const v = i.respuestas.porDia;
  const max = Math.max(1, i.respuestas.medianaAntes ?? 0, ...v.map((x) => x.valor ?? 0));
  const y = (n: number) => 100 - (n / max) * 90;
  const puntos = v.map((x, k) => (x.valor == null ? null : `${v.length > 1 ? (k / (v.length - 1)) * 600 : 300},${y(x.valor)}`)).filter(Boolean);
  if (!puntos.length) return <Vacio>Todavía no hay respuestas en estas fechas.</Vacio>;
  return (
    <figure>
      <svg viewBox="0 0 600 104" preserveAspectRatio="none" className="h-40 w-full" role="img" aria-label={`Primera respuesta por día, hasta ${max} minutos`}>
        {i.respuestas.medianaAntes != null ? <line x1="0" x2="600" y1={y(i.respuestas.medianaAntes)} y2={y(i.respuestas.medianaAntes)} stroke="currentColor" className="text-muted" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" /> : null}
        <polyline points={puntos.join(" ")} fill="none" stroke={ROJO} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="mt-1 flex justify-between text-[11px] text-muted">
        <span>{dia(v[0].cubo)}</span>
        <span>hasta {tiempo(max)}</span>
        <span>{dia(v[v.length - 1].cubo)}</span>
      </figcaption>
    </figure>
  );
}

export function Clientes({ i }: { i: Informe }) {
  const c = i.clientes;
  return (
    <>
      <Kpis
        datos={[
          { titulo: "Clientes nuevos", valor: num(c.nuevos), ...cambioPct(c.nuevos, i.general.nuevos.antes), linea: serie(i.general.nuevos.serie) },
          { titulo: "Volvieron a escribir", valor: num(c.volvieron), pie: c.escribieron ? `${de100(c.volvieron, c.escribieron)} de cada 100` : undefined },
          { titulo: "Quieren comprar", valor: num(c.quieren), pie: "preguntaron precio o quieren comprar" },
          { titulo: "Desde anuncios", valor: num(c.deAnuncios), pie: c.escribieron ? `${de100(c.deAnuncios, c.escribieron)} de cada 100` : undefined },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Bloque titulo="De dónde llegaron" detalle="Qué está trayendo clientes" pose="mapa">
          <Barras filas={barrasDe(c.fuentes)} />
        </Bloque>
        <Bloque titulo="Qué buscan" detalle="Marcados por la IA o tu equipo">
          <Barras filas={barrasDe(c.etiquetas, c.escribieron)} vacio="Aún no hay etiquetas en estas fechas." />
        </Bloque>
      </div>
      <Bloque titulo="Por país" detalle="Según el número de WhatsApp">
        <Barras filas={barrasDe(c.paises)} />
      </Bloque>
    </>
  );
}

export const filasDelEnvio = (i: Informe) => {
  const m = i.mensajes;
  return [
    { nombre: "Enviados", n: m.enviados, parte: m.enviados ? 100 : 0 },
    { nombre: "Entregados", n: m.entregados, parte: de100(m.entregados, m.enviados) },
    { nombre: "Leídos", n: m.leidos, parte: de100(m.leidos, m.enviados) },
    { nombre: "Chats que contestaron", n: m.chatsQueContestaron, parte: de100(m.chatsQueContestaron, m.chatsEscritos) },
  ];
};

export function Mensajes({ i }: { i: Informe }) {
  const m = i.mensajes;
  return (
    <>
      <Kpis
        datos={[
          { titulo: "Recibidos", valor: num(m.recibidos), ...cambioPct(m.recibidos, m.antes.recibidos), pie: antes(m.antes.recibidos), linea: m.porDia.map((d) => d.recibidos) },
          { titulo: "Enviados", valor: num(m.enviados), ...cambioPct(m.enviados, m.antes.enviados), pie: antes(m.antes.enviados), linea: m.porDia.map((d) => d.enviados) },
          { titulo: "Entregados", valor: m.enviados ? `${de100(m.entregados, m.enviados)} %` : "—", pie: `${num(m.entregados)} de ${num(m.enviados)}` },
          { titulo: "Leídos", valor: m.entregados ? `${de100(m.leidos, m.entregados)} %` : "—", ...cambioPuntos(m.entregados ? de100(m.leidos, m.entregados) : null, m.antes.entregados ? de100(m.antes.leidos, m.antes.entregados) : null), pie: "de los entregados" },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        <Bloque titulo="Qué pasó con lo que enviaste" detalle={`De ${num(m.enviados)} mensajes`} pose="cartero">
          <Barras filas={m.enviados ? filasDelEnvio(i) : []} />
        </Bloque>
        <Bloque titulo="No entregados" detalle="Y por qué">
          {m.fallidos.length ? (
            <Barras filas={barrasDe(m.fallidos.map((f) => ({ nombre: f.motivo, n: f.n })))} />
          ) : (
            <>
              <p className="py-1">
                <span className={chip(true)}>Todo llegó o va en camino</span>
              </p>
              <Nota>Cuando un mensaje no se entregue, aquí sale cuántos y por qué.</Nota>
            </>
          )}
        </Bloque>
      </div>
      <Bloque titulo="Tus difusiones" detalle="Cómo le fue a cada una. Solo cambian con las fechas y el canal">
        <TablaDeDifusiones i={i} />
      </Bloque>
    </>
  );
}

export function TablaDeDifusiones({ i }: { i: Informe }) {
  return (
    <Tabla
      titulos={["Difusión", "Enviadas", "Entregadas", "Leídas", "Respondieron", "Fallidas"]}
      vacio="No enviaste difusiones en estas fechas."
      filas={i.mensajes.difusiones.map((d) => ({ clave: d.id, celdas: [<b key="n">{d.name}</b>, d.sentCount, d.deliveredCount, pct(d.deliveredCount ? de100(d.readCount, d.deliveredCount) : null), d.repliedCount, d.failedCount] }))}
    />
  );
}

export function Podio({ personas }: { personas: PersonaDelEquipo[] }) {
  return (
    <div data-testid="podio" className="grid gap-4 md:grid-cols-3">
      {personas.slice(0, 3).map((p, n) => (
        <Card key={p.userId} className={cn(tarjeta, "relative p-4 text-center md:p-5", !n && "border-2 border-brand")}>
          <span className={cn("absolute top-3.5 left-4 font-display text-sm font-extrabold text-muted", !n && "rounded-full bg-brand px-2.5 py-0.5 text-white")}>{n + 1}.º</span>
          <div className="flex justify-center">
            <Avatar name={p.nombre} src={p.avatarUrl} size={52} />
          </div>
          <h3 className="mt-2 text-[15px] font-semibold">{p.nombre}</h3>
          <b className="block font-display text-[40px] leading-tight font-extrabold tabular">{p.contestadas}</b>
          <span className="text-sm text-muted">conversaciones respondidas</span>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full" style={{ width: `${p.parte ?? 0}%`, background: DE_PERSONA[n] }} />
          </div>
          <p className="mt-1.5 mb-3 text-xs text-muted">{p.parte ?? 0} % de lo que respondió el equipo</p>
          <dl className="grid grid-cols-3 gap-2 border-t border-border pt-3">
            {[
              ["Mensajes", num(p.mensajes)],
              ["1.ª respuesta", tiempo(p.minutos)],
              ["En 5 min", pct(p.en5)],
              ["Cerradas", p.cerradas],
              ["Esperando", p.esperando],
              ["Reasignadas", p.reasignadas],
            ].map(([t, v]) => (
              <div key={t}>
                <dt className="text-[11px] text-muted">{t}</dt>
                <dd className="font-semibold tabular">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      ))}
    </div>
  );
}

export function Comparaciones({ personas }: { personas: PersonaDelEquipo[] }) {
  const grupos = [
    { titulo: "Quién envió más mensajes", valor: (p: PersonaDelEquipo) => p.mensajes, texto: (v: number) => num(v) },
    { titulo: "Quién tarda más en contestar (menos es mejor)", valor: (p: PersonaDelEquipo) => p.minutos ?? 0, texto: (v: number) => tiempo(v) },
    { titulo: "Quién cerró más conversaciones", valor: (p: PersonaDelEquipo) => p.cerradas, texto: (v: number) => num(v) },
  ];
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {grupos.map((g) => {
        const max = Math.max(1, ...personas.map(g.valor));
        return (
          <div key={g.titulo} className="rounded-[18px] border border-border p-4">
            <p className="mb-1.5 text-[13px] font-semibold">{g.titulo}</p>
            {personas.map((p, n) => (
              <div key={p.userId} className="grid grid-cols-[64px_1fr_64px] items-center gap-2 py-1 text-[12.5px]">
                <span className="truncate">{p.nombre.split(" ")[0]}</span>
                <span className="h-2 overflow-hidden rounded-full bg-surface-2">
                  <span className="block h-full" style={{ width: `${(g.valor(p) / max) * 100}%`, background: DE_PERSONA[n % DE_PERSONA.length] }} />
                </span>
                <b className="text-right tabular">{g.texto(g.valor(p))}</b>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

export function TablaDelEquipo({ personas }: { personas: PersonaDelEquipo[] }) {
  return (
    <Tabla
      titulos={["Asesor", "Respondidas", "Mensajes", "1.ª respuesta", "En 5 min", "Cerradas", "Esperando", "Reasignadas"]}
      filas={personas.map((p) => ({
        clave: p.userId,
        celdas: [
          <span key="n" className="flex items-center gap-2.5">
            <Avatar name={p.nombre} src={p.avatarUrl} size={28} />
            {p.nombre}
          </span>,
          <b key="c">{p.contestadas}</b>,
          num(p.mensajes),
          tiempo(p.minutos),
          pct(p.en5),
          p.cerradas,
          p.esperando,
          p.reasignadas ? <span key="r" className={chip(false)}>{p.reasignadas}</span> : 0,
        ],
      }))}
    />
  );
}

export function Equipo({ i }: { i: Informe }) {
  const e = i.equipo;
  const conectado = Math.max(1, ...e.personas.map((p) => p.conectadoMinutos ?? 0));
  const cubos = i.general.porDia.map((d) => d.cubo);
  return (
    <>
      <div data-testid="lider" className="flex items-center justify-between gap-4 rounded-3xl bg-linear-115 from-[#201417] from-40% to-[#8c1418] px-5 py-4 text-white md:px-7 md:py-5">
        <div>
          <p className="text-sm text-[#f3c9cb]">Quién respondió más en estas fechas</p>
          <h2 className="max-w-[40ch] font-display text-[17px] leading-snug font-extrabold md:text-[22px]">{lider(i)}</h2>
        </div>
        <RedzyDeInforme pose="trofeo" className="md:size-[130px]" />
      </div>
      <Podio personas={e.personas} />
      <Comparaciones personas={e.personas} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Bloque titulo="Quién tiene qué ahora" detalle="Lo que está abierto en este momento">
          <Tabla
            titulos={["Ahora mismo", "Abiertas", "Esperan respuesta"]}
            filas={[
              ...e.personas.map((p) => ({ clave: p.userId, celdas: [<b key="n">{p.nombre}</b>, p.asignadas, p.esperando] })),
              { clave: "sin", celdas: [<b key="n">Sin asignar</b>, e.sinAsignar.asignadas, e.sinAsignar.esperando ? <span key="s" className={chip(false)}>{e.sinAsignar.esperando}</span> : 0] },
            ]}
          />
        </Bloque>
        <Bloque titulo="Tiempo conectado" detalle="Cuánto estuvo cada uno como disponible">
          {e.conectadoDesde ? (
            <>
              <Barras filas={e.personas.map((p, n) => ({ nombre: p.nombre, n: tiempo(p.conectadoMinutos ?? 0), parte: de100(p.conectadoMinutos ?? 0, conectado), color: DE_PERSONA[n % DE_PERSONA.length] }))} />
              <Nota>Se cuenta desde el {dia(e.conectadoDesde)}.</Nota>
            </>
          ) : (
            <Vacio>Se empieza a contar desde hoy, cuando cada persona cambie su disponibilidad.</Vacio>
          )}
        </Bloque>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        <Bloque titulo="Conversaciones respondidas por día" detalle="Quién contestó cada día">
          <Columnas
            datos={cubos.map((cubo, k) => ({ cubo, valores: e.personas.map((p) => p.porDia[k]?.valor ?? 0) }))}
            series={e.personas.map((p, n) => ({ nombre: p.nombre.split(" ")[0], color: DE_PERSONA[n % DE_PERSONA.length] }))}
          />
        </Bloque>
        <Bloque titulo="A qué horas contesta cada uno" detalle="Más rojo, más respuestas">
          <Calor columnas={FRANJAS} filas={e.personas.map((p) => ({ nombre: p.nombre.split(" ")[0], valores: p.horas }))} />
        </Bloque>
      </div>
      <Bloque titulo="Todo el equipo, lado a lado" testId="tabla-equipo">
        <TablaDelEquipo personas={e.personas} />
      </Bloque>
    </>
  );
}

export function IaYRedzy({ i }: { i: Informe }) {
  const ia = i.ia!;
  const total = i.general.conversaciones.valor ?? 0;
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <QuienRespondio i={i} />
        <Bloque titulo="La IA y Redzy" detalle="Trabajo que no tuvo que hacer una persona" pose="inventor">
          <Barras
            filas={[
              { nombre: "Atendidas sin una persona", n: ia.quien.ia, parte: de100(ia.quien.ia, total) },
              { nombre: "Tareas hechas por Redzy", n: ia.tareasRedzy, parte: ia.tareasRedzy ? 100 : 0, color: TINTA },
            ]}
          />
          <Nota>{ia.usoPorcentaje == null ? "Usas tu propia llave de IA." : `Usaste el ${ia.usoPorcentaje} % de la IA de tu plan.`} Esto es de toda la cuenta, sin filtros.</Nota>
        </Bloque>
      </div>
      <Bloque titulo="La IA y una persona" detalle="Conversaciones que la IA empezó y alguien del equipo siguió, cada día">
        <Columnas datos={ia.pasadasPorDia.map((d) => ({ cubo: d.cubo, valores: [d.valor] }))} series={[{ nombre: "Conversaciones", color: NARANJA }]} alto={110} />
      </Bloque>
    </>
  );
}

const hace = (fecha: string) => {
  const d = Math.floor((Date.now() - new Date(fecha).getTime()) / 86_400_000);
  return d < 1 ? "hoy" : d === 1 ? "ayer" : `hace ${d} días`;
};

export function Seguimiento({ i }: { i: Informe }) {
  const s = i.seguimiento;
  if (!s.analizados)
    return (
      <Bloque titulo="La IA todavía no ha leído estos chats" detalle="Lee cada noche las conversaciones que tuvieron mensajes nuevos, si tienes la IA encendida." pose="llamada" testId="seguimiento-vacio">
        <Vacio>Mañana verás aquí a quién escribir, qué problemas se repiten, cómo quedaron tus clientes y qué prometió tu equipo.</Vacio>
      </Bloque>
    );
  return (
    <>
      <Bloque titulo="Clientes a los que hay que hacer seguimiento" detalle="La IA los saca de las conversaciones y te dice qué hacer" pose="llamada" testId="seguimiento">
        <Tabla
          titulos={["Cliente", "Qué pasó", "Último mensaje", "Lo que sugiere la IA", ""]}
          vacio="No hay nadie pendiente."
          filas={s.lista.map((x) => ({
            clave: x.conversationId,
            celdas: [
              <b key="n">{x.nombre ?? "Cliente"}</b>,
              <span key="q" className="block max-w-72 whitespace-normal">{x.que}</span>,
              hace(x.ultimo),
              <span key="s" className="block max-w-72 whitespace-normal">{x.sugerencia ?? "—"}</span>,
              <Link key="a" href={`/bandeja/${x.conversationId}`} className={cn(chip(true), "inline-flex min-h-9 items-center")}>
                Escribirle
              </Link>,
            ],
          }))}
        />
      </Bloque>
      <div className="grid gap-4 lg:grid-cols-2">
        <Bloque titulo="Problemas frecuentes" detalle="Lo que más se repite en los chats" pose="bombero">
          <Barras filas={barrasDe(s.problemas.map((p) => ({ nombre: PROBLEMA[p.clave] ?? p.clave, n: p.n })))} vacio="La IA no vio problemas." />
        </Bloque>
        <Bloque titulo="Cómo quedaron tus clientes" detalle="Según lo que escribieron" pose="globos">
          <Partida
            partes={[
              { nombre: "contentos", n: s.animo.contentos, color: VERDE },
              { nombre: "neutros", n: s.animo.neutros, color: NARANJA },
              { nombre: "molestos", n: s.animo.molestos, color: ROJO },
            ]}
          />
        </Bloque>
      </div>
      <Bloque titulo="Lo que tu equipo prometió" detalle="Para que nada se quede sin cumplir" pose="lista">
        <dl className="grid grid-cols-3 gap-2">
          {[
            ["promesas vencidas", s.promesas.vencidas, "text-danger"],
            ["pendientes", s.promesas.pendientes, ""],
            ["cumplidas", s.promesas.cumplidas, "text-success"],
          ].map(([t, v, color]) => (
            <div key={t} className="flex flex-col-reverse">
              <dt className="text-xs text-muted">{t}</dt>
              <dd className={cn("font-display text-2xl font-extrabold tabular", String(color))}>{v}</dd>
            </div>
          ))}
        </dl>
        {s.promesas.lista.length ? (
          <ul className="mt-3 border-t border-border pt-1">
            {s.promesas.lista.map((p) => (
              <li key={p.conversationId}>
                <Link href={`/bandeja/${p.conversationId}`} className="flex min-h-11 items-center justify-between gap-3 border-t border-border text-sm first:border-t-0">
                  <span className="min-w-0 truncate">
                    <b>{p.nombre ?? "Cliente"}</b> · {p.promesa}
                  </span>
                  {p.vencida ? <span className={chip(false)}>vencida</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <Nota>La IA anota lo que tu equipo promete en el chat, por ejemplo «mañana te envío la cotización».</Nota>
      </Bloque>
    </>
  );
}
