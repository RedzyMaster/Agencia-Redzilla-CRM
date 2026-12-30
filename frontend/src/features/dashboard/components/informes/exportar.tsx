"use client";

import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import type { Informe, PersonaDelEquipo } from "../../api/analytics.service";
import { rangoEnTexto } from "../resumen/fechas";
import { barrasDe, Barras, Columnas, de100, num, pct, ROJO, tiempo } from "./piezas";
import { filasDeEspera, filasDelEnvio, TablaDeDifusiones } from "./pestanas";
import { cambioPct, cambioPuntos, cambioTiempo, consejos, frase, lider } from "./textos";

const ANCHO = 794;
const TINTA = "#18181b";

/** Excel en español separa con punto y coma, y necesita la marca UTF-8 para las tildes. */
export function csvDelEquipo(personas: PersonaDelEquipo[]) {
  const celda = (v: unknown) => {
    const t = String(v ?? "");
    // Un nombre que empiece por = + - @ se abriría en Excel como fórmula.
    return `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replaceAll('"', '""')}"`;
  };
  const filas = [
    ["Asesor", "Conversaciones respondidas", "% del equipo", "Mensajes", "Primera respuesta (min)", "% en 5 min", "Cerradas", "Esperando", "Reasignadas", "Minutos conectado"],
    ...personas.map((p) => [p.nombre, p.contestadas, p.parte, p.mensajes, p.minutos, p.en5, p.cerradas, p.esperando, p.reasignadas, p.conectadoMinutos]),
  ];
  return `\uFEFF${filas.map((f) => f.map(celda).join(";")).join("\r\n")}`;
}

