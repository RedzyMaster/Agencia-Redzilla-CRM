"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { fechaColombia, porcentajeTexto } from "../lib/formato";
import { CANCEL_REASON_LABEL, type Broadcast } from "../types";
import { EstadoDifusion } from "./estado-difusion";
import { dolares, entero, personas, tarjeta } from "./piezas";

const DIBUJO = { IMAGE: "🖼️", VIDEO: "🎬", DOCUMENT: "📄" } as const;

/** Los cuatro escalones: cuántos salieron y qué parte llegó, leyó y respondió. */
const PASOS = [
  { clave: "sent", titulo: "Enviados", conPorcentaje: false },
  { clave: "delivered", titulo: "Llegaron", conPorcentaje: true },
  { clave: "read", titulo: "Leyeron", conPorcentaje: true },
  { clave: "replied", titulo: "Respondieron", conPorcentaje: false },
] as const;

function Barra({ pct, className }: { pct: number; className?: string }) {
  return (
    <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-surface-2">
      <span className={cn("block h-full rounded-full bg-brand", className)} style={{ width: `${Math.min(100, pct)}%` }} />
    </span>
  );
}

export function FilaDifusion({ difusion: b, gasto, onCancel }: { difusion: Broadcast; gasto?: number; onCancel: (b: Broadcast) => void }) {
  const puedeCancelar = b.status === "SCHEDULED" || b.status === "SENDING";
  const motivo = b.status === "CANCELED" && b.cancelReason ? CANCEL_REASON_LABEL[b.cancelReason] : null;
  const sinNumeros = b.status === "SCHEDULED" || (b.status === "CANCELED" && b.counters.recipients === 0);
  const fecha = b.status === "SCHEDULED" ? b.scheduledAt : (b.startedAt ?? b.createdAt);
  const salieron = b.counters.recipients - b.counters.pending;
  return (
    <li>
      <Card className={cn(tarjeta, "grid grid-cols-[52px_minmax(0,1fr)] items-center gap-3 p-3.5 lg:grid-cols-[64px_minmax(0,1.3fr)_minmax(0,2fr)_auto] lg:gap-4 lg:p-4")}>
        <span aria-hidden className="grid size-[52px] place-items-center rounded-2xl bg-surface-2 text-2xl lg:size-16">
          {b.headerMedia ? DIBUJO[b.headerMedia] : "💬"}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <EstadoDifusion status={b.status} />
            <p className="font-semibold break-words">{b.name}</p>
          </div>
          <p className="mt-1 line-clamp-2 text-[12.5px] break-words text-muted">
            {fecha ? `${fechaColombia(fecha)}${b.status === "SCHEDULED" ? " (hora de Colombia)" : ""}` : null}
            {b.body ? ` · ${b.body}` : ""}
          </p>
          {gasto ? <p data-testid="gasto" className="text-[12.5px] font-semibold">Gastó {dolares(gasto)}</p> : null}
          {motivo ? (
            <p data-testid="motivo" className="text-[12.5px] text-muted">
              {motivo}
            </p>
          ) : null}
        </div>

        {sinNumeros ? (
          <p className="col-span-2 text-[13px] text-muted lg:col-span-1">{b.status === "SCHEDULED" ? "Los números aparecen cuando empiece el envío." : "No llegó a enviarse."}</p>
        ) : b.status === "SENDING" ? (
          <div className="col-span-2 lg:col-span-1">
            <p className="text-[13px] text-muted">
              {entero(salieron)} de {personas(b.counters.recipients)}
            </p>
            <Barra pct={b.counters.recipients ? (salieron / b.counters.recipients) * 100 : 0} className="bg-blue-600" />
          </div>
        ) : (
          <dl className="col-span-2 grid grid-cols-4 gap-2 lg:col-span-1 lg:gap-3">
            {PASOS.map((p) => (
              <div key={p.clave} data-stat={p.clave} className="min-w-0">
                <dt className="text-[11px] break-words text-muted lg:text-[11.5px]">{p.titulo}</dt>
                <dd className="text-base font-bold tabular">{p.conPorcentaje ? porcentajeTexto(b.percentages[p.clave]) : entero(b.counters[p.clave])}</dd>
                <Barra pct={p.clave === "sent" ? (b.counters.sent ? 100 : 0) : b.percentages[p.clave]} />
              </div>
            ))}
          </dl>
        )}

        <div className="col-span-2 flex flex-wrap justify-end gap-1.5 lg:col-span-1">
          {puedeCancelar ? (
            <Button variant="secondary" size="sm" onClick={() => onCancel(b)} aria-label={`Cancelar la difusión «${b.name}»`}>
              {b.status === "SENDING" ? "Detener" : "Cancelar"}
            </Button>
          ) : (
            <>
              <Button variant="primary" size="sm" asChild>
                <Link href={`/difusiones/${b.id}`} aria-label={`Ver la difusión «${b.name}»`}>
                  Ver
                </Link>
              </Button>
              <Button variant="secondary" size="sm" asChild>
                <Link href={`/difusiones/nueva?repetir=${b.id}`} aria-label={`Repetir la difusión «${b.name}»`}>
                  Repetir
                </Link>
              </Button>
            </>
          )}
        </div>
      </Card>
    </li>
  );
}
