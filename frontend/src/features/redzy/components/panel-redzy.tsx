"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { HojaInferior } from "@/components/ui/hoja-inferior";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { redzyService, type ResultadoRedzy } from "../api/redzy.service";
import { useDictado } from "../hooks/use-dictado";
import { duenoActual, useConversacionRedzy } from "../store/conversacion.store";
import { useRedzy } from "../store/redzy.store";
import { AvisoDeshacer, SEGUNDOS_DEL_AVISO } from "./aviso-deshacer";
import { BienvenidaRedzy } from "./bienvenida-redzy";
import { CabeceraRedzy, type EstadoRedzy } from "./cabecera-redzy";
import { CajaRedzy } from "./caja-redzy";
import { EscenarioRedzy, type PoseRedzy } from "./escenario-redzy";
import { HiloRedzy } from "./hilo-redzy";
import { ListaAcciones } from "./lista-acciones";
import { conRespuesta, pedidoPendiente } from "./pendiente";

const PESTANAS = { conversacion: "Conversación", historial: "Lo que hizo Redzy" } as const;
type Pestana = keyof typeof PESTANAS;

/** Botón sobre el escenario oscuro, del tamaño del dedo. */
const SOBRE_OSCURO = "flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-[10px] text-sm font-semibold hover:bg-[#2c2c31] focus-visible:outline-2 focus-visible:outline-white";

/** Con poca altura (celular acostado) el escenario grande dejaría la caja de escribir fuera de la hoja. */
const PANTALLA_BAJA = "(max-height: 620px)";
function alCambiarDeAlto(avisar: () => void) {
  const consulta = window.matchMedia(PANTALLA_BAJA);
  consulta.addEventListener("change", avisar);
  return () => consulta.removeEventListener("change", avisar);
}
const esBaja = () => window.matchMedia(PANTALLA_BAJA).matches;

/** Baja hasta el turno marcado; si es más alto que la zona, se ve desde su comienzo. */
function mostrarElUltimo(zona: HTMLElement | null) {
  const destino = zona?.querySelector("[data-redzy-ultimo]");
  if (zona && destino) zona.scrollBy(0, destino.getBoundingClientRect().top - zona.getBoundingClientRect().top - 8);
}

/**
 * El panel de Redzy: un chat. Se le pregunta o se le pide una tarea escribiendo, dictando o tocando; lo que cambia algo
 * solo se hace tras el «Sí, hazlo».
 */
export function PanelRedzy() {
  // Lo que el panel recuerda (lo escrito, el «Deshacer», lo que está haciendo) es de una persona en una cuenta: si cambia
  // cualquiera de las dos, se monta de nuevo en blanco.
  const dueno = useSession(duenoActual);
  return <PanelDeUnDueno key={dueno} />;
}

