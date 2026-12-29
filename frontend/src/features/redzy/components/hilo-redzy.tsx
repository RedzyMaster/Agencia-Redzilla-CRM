"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useConversacionRedzy, type TurnoRedzy } from "../store/conversacion.store";
import { GloboRedzy, PASTILLA } from "./globo-redzy";
import { turnoPendiente } from "./pendiente";
import { PropuestaDeRedzy } from "./propuesta-redzy";
import { RespuestaDeRedzy } from "./respuesta-redzy";
import { TrabajandoRedzy } from "./trabajando-redzy";

interface Acciones {
  /** Id del turno de la propuesta que se está haciendo. */
  ejecutando: string | null;
  alAprobar: (turnoId: string) => void;
  alCancelar: (turnoId: string) => void;
  alElegirEjemplo: (ejemplo: string) => void;
}

function Contenido({ turno, esperando, ocupado, ejecutando, alAprobar, alCancelar, alElegirEjemplo }: Acciones & { turno: TurnoRedzy; esperando: boolean; ocupado: boolean }) {
  const { consultar, reintentar, verMas } = useConversacionRedzy.getState();
  switch (turno.tipo) {
    case "respuesta":
      return <RespuestaDeRedzy respuesta={turno.respuesta} cargandoMas={turno.cargandoMas} errorMas={turno.errorMas} alVerMas={() => void verMas(turno.id)} />;
    case "propuesta":
      return (
        <PropuestaDeRedzy
          mensaje={turno.mensaje}
          items={turno.items}
          viva={turno.viva}
          ejecutando={ejecutando === turno.id}
          ocupado={ocupado}
          alAprobar={() => alAprobar(turno.id)}
          alCancelar={() => alCancelar(turno.id)}
        />
      );
    case "pregunta":
      return (
        <>
          <GloboRedzy>{turno.mensaje}</GloboRedzy>
          {turno.opciones.length ? (
            <div className="flex flex-wrap gap-2">
              {turno.opciones.map((o) => (
                <button key={o.label} type="button" className={PASTILLA} disabled={ocupado} onClick={() => consultar(o.label, o.query)}>
                  {o.label}
                </button>
              ))}
            </div>
          ) : null}
          {/* Suelta lo pendiente: el hilo queda y lo siguiente que se escriba va solo. */}
          {esperando ? (
            <Button variant="secondary" size="lg" className="h-11 self-start rounded-xl" onClick={() => alCancelar(turno.id)} disabled={ocupado}>
              Cancelar
            </Button>
          ) : null}
        </>
      );
    case "no-sabe":
      return (
        <>
          <GloboRedzy>{turno.mensaje}</GloboRedzy>
          <div className="flex flex-wrap gap-2">
            {turno.ejemplos.map((e) => (
              <button key={e} type="button" className={PASTILLA} onClick={() => alElegirEjemplo(e)}>
                {e}
              </button>
            ))}
          </div>
        </>
      );
    case "negada":
      return <GloboRedzy>{turno.mensaje}</GloboRedzy>;
    case "hecho":
      return (
        <GloboRedzy>
          {turno.hechos.map((h) => (
            <p key={h.actionId}>{h.message}</p>
          ))}
        </GloboRedzy>
      );
    case "error":
      return (
        <>
          <GloboRedzy alerta>{turno.mensaje}</GloboRedzy>
          {turno.peticion ? (
            <button type="button" className={`${PASTILLA} self-start`} disabled={ocupado} onClick={() => reintentar(turno.id)}>
              Reintentar
            </button>
          ) : null}
        </>
      );
  }
}

/**
 * El hilo del chat. Es la región viva del panel: está siempre, también vacío (entonces muestra la bienvenida), y lo que
 * entra en él se anuncia a los lectores de pantalla.
 */
export function HiloRedzy({ bienvenida, ...acciones }: Acciones & { bienvenida: ReactNode }) {
  const turnos = useConversacionRedzy((s) => s.turnos);
  const enVuelo = useConversacionRedzy((s) => s.enVuelo);
  const ocupado = !!enVuelo || !!acciones.ejecutando;
  // Al reintentar, «Trabajando…» ocupa el lugar del turno que falló; si no, va al final.
  const reintentado = turnos.find((t) => t.id === enVuelo?.id);
  const alFinal = ocupado && !reintentado;
  const pendiente = turnoPendiente(turnos)?.id;
  return (
    <div
      data-testid="redzy-hilo"
      role="log"
      aria-live="polite"
      aria-label="Conversación con Redzy"
      className={turnos.length ? "flex grow flex-col gap-2.5 px-3.5 py-4 [&>:first-child]:mt-auto" : "flex flex-col"}
    >
      {turnos.length
        ? turnos.map((t, i) => {
            const ultimo = reintentado ? t === reintentado : !alFinal && i === turnos.length - 1;
            return (
              <div key={t.id} data-testid="redzy-turno" data-de={t.de} data-redzy-ultimo={ultimo || undefined} className="flex min-w-0 flex-col gap-2">
                {t.de === "persona" ? (
                  <p className="max-w-[86%] self-end rounded-[18px_18px_4px_18px] bg-foreground px-3.5 py-2.5 text-[15px] leading-snug break-words whitespace-pre-wrap text-background">{t.texto}</p>
                ) : t === reintentado ? (
                  <TrabajandoRedzy />
                ) : (
                  <>
                    <Contenido turno={t} esperando={t.id === pendiente} ocupado={ocupado} {...acciones} />
                    {t.aviso ? <GloboRedzy>{t.aviso}</GloboRedzy> : null}
                    {/* Los atajos son para la pregunta siguiente: solo bajo lo último que dijo Redzy. */}
                    {i === turnos.length - 1 && t.tipo === "respuesta" && t.respuesta.chips.length ? (
                      <div className="flex flex-wrap gap-2">
                        {t.respuesta.chips.map((c) => (
                          <button key={c.label} type="button" data-testid="redzy-atajo" className={PASTILLA} disabled={ocupado} onClick={() => useConversacionRedzy.getState().consultar(c.label, c.query)}>
                            {c.label}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            );
          })
        : bienvenida}
      {alFinal ? (
        <div data-redzy-ultimo className="flex flex-col">
          <TrabajandoRedzy />
        </div>
      ) : null}
    </div>
  );
}