function descargar(nombre: string, contenido: string) {
  const url = URL.createObjectURL(new Blob([contenido], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}

/** Las hojas salen siempre en claro, también con el CRM en tema oscuro. */
const CLARO = {
  "--color-foreground": TINTA,
  "--color-muted": "#6b6b73",
  "--color-border": "#e9e7e4",
  "--color-surface": "#ffffff",
  "--color-surface-2": "#f4f3f1",
  colorScheme: "light",
  color: TINTA,
  background: "#fff",
} as React.CSSProperties;

function Hoja({ pagina, pie, children }: { pagina: number; pie: string; children: ReactNode }) {
  return (
    <div className="hoja relative mx-auto mb-5 flex h-[1122px] w-[794px] flex-col gap-3 overflow-hidden p-11 text-[13px]" style={CLARO}>
      {children}
      <footer className="absolute right-11 bottom-6 left-11 flex justify-between border-t-2 border-[#e52228] pt-2 text-[11px] text-[#8b8b93]">
        <span>{pie}</span>
        <span>Página {pagina} de 3</span>
      </footer>
    </div>
  );
}

function Caja({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-[14px] border border-[#e9e7e4] p-4">
      <h3 className="mb-2.5 font-display text-[15px] font-extrabold">{titulo}</h3>
      {children}
    </section>
  );
}

function Cuatro({ datos }: { datos: [string, string, string?][] }) {
  return (
    <div className="grid grid-cols-4 gap-2.5">
      {datos.map(([t, v, c]) => (
        <div key={t} className="rounded-[14px] border border-[#e9e7e4] p-3">
          <p className="text-[11px] text-[#6b6b73]">{t}</p>
          <p className="font-display text-2xl font-extrabold">{v}</p>
          {c ? <p className="text-[11px] text-[#6b6b73]">{c}</p> : null}
        </div>
      ))}
    </div>
  );
}

const Seccion = ({ children }: { children: ReactNode }) => <h2 className="border-l-[5px] border-[#e52228] pl-2.5 font-display text-xl font-extrabold">{children}</h2>;

export function VistaDelPdf({ i, cuenta, filtros, cerrar }: { i: Informe; cuenta: string; filtros: string; cerrar: () => void }) {
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const medir = () => setZoom(Math.min(1, (window.innerWidth - 24) / ANCHO));
    medir();
    const escape = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("resize", medir);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("resize", medir);
      window.removeEventListener("keydown", escape);
    };
  }, [cerrar]);

  const periodo = rangoEnTexto(i.periodo.desde, i.periodo.hasta);
  const pie = `${cuenta} · Informe del ${periodo}`;
  const g = i.general;
  const personas = i.equipo.personas.slice(0, 8);
  // La hoja es de tamaño fijo: caben los primeros del equipo (ya vienen ordenados).
  const enLaHoja = personas.slice(0, 5);

  return createPortal(
    <div className="informe-pdf fixed inset-0 z-[80] overflow-auto bg-[#2a2a2e]/95 p-3 md:p-5" role="dialog" aria-modal="true" aria-label="Vista previa del informe">
      <style>{`@media print{body>*:not(.informe-pdf){display:none!important}html,body{height:auto!important;overflow:visible!important;background:#fff!important}.informe-pdf{position:static!important;overflow:visible!important;padding:0!important;background:#fff!important}.informe-pdf .hojas{zoom:1!important}.informe-pdf .hoja{margin:0!important;page-break-after:always}.informe-pdf .acciones{display:none!important}@page{size:A4;margin:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`}</style>
      <div className="acciones sticky top-0 z-10 mb-3 flex flex-wrap justify-end gap-2">
        <Button variant="primary" className="h-11" onClick={() => window.print()} autoFocus>
          Guardar como PDF
        </Button>
        <Button variant="secondary" className="h-11" onClick={() => descargar(`equipo-${i.periodo.desde}-a-${i.periodo.hasta}.csv`, csvDelEquipo(i.equipo.personas))}>
          Descargar Excel
        </Button>
        <Button variant="secondary" className="h-11" onClick={cerrar}>
          Cerrar
        </Button>
      </div>
      <div className="hojas" style={{ zoom }}>
        <Hoja pagina={1} pie={pie}>
          <div className="-mx-11 -mt-11 flex items-center justify-between bg-linear-115 from-[#201417] from-45% to-[#a31519] px-11 py-6 text-white">
            <div>
              <Image src="/brand/logo-horizontal-white.png" alt="Redzilla" width={150} height={50} unoptimized className="mb-4 h-auto w-[150px]" />
              <p className="text-[#f3c9cb]">
                {cuenta} · {periodo}
              </p>
              <h1 className="font-display text-[34px] leading-none font-extrabold">
                Informe de
                <br />
                <span className="text-[#ff6a6f]">atención</span>
              </h1>
            </div>
            <Image src="/redzy/informes/carpeta.webp" alt="" width={140} height={140} unoptimized />
          </div>
          <p className="text-xs text-[#6b6b73]">Filtros: {filtros}</p>
          <p className="font-display text-[17px] leading-snug font-extrabold">{frase(i)}</p>
          <Cuatro
            datos={[
              ["Conversaciones", num(g.conversaciones.valor), cambioPct(g.conversaciones.valor, g.conversaciones.antes).cambio],
              ["Clientes nuevos", num(g.nuevos.valor), cambioPct(g.nuevos.valor, g.nuevos.antes).cambio],
              ["Primera respuesta", tiempo(g.minutos.valor), cambioTiempo(g.minutos.valor, g.minutos.antes).cambio],
              ["Respondidas en 5 min", pct(g.en5.valor), cambioPuntos(g.en5.valor, g.en5.antes).cambio],
            ]}
          />
          <Caja titulo="Conversaciones por día">
            <Columnas alto={110} datos={g.porDia.map((d) => ({ cubo: d.cubo, valores: [d.nuevos, d.antiguos] }))} series={[{ nombre: "Clientes nuevos", color: ROJO }, { nombre: "Ya eran clientes", color: TINTA }]} />
          </Caja>
          <div className="grid grid-cols-2 gap-2.5">
            <Caja titulo="Quién respondió">
              <Barras
                filas={[
                  { nombre: "La IA sola", n: g.quien.ia, parte: de100(g.quien.ia, g.conversaciones.valor ?? 0) },
                  { nombre: "La IA y una persona", n: g.quien.paso, parte: de100(g.quien.paso, g.conversaciones.valor ?? 0) },
                  { nombre: "Tu equipo", n: g.quien.equipo, parte: de100(g.quien.equipo, g.conversaciones.valor ?? 0) },
                  { nombre: "Sin respuesta", n: g.quien.sin, parte: de100(g.quien.sin, g.conversaciones.valor ?? 0) },
                ]}
              />
            </Caja>
            <Caja titulo="Cuánto esperaron">
              <Barras filas={i.respuestas.total ? filasDeEspera(i) : []} />
            </Caja>
          </div>
        </Hoja>
        <Hoja pagina={2} pie={pie}>
          <Seccion>Clientes</Seccion>
          <Cuatro datos={[["Clientes nuevos", num(i.clientes.nuevos)], ["Volvieron a escribir", num(i.clientes.volvieron)], ["Quieren comprar", num(i.clientes.quieren)], ["Desde anuncios", num(i.clientes.deAnuncios)]]} />
          <div className="grid grid-cols-2 gap-2.5">
            <Caja titulo="De dónde llegaron">
              <Barras filas={barrasDe(i.clientes.fuentes)} />
            </Caja>
            <Caja titulo="Qué buscan">
              <Barras filas={barrasDe(i.clientes.etiquetas, i.clientes.escribieron)} />
            </Caja>
          </div>
          <Seccion>Mensajes y difusiones</Seccion>
          <Cuatro datos={[["Recibidos", num(i.mensajes.recibidos)], ["Enviados", num(i.mensajes.enviados)], ["Entregados", num(i.mensajes.entregados)], ["Leídos", num(i.mensajes.leidos)]]} />
          <Caja titulo="Qué pasó con lo que enviaste">
            <Barras filas={i.mensajes.enviados ? filasDelEnvio(i) : []} />
          </Caja>
          <Caja titulo="Tus difusiones">
            <TablaDeDifusiones i={{ ...i, mensajes: { ...i.mensajes, difusiones: i.mensajes.difusiones.slice(0, 4) } }} />
          </Caja>
        </Hoja>
        <Hoja pagina={3} pie={pie}>
          <Seccion>Tu equipo</Seccion>
          <p className="font-display text-[15px] font-extrabold">{lider(i)}</p>
          <Caja titulo="Todo el equipo, lado a lado">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="text-left text-[#8b8b93]">
                  {["Asesor", "Respondidas", "Mensajes", "1.ª respuesta", "En 5 min", "Cerradas", "Esperando", "Reasignadas"].map((t) => (
                    <th key={t} className="py-1 font-medium">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {enLaHoja.map((p) => (
                  <tr key={p.userId} className="border-t border-[#eee]">
                    {[p.nombre, p.contestadas, num(p.mensajes), tiempo(p.minutos), pct(p.en5), p.cerradas, p.esperando, p.reasignadas].map((v, k) => (
                      <td key={k} className="py-2">
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {personas.length > enLaHoja.length ? <p className="pt-1 text-[11px] text-[#8b8b93]">Y {personas.length - enLaHoja.length} más: el equipo completo sale en el Excel.</p> : null}
          </Caja>
          <Caja titulo="Conversaciones respondidas">
            <Barras filas={enLaHoja.map((p) => ({ nombre: p.nombre, n: p.contestadas, parte: p.parte ?? 0 }))} />
          </Caja>
          <Caja titulo="Qué hacer el próximo mes">
            {consejos(i).map((c, n) => (
              <p key={c.titulo} className="border-t border-[#eee] py-2 first:border-t-0">
                <b>
                  {n + 1}. {c.titulo}.
                </b>{" "}
                <span className="text-[#6b6b73]">{c.detalle}</span>
              </p>
            ))}
          </Caja>
        </Hoja>
      </div>
    </div>,
    document.body,
  );
}
