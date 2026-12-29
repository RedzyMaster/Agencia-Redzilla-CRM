"use client";

import Link from "next/link";
import { ArrowRight, ChevronRight, Loader2 } from "lucide-react";
import { cn, initials } from "@/lib/utils";
import type { FilaRedzy, RespuestaRedzy } from "../api/redzy.service";
import { useRedzy } from "../store/redzy.store";
import { GloboRedzy } from "./globo-redzy";

/** Las filas que son de alguien llevan sus iniciales; una etapa o un cambio, no. */
const CON_INICIALES: FilaRedzy["kind"][] = ["chat", "contact", "followup", "member"];
const COLUMNAS = ["", "grid-cols-1", "grid-cols-2", "grid-cols-3"];
const ANCHO = ["", "", "col-span-2", "col-span-3"];

/** «$ 1.200 · 3 ventas» y «4 min»: lo que acompaña a la cifra va en chico. */
function partir(valor: number | string): [string, string] {
  const texto = String(valor);
  const punto = texto.indexOf(" · ");
  const corte = punto >= 0 ? punto : texto.endsWith(" min") ? texto.length - 4 : -1;
  // El espacio que las separa se escribe aparte: así la unidad puede pasar entera al renglón siguiente.
  return corte < 0 ? [texto, ""] : [texto.slice(0, corte), texto.slice(corte + 1)];
}

/** Lo que se cuenta va en negrita («8 personas», «3 siguen»). Una fecha, «últimos 7 días» o lo que va entre «», no. */
const CUENTAS = /(?<![\d.,])(\d+ (?:personas?|chats?|conversaciones|conversación|ventas?|tareas?|cambios?|contactos?|seguimientos?)(?!\p{L})|\d+(?= (?:siguen?|más|a un asesor|vencidos?|de hoy|próximos?|les? escribió)(?!\p{L}))|(?<=Encontré )\d+)/u;

function conCuentasEnNegrita(frase: string) {
  // Los nombres que puso la persona (una etiqueta, una búsqueda) van entre «»: no se tocan.
  return frase.split(/(«[^»]*»)/).flatMap((parte, i) =>
    i % 2 ? [parte] : parte.split(CUENTAS).map((trozo, j) => (j % 2 ? <strong key={`${i}-${j}`}>{trozo}</strong> : trozo)),
  );
}