function PanelDeUnDueno() {
  const abierto = useRedzy((s) => s.abierto);
  const cerrar = useRedzy((s) => s.cerrar);
  const qc = useQueryClient();
  const turnos = useConversacionRedzy((s) => s.turnos);
  const enVuelo = useConversacionRedzy((s) => s.enVuelo);
  const nombre = useSession((s) => s.user?.name.split(" ")[0] ?? "");
  const cuenta = useActiveAccount();
  const rol = cuenta?.role ?? "VIEWER";
  const [texto, setTexto] = useState("");
  const [pestana, setPestana] = useState<Pestana>("conversacion");
  const [ejecutando, setEjecutando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ turnoId: string; hechos: ResultadoRedzy[]; hasta: number } | null>(null);
  /** Lo que se intentó mandar y no cupo junto con lo anterior. */
  const [noCupo, setNoCupo] = useState<string | null>(null);
  const [zona, setZona] = useState<HTMLDivElement | null>(null);
  // El reconocimiento entrega lo último después de pararlo: ya enviado, no debe volver a llenar la caja.
  const dictando = useRef(false);
  const dictado = useDictado((dicho) => {
    if (dictando.current) setTexto(dicho);
  });

  const ocupado = !!enVuelo || !!ejecutando;
  const ultimo = turnos.at(-1);
  const terminado = ultimo?.de === "redzy" && ultimo.tipo === "hecho";
  const pose: PoseRedzy = ocupado ? "trabaja" : !ultimo ? "saluda" : terminado ? "celebra" : "atiende";
  const esperaSi = turnos.some((t) => t.de === "redzy" && t.tipo === "propuesta" && t.viva && t.items.some((i) => i.approved));
  const estado: EstadoRedzy = ocupado ? "trabajando" : terminado ? "hecho" : esperaSi ? "espera" : "listo";
  const enConversacion = pestana === "conversacion";
  /** Lo que quedó esperando una respuesta: lo que se escriba se junta con ello. */
  const pendiente = pedidoPendiente(turnos);
  const baja = useSyncExternalStore(alCambiarDeAlto, esBaja, () => false);
  const vacio = enConversacion && !turnos.length;
  const conEscenario = vacio && !baja;
  const saludo = `¡Hola, ${nombre}!`;

  // Baja hasta lo último al abrir, al llegar un turno y al hacer algo.
  useLayoutEffect(() => mostrarElUltimo(zona), [zona, turnos.length, ejecutando, pestana]);
  // Y al empezar a buscar. Al terminar, solo si se buscaba la respuesta de abajo (reintentarla no agrega turnos):
  // reintentar algo de más arriba deja la vista en ello.
  const buscando = useRef<string | null>(null);
  const idDelUltimo = ultimo?.id;
  useLayoutEffect(() => {
    if (enVuelo || (buscando.current && buscando.current === idDelUltimo)) mostrarElUltimo(zona);
    buscando.current = enVuelo?.id ?? null;
  }, [zona, enVuelo, idDelUltimo]);

  function pararDictado() {
    dictando.current = false;
    dictado.parar();
  }
  function empezarDictado() {
    dictando.current = true;
    dictado.empezar();
  }
  function alCambiar(v: boolean) {
    if (v) return;
    pararDictado();
    setPestana("conversacion");
    cerrar();
  }
  function nuevaConversacion() {
    pararDictado();
    setTexto("");
    setNoCupo(null);
    setAviso(null);
    useConversacionRedzy.getState().nueva();
  }

  function enviar() {
    const dicho = texto.trim();
    if (dicho.length < 2 || ocupado) return;
    pararDictado();
    const hilo = useConversacionRedzy.getState();
    // Lo pendiente de un hilo ajeno no se une a lo que se escribe (el almacén lo vacía al enviar).
    const anterior = hilo.dueno === duenoActual() ? pedidoPendiente(hilo.turnos) : null;
    const completo = anterior ? conRespuesta(anterior, dicho) : dicho;
    if (completo === null) return setNoCupo(dicho);
    if (hilo.enviar(dicho, completo)) setTexto("");
  }

  async function hacerlo(turnoId: string) {
    const hilo = useConversacionRedzy.getState();
    const turno = hilo.turnos.find((t) => t.id === turnoId);
    // Una propuesta de otra persona u otra cuenta no se ejecuta.
    if (ejecutando || hilo.dueno !== duenoActual() || turno?.de !== "redzy" || turno.tipo !== "propuesta" || !turno.viva) return;
    const aprobadas = turno.items.filter((i) => i.approved);
    setEjecutando(turnoId);
    const hechos: ResultadoRedzy[] = [];
    let fallo: string | null = null;
    try {
      for (const item of aprobadas) {
        // Si entre una acción y otra cambian la persona o la cuenta, lo que falta no se hace: saldría con la cuenta nueva.
        if (hilo.dueno !== duenoActual()) break;
        hechos.push(await redzyService.ejecutar(item.approved!));
      }
    } catch (e) {
      fallo = e instanceof ApiError ? e.message : "Algo falló al hacerlo. No se completó todo.";
    }
    // Lo que sí se hizo sale de lo pendiente: un nuevo «Sí, hazlo» solo intenta lo que faltó.
    const completadas = new Set(aprobadas.slice(0, hechos.length));
    hilo.actualizar(turnoId, (t) => (t.tipo === "propuesta" ? { ...t, viva: fallo !== null, items: t.items.filter((i) => !completadas.has(i)) } : t));
    if (hechos.length) {
      hilo.agregar({ tipo: "hecho", hechos }, turnoId);
      setAviso((a) => ({ turnoId, hechos: [...(a?.turnoId === turnoId ? a.hechos : []), ...hechos], hasta: Date.now() + SEGUNDOS_DEL_AVISO * 1000 }));
      void qc.invalidateQueries();
    }
    if (fallo) hilo.agregar({ tipo: "error", mensaje: fallo }, turnoId);
    setEjecutando(null);
  }

  const botonCerrar = (
    <button type="button" onClick={() => alCambiar(false)} aria-label="Cerrar" className={SOBRE_OSCURO}>
      <X aria-hidden className="size-5" />
    </button>
  );

  const encabezado = (
    <>
      {conEscenario ? (
        <EscenarioRedzy pose={pose} saludo={saludo} acciones={botonCerrar} />
      ) : (
        <CabeceraRedzy
          pose={pose}
          estado={estado}
          acciones={
            <>
              {turnos.length ? (
                <button type="button" onClick={nuevaConversacion} disabled={!!ejecutando} aria-label="Nueva conversación" className={cn(SOBRE_OSCURO, "px-3 disabled:opacity-50")}>
                  <Plus aria-hidden className="size-4" />
                  Nueva
                </button>
              ) : null}
              {botonCerrar}
            </>
          }
        />
      )}
      {/* La hoja clara se monta sobre el escenario y lleva las pestañas. */}
      <div role="tablist" aria-label="Redzy" className="relative z-[3] -mt-[18px] flex gap-[22px] rounded-t-[18px] border-b border-border bg-surface px-4 pt-1 dark:border-t">
        {(Object.keys(PESTANAS) as Pestana[]).map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            id={`redzy-pestana-${p}`}
            aria-selected={pestana === p}
            aria-controls="redzy-contenido"
            onClick={() => setPestana(p)}
            className={cn("-mb-px min-h-11 border-b-2 text-sm font-semibold", pestana === p ? "border-brand text-foreground" : "border-transparent text-muted hover:text-foreground")}
          >
            {PESTANAS[p]}
          </button>
        ))}
      </div>
    </>
  );

  const pie = enConversacion ? (
    <>
      {aviso ? <AvisoDeshacer key={aviso.hasta} hechos={aviso.hechos} hasta={aviso.hasta} /> : null}
      {pendiente && noCupo === texto.trim() ? (
        <p role="alert" className="mb-2 rounded-lg bg-warning/15 px-3 py-2 text-sm">
          Junto con lo anterior queda muy largo. Dímelo más corto, o toca «Nueva» y pídemelo en una sola frase.
        </p>
      ) : null}
      {dictado.error ? (
        <p role="alert" className="mb-2 rounded-lg bg-warning/15 px-3 py-2 text-sm">
          {dictado.error}
        </p>
      ) : null}
      <CajaRedzy
        texto={texto}
        alCambiar={setTexto}
        alEnviar={enviar}
        ocupado={ocupado}
        placeholder={pendiente ? "Respóndele a Redzy" : "Pregúntale o pídele algo"}
        dictado={{ disponible: dictado.disponible, escuchando: dictado.escuchando, empezar: empezarDictado, parar: dictado.parar }}
      />
    </>
  ) : undefined;

  return (
    <HojaInferior
      open={abierto}
      onOpenChange={alCambiar}
      title="Redzy"
      description="Pregúntale por tu cuenta o pídele una tarea."
      encabezado={encabezado}
      footer={pie}
      sinRelleno
      refContenido={setZona}
      // Con el chat vacío el escenario toma el alto que sobra; con conversación, lo toma el hilo.
      clases={conEscenario ? { encabezado: "flex flex-auto flex-col", contenido: "flex-initial" } : { contenido: cn("flex flex-col", enConversacion && !vacio && "bg-chat-bg bandeja-puntos") }}
      className="max-md:h-dvh max-md:max-h-dvh max-md:rounded-none md:inset-x-auto md:right-6 md:bottom-6 md:mx-0 md:h-[min(820px,90dvh)] md:w-[420px] md:rounded-2xl md:border-b"
    >
      <div id="redzy-contenido" role="tabpanel" aria-labelledby={`redzy-pestana-${pestana}`} className={cn("flex shrink-0 grow flex-col", !enConversacion && "px-4 py-3")}>
        {enConversacion ? (
          <HiloRedzy
            ejecutando={ejecutando}
            alAprobar={(id) => void hacerlo(id)}
            alCancelar={(id) => useConversacionRedzy.getState().actualizar(id, (t) => ({ ...t, viva: false }))}
            alElegirEjemplo={setTexto}
            bienvenida={<BienvenidaRedzy saludo={baja ? saludo : undefined} rol={rol} basico={cuenta?.basico} sinDictado={!dictado.disponible} alElegirEjemplo={setTexto} alPreguntar={(titulo, query) => useConversacionRedzy.getState().consultar(titulo, query)} />}
          />
        ) : (
          <ListaAcciones />
        )}
      </div>
    </HojaInferior>
  );
}
