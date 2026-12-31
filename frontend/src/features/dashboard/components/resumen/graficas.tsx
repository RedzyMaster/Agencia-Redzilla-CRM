"use client";

import { cn } from "@/lib/utils";

export const COLOR = { rojo: "var(--brand)", azul: "#2563eb", verde: "#0d9488", gris: "#a8a29e" };

/** Cuántas etiquetas de fecha caben sin montarse. */
const cadaCuantas = (n: number) => Math.max(1, Math.ceil(n / 8));

export function Columnas({ etiquetas, series, apiladas }: { etiquetas: string[]; series: { nombre: string; color: string; valores: number[] }[]; apiladas?: boolean }) {
  const total = (i: number) => series.reduce((s, x) => s + x.valores[i], 0);
  const max = Math.max(1, ...etiquetas.map((_, i) => (apiladas ? total(i) : Math.max(...series.map((s) => s.valores[i])))));
  const paso = cadaCuantas(etiquetas.length);
  return (
    <>
      <ul className="mb-2 flex flex-wrap gap-4 text-[12.5px] text-muted">
        {series.map((s) => (
          <li key={s.nombre} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} />
            {s.nombre}
          </li>
        ))}
      </ul>
      <div className="flex min-h-48 flex-1 gap-[3px] md:gap-2">
        {etiquetas.map((e, i) => {
          const texto = `${e}: ${series.map((s) => `${s.nombre} ${s.valores[i]}`).join(", ")}`;
          return (
            <div key={e} role="img" aria-label={texto} title={texto} className="flex min-w-0 flex-1 flex-col text-center">
              <div className={cn("flex flex-1 justify-center gap-0.5 border-b border-border", apiladas ? "flex-col-reverse items-center justify-start" : "items-end")}>
                {series.map((s) => (
                  <span key={s.nombre} className={cn(apiladas ? "w-3/5 max-w-10 shrink-0 first:rounded-none last-of-type:rounded-t" : "w-2/5 max-w-6 rounded-t")} style={{ height: `${(s.valores[i] / max) * 88}%`, background: s.color }} />
                ))}
                {apiladas && etiquetas.length <= 14 && total(i) ? <b className="text-xs tabular">{total(i)}</b> : null}
              </div>
              <span className="mt-1.5 h-4 text-[11px] whitespace-nowrap text-muted">{i % paso === 0 ? e : ""}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function Barras({ filas }: { filas: { nombre: string; valor: number; color: string; nota?: string }[] }) {
  const max = Math.max(1, ...filas.map((f) => f.valor));
  return (
    <ul className="space-y-3.5">
      {filas.map((f) => (
        <li key={f.nombre}>
          <div className="mb-1.5 flex justify-between gap-2 text-[13px]">
            <span>{f.nombre}</span>
            <span>
              <b className="tabular">{f.valor}</b>
              {f.nota ? <span className="ml-1 text-xs text-muted">{f.nota}</span> : null}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-surface-2">
            <div className="h-2.5 rounded-full" style={{ width: `${(f.valor / max) * 100}%`, background: f.color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Rosca({ partes, centro, bajo }: { partes: { nombre: string; valor: number; color: string }[]; centro: string; bajo: string }) {
  const total = partes.reduce((s, p) => s + p.valor, 0);
  const trozos = partes.map((p, i) => ({ ...p, largo: (p.valor / (total || 1)) * 100, antes: (partes.slice(0, i).reduce((s, x) => s + x.valor, 0) / (total || 1)) * 100 }));
  return (
    <div className="flex flex-1 flex-wrap content-center items-center justify-center gap-4">
      <svg viewBox="0 0 42 42" role="img" aria-label={`${centro} ${bajo}`} className="size-40">
        <circle cx={21} cy={21} r={15.9} fill="none" strokeWidth={6} className="stroke-surface-2" />
        {trozos
          .filter((t) => t.valor)
          .map((t) => (
            <circle key={t.nombre} cx={21} cy={21} r={15.9} fill="none" strokeWidth={6} stroke={t.color} strokeDasharray={`${Math.max(0.5, t.largo - 1.2)} ${101.2 - t.largo}`} strokeDashoffset={25 - t.antes} />
          ))}
        <text x={21} y={21.5} textAnchor="middle" className="fill-foreground font-display font-extrabold" style={{ fontSize: 7 }}>
          {centro}
        </text>
        <text x={21} y={27} textAnchor="middle" className="fill-muted" style={{ fontSize: 3.4 }}>
          {bajo}
        </text>
      </svg>
      <ul className="min-w-[190px] flex-1">
        {partes.map((p) => (
          <li key={p.nombre} className="flex min-h-9 items-center gap-2 border-t border-border text-sm first:border-t-0">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: p.color }} />
            <span className="min-w-0 flex-1 truncate">{p.nombre}</span>
            <b className="tabular">{p.valor}</b>
            <span className="w-10 text-right text-xs text-muted">{total ? Math.round((p.valor / total) * 100) : 0} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Minutos de respuesta por barra del rango. Las barras sin respuestas no tienen punto. */
export function Evolucion({ etiquetas, valores, texto }: { etiquetas: string[]; valores: (number | null)[]; texto: (min: number) => string }) {
  const max = Math.max(10, ...valores.map((v) => v ?? 0));
  const equis = (i: number) => (etiquetas.length > 1 ? 4 + (i / (etiquetas.length - 1)) * 92 : 50);
  const puntos = valores.map((v, i) => (v == null ? null : { x: equis(i), y: 100 - (v / max) * 92, v, e: etiquetas[i] })).filter((p) => p !== null);
  const paso = cadaCuantas(etiquetas.length);
  if (!puntos.length) return <p className="text-sm text-muted">Aún no hay respuestas en estas fechas.</p>;
  const linea = puntos.map((p) => `${p.x},${p.y}`).join(" ");
  return (
    <div className="flex min-h-48 flex-1 flex-col">
      <div className="relative ml-[4.5rem] flex-1">
        {/* Líneas guía con sus minutos, como en la maqueta. */}
        {[0, 1, 2, 3].map((i) => {
          const v = Math.round((max * i) / 3);
          return (
            <div key={i} className="absolute inset-x-0 border-t border-border" style={{ top: `${100 - (v / max) * 92}%` }}>
              <span className="absolute -left-[4.5rem] -translate-y-1/2 text-[11px] whitespace-nowrap text-muted">{texto(v)}</span>
            </div>
          );
        })}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full text-brand">
          <polygon points={`${puntos[0].x},100 ${linea} ${puntos[puntos.length - 1].x},100`} fill="currentColor" opacity={0.08} />
          <polyline points={linea} fill="none" stroke="currentColor" strokeWidth={3} vectorEffect="non-scaling-stroke" />
        </svg>
        {puntos.map((p) => (
          <span key={p.e} role="img" aria-label={`${p.e}: ${texto(p.v)}`} title={`${p.e}: ${texto(p.v)}`} className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-brand" style={{ left: `${p.x}%`, top: `${p.y}%` }} />
        ))}
      </div>
      {/* Cada fecha va debajo de su punto. */}
      <div className="relative mt-1.5 ml-[4.5rem] h-4 text-[11px] whitespace-nowrap text-muted">
        {etiquetas.map((e, i) =>
          i % paso === 0 ? (
            <span key={e} className="absolute -translate-x-1/2" style={{ left: `${equis(i)}%` }}>
              {e}
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const DIAS_LARGOS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const FRANJAS = [
  { corto: "Mañana", frase: "en la mañana" },
  { corto: "Mediodía", frase: "al mediodía" },
  { corto: "Tarde", frase: "en la tarde" },
  { corto: "Noche", frase: "en la noche" },
];

export function Calor({ horas }: { horas: number[][] }) {
  const max = Math.max(...horas.flat());
  if (!max) return <p className="text-sm text-muted">Cuando te escriban tus clientes, aquí verás a qué horas lo hacen más.</p>;
  const d = horas.findIndex((h) => h.includes(max));
  const f = horas[d].indexOf(max);
  return (
    <>
      <div className="grid grid-cols-[4rem_repeat(7,minmax(0,1fr))] items-center gap-1 text-[11.5px] text-muted md:grid-cols-[4.5rem_repeat(7,minmax(0,1fr))]">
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
                className={cn("h-9 rounded-lg", !dia[i] && "bg-surface-2")}
                style={dia[i] ? { background: `color-mix(in srgb, var(--brand) ${Math.round(15 + (dia[i] / max) * 85)}%, transparent)` } : undefined}
              />
            ))}
          </div>
        ))}
      </div>
      <p className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-[13px]">
        Tu mejor momento: <b>{DIAS_LARGOS[d]} {FRANJAS[f].frase}</b>. Ten a alguien pendiente.
      </p>
    </>
  );
}