function Cifras({ cifras }: { cifras: RespuestaRedzy["figures"] }) {
  const n = cifras.length;
  // Con un valor largo (dinero) tres columnas no alcanzan en el celular; con uno enorme, ni dos.
  const largo = Math.max(0, ...cifras.map((f) => partir(f.value)[0].length));
  const columnas = n < 2 || largo > 12 ? 1 : n === 2 || n === 4 || largo > 7 ? 2 : 3;
  const sueltas = n % columnas;
  return (
    <dl className={cn("grid gap-px bg-border", COLUMNAS[columnas])}>
      {cifras.map((f, i) => {
        const [grande, resto] = partir(f.value);
        return (
          <div key={f.label} data-testid="redzy-cifra" className={cn("flex min-w-0 flex-col justify-between bg-surface px-3.5 pt-3 pb-2.5", i === n - 1 && sueltas > 0 && ANCHO[columnas - sueltas + 1])}>
            <dt className="text-xs break-words text-muted">{f.label}</dt>
            <dd className={cn("font-display mt-px leading-[1.15] font-bold tracking-[-0.01em] [overflow-wrap:anywhere]", grande.length > 11 ? "text-lg" : grande.length > 7 ? "text-[22px]" : "text-[28px]", f.tone === "alert" && "text-[#c4242a] dark:text-red-400")}>
              {grande}
              {resto ? " " : null}
              {resto ? <small className="inline-block font-sans text-sm font-normal tracking-normal text-muted">{resto}</small> : null}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Un enlace de lado a lado al pie de la tarjeta: a la Bandeja o a Informes. Cierra el chat y navega sin recargar. */
function IrA({ href, label }: { href: string; label: string }) {
  const cerrar = useRedzy((s) => s.cerrar);
  return (
    <Link href={href} onClick={cerrar} className="flex min-h-11 items-center justify-between gap-2 border-t border-border pr-3 pl-3.5 text-sm font-semibold hover:bg-surface-2">
      {label}
      <ArrowRight aria-hidden className="size-[18px] shrink-0" />
    </Link>
  );
}

function Fila({ fila }: { fila: FilaRedzy }) {
  const cerrar = useRedzy((s) => s.cerrar);
  return (
    <li data-testid="redzy-fila" className="flex min-h-[62px] items-center gap-2.5 border-t border-border py-2 pr-2 pl-3.5">
      {CON_INICIALES.includes(fila.kind) ? (
        <span aria-hidden className="grid size-[38px] shrink-0 place-items-center rounded-full bg-surface-2 text-[13px] font-semibold">
          {initials(fila.title)}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold break-words">{fila.title}</p>
        {fila.detail ? <p className="text-[13px] break-words text-muted">{fila.detail}</p> : null}
      </div>
      {fila.href ? (
        <Link href={fila.href} onClick={cerrar} aria-label={`Abrir ${fila.title}`} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-[10px] border border-border pr-2 pl-3 text-sm font-semibold hover:bg-surface-2">
          Abrir
          <ChevronRight aria-hidden className="size-4" />
        </Link>
      ) : null}
    </li>
  );
}

/** Lo que Redzy contesta: la frase, y en una tarjeta las cifras, la lista, la nota y a dónde ir. */
export function RespuestaDeRedzy({ respuesta: r, cargandoMas, errorMas, alVerMas }: { respuesta: RespuestaRedzy; cargandoMas: boolean; errorMas: string | null; alVerMas: () => void }) {
  const lista = r.list?.items.length ? r.list : null;
  return (
    <div data-testid="redzy-respuesta" className="flex flex-col gap-2">
      <GloboRedzy>
        {conCuentasEnNegrita(r.sentence)}
        {r.periodLabel ? <small className="mt-0.5 block text-xs text-muted">Periodo: {r.periodLabel}</small> : null}
      </GloboRedzy>
      {r.figures.length || lista || r.note || r.link ? (
        <div className="overflow-hidden rounded-[14px] border border-border bg-surface">
          {r.figures.length ? <Cifras cifras={r.figures} /> : null}
          {lista ? (
            <>
              <h3 className={cn("px-3.5 pt-2.5 pb-1.5 text-[13px] font-semibold", r.figures.length && "border-t border-border")}>
                {lista.title.split(" · ")[0]}
                {lista.title.includes(" · ") ? <span className="font-normal text-muted"> · {lista.title.split(" · ").slice(1).join(" · ")}</span> : null}
                {lista.total !== null && lista.total > lista.items.length ? <span className="font-normal text-muted"> · {lista.items.length} de {lista.total}</span> : null}
              </h3>
              <ul>
                {lista.items.map((fila) => (
                  <Fila key={fila.key} fila={fila} />
                ))}
              </ul>
              {lista.more?.kind === "page" ? (
                <button type="button" onClick={alVerMas} disabled={cargandoMas} className="flex min-h-11 w-full items-center justify-center gap-2 border-t border-border text-sm font-semibold hover:bg-surface-2 disabled:opacity-50">
                  {cargandoMas ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
                  Ver más
                </button>
              ) : null}
              {errorMas ? <p className="border-t border-border px-3.5 py-2 text-[13px]">{errorMas}</p> : null}
              {lista.more?.kind === "link" ? <IrA href={lista.more.href} label={lista.more.label} /> : null}
            </>
          ) : null}
          {r.note ? <p className="border-t border-border px-3.5 py-2 text-[13px] text-muted">{r.note}</p> : null}
          {r.link ? <IrA href={r.link.href} label={r.link.label} /> : null}
        </div>
      ) : null}
    </div>
  );
}
