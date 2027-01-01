"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Aviso, Card, Skeleton } from "@/components/ui/primitives";
import { useTemplates } from "@/features/inbox/hooks/use-inbox";
import { enLista } from "@/features/inbox/lib/plantillas";
import { cn } from "@/lib/utils";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { useBarra } from "@/features/shell/store/barra.store";
import { useChannels } from "@/features/settings/hooks/use-settings";
import { useAlRechazarPermiso, useDifusion } from "../hooks/use-broadcasts";
import { useOpcionesDeAudiencia } from "../hooks/use-opciones-audiencia";
import { useCrearDifusion, useVistaPrevia } from "../hooks/use-nueva-difusion";
import { audienciaDe, BORRADOR_VACIO, borradorDeDefinicion, canalesDeEnvio, conArchivo, claveDePlantilla, definicionDe, faltasDeDatos, hayDatos, hayFechaInvalida, huecosConColumna, instanteEnColombia, plantillasDelCanal, reconciliarOrigenes, type Borrador } from "../lib/borrador";
import { errorDeEnvio } from "../lib/errores";
import { AntesDeEnviar } from "./antes-de-enviar";
import { PasoAudiencia } from "./paso-audiencia";
import { PasoDatos } from "./paso-datos";
import { PasoPlantilla } from "./paso-plantilla";
import { impedimento, PasoRevisar, type Cuando } from "./paso-revisar";
import { Encabezado } from "@/features/shell/components/encabezado";
import { entero, personas, tarjeta } from "./piezas";

const PASOS = ["Plantilla", "Contenido", "Personas", "Enviar"] as const;

/**
 * Asistente de cuatro pasos. No hay borradores: todo vive en esta pantalla y no se guarda nada (ni en el servidor ni en
 * el navegador) hasta que se envía o se programa.
 */
export function AsistenteDifusion() {
  // Al cambiar de cuenta empieza todo de cero: ni los filtros ni la plantilla de la otra cuenta sirven en esta.
  const cuenta = useActiveAccount()?.id;
  return <Arranque key={cuenta ?? "sin-cuenta"} />;
}

/** Con qué empieza: en blanco, con lo que traiga la dirección (D1), repitiendo otra o escribiendo a un grupo suyo. */
function Arranque() {
  const enlace = useSearchParams();
  const repetir = enlace.get("repetir");
  const de = enlace.get("de");
  const origen = useDifusion(repetir ?? de);
  if ((repetir || de) && origen.isPending) return <div role="status" aria-label="Cargando"><Skeleton className="h-64 rounded-2xl" /></div>;

  let inicial: Borrador = BORRADOR_VACIO;
  let aviso: string | null = null;
  if (repetir && origen.data) {
    inicial = borradorDeDefinicion(origen.data.definition);
    const conLista = "importId" in origen.data.definition.audience;
    const conColumna = Object.values(origen.data.definition.variables).some((v) => v.kind === "COLUMN");
    if (conLista || conColumna) aviso = "La lista que subiste esa vez no se copia: súbela otra vez y revisa los datos del mensaje.";
  } else if (de && origen.data) {
    const grupo = enlace.get("grupo") === "UNANSWERED" ? "UNANSWERED" : "UNREAD";
    inicial = { ...BORRADOR_VACIO, name: `${origen.data.name} · seguimiento`.slice(0, 80), channelId: origen.data.definition.channelId, modo: "DIFUSION", otraId: de, grupo };
  } else {
    const etiqueta = enlace.get("etiqueta");
    inicial = { ...BORRADOR_VACIO, name: enlace.get("nombre")?.slice(0, 80) ?? "", tagIds: etiqueta ? [etiqueta] : [], modo: enlace.get("seguimiento") ? "SEGUIMIENTO" : "FILTROS" };
  }
  if ((repetir || de) && origen.error) aviso = "No pudimos traer la difusión anterior. Puedes armar esta desde cero.";

  return (
    <Asistente inicial={inicial} aviso={aviso} />
  );
}

function Asistente({ inicial, aviso }: { inicial: Borrador; aviso: string | null }) {
  const router = useRouter();
  const ayuda = useBarra((st) => st.activas.ayuda);
  const [paso, setPaso] = useState(0);
  const [b, setB] = useState<Borrador>(inicial);
  const [cuando, setCuando] = useState<Cuando>("AHORA");
  // La casilla vale solo para la difusión que se tenía a la vista al marcarla: si cambia algo, hay que volver a marcarla.
  const [marcada, setMarcada] = useState<string | null>(null);
  const [filtroQuitado, setFiltroQuitado] = useState(false);
  const [avisoDeCasilla, setAvisoDeCasilla] = useState(false);
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("");
  const [errorDeHora, setErrorDeHora] = useState<string | null>(null);
  const [errorDeEnvio_, setErrorDeEnvio] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  // Subida o confirmación del archivo en curso: mientras dura no se avanza, no se retrocede ni se cambia a «todos».
  const [cargaOcupada, setCargaOcupada] = useState(false);
  // El envío falló porque la carga del archivo ya no existe.
  const [envioConCargaPerdida, setEnvioConCargaPerdida] = useState(false);
  const cambiar = useCallback((cambios: Partial<Borrador>) => setB((antes) => ({ ...antes, ...cambios })), []);

  const canales = useChannels();
  const plantillas = useTemplates();
  const canal = canalesDeEnvio(canales.data).find((c) => c.id === b.channelId);
  const plantilla = plantillasDelCanal(plantillas.data, canal).find((t) => claveDePlantilla(t) === b.plantilla);
  const definicion = useMemo(() => definicionDe(b, plantilla), [b, plantilla]);
  const firmaDeDefinicion = useMemo(() => JSON.stringify(definicion), [definicion]);
  const consentimiento = marcada !== null && marcada === firmaDeDefinicion;
  const setConsentimiento = (v: boolean) => setMarcada(v ? firmaDeDefinicion : null);
  const programada = cuando === "PROGRAMAR" ? instanteEnColombia(fecha, hora) : null;
  // La fecha solo cambia la tarifa del costo estimado: se consulta aparte, sin apagar los botones ni desmarcar la casilla.
  const conFecha = useMemo(() => (definicion && programada ? { ...definicion, at: programada } : null), [definicion, programada]);
  const opciones = useOpcionesDeAudiencia();
  const vistaPrevia = useVistaPrevia(definicion, paso >= 2);
  const conTarifa = useVistaPrevia(conFecha, paso === 3 && !!conFecha);
  const crear = useCrearDifusion();
  const alRechazar = useAlRechazarPermiso();

  // Un filtro guardado en la pantalla que ya no existe (etiqueta borrada, responsable desactivado) se quita, y se avisa.
  const { cargando: cargandoOpciones, error: falloOpciones, opciones: lista } = opciones;
  // Se ajusta al pintar (sin esperar a un efecto), para que ni un cuadro salga con un filtro que no existe.
  if (!cargandoOpciones && !falloOpciones) {
    const vigentes = (ids: string[], l: { id: string }[]) => ids.filter((id) => l.some((o) => o.id === id));
    const nuevos = { tagIds: vigentes(b.tagIds, lista.etiquetas), stageIds: vigentes(b.stageIds, lista.etapas), ownerIds: vigentes(b.ownerIds, lista.responsables), channelIds: vigentes(b.channelIds, lista.numeros) };
    if (nuevos.tagIds.length !== b.tagIds.length || nuevos.stageIds.length !== b.stageIds.length || nuevos.ownerIds.length !== b.ownerIds.length || nuevos.channelIds.length !== b.channelIds.length) {
      setB({ ...b, ...nuevos });
      setFiltroQuitado(true);
    }
  }

  // Una llave por definición enviada: la misma si se repite igual (red caída, doble pulsación), nueva si cambia algo.
  const llave = useRef<{ firma: string; key: string } | null>(null);
  const enviando = useRef(false);
  const terminado = useRef(false);

  const conDatos = hayDatos(b);
  useEffect(() => {
    if (!conDatos) return;
    const avisar = (e: BeforeUnloadEvent) => {
      if (terminado.current) return;
      e.preventDefault();
    };
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [conDatos]);

  if (canales.isPending || plantillas.isPending) return <div role="status" aria-label="Cargando"><Skeleton className="h-64 rounded-2xl" /></div>;

  const faltas1 = [...(b.name.trim() ? [] : ["el nombre de la difusión"]), ...(b.channelId ? [] : ["el número de WhatsApp"]), ...(plantilla ? [] : ["la plantilla"])];
  const faltas2 = plantilla ? faltasDeDatos(plantilla, b) : [];
  const tieneAudiencia = !!audienciaDe(b);
  const conColumna = plantilla && !conArchivo(b) ? huecosConColumna(plantilla, b) : [];
  const faltas3 = hayFechaInvalida(b) ? ["revisar la fecha del filtro"] : cargaOcupada ? ["esperar a que termine de subir o confirmar el archivo"] : conColumna.length ? [`cambiar ${conColumna.length === 1 ? `el dato «${conColumna[0]}»` : `los datos ${conColumna.map((h) => `«${h}»`).join(", ")}`} (sale${conColumna.length === 1 ? "" : "n"} de una columna del archivo) o volver a «Subir lista»`] : faltas2.length ? faltas2 : conArchivo(b) && b.lectura ? ["confirmar el archivo (o quitarlo)"] : !tieneAudiencia ? [b.modo === "DIFUSION" ? "elegir la difusión" : "elegir al menos un filtro, subir un archivo o elegir «Todos»"] : !vistaPrevia.listo || !vistaPrevia.data ? ["contar los contactos"] : [];
  const faltas = [faltas1, faltas2, faltas3][paso] ?? [];
  const puedeSeguir = faltas.length === 0 && (paso !== 0 || !!plantilla);

  /** La carga del archivo ya no existe: se quita (sin llamar al servidor, ya no hay nada que descartar) y se vuelve a la audiencia para subirlo otra vez. */
  const quitarArchivoPerdido = () => {
    setB((antes) => ({ ...antes, modo: "ARCHIVO", lectura: null, archivo: null, origenes: reconciliarOrigenes(antes.origenes, null) }));
    setErrorDeEnvio(null);
    setEnvioConCargaPerdida(false);
    setPaso(2);
  };

  const salir = () => (conDatos ? setSaliendo(true) : router.push("/difusiones"));

  const enviar = (at?: string) => {
    if (enviando.current || !definicion) return;
    const firma = JSON.stringify({ definicion, at: at ?? null });
    if (llave.current?.firma !== firma) llave.current = { firma, key: crypto.randomUUID() };
    enviando.current = true;
    setErrorDeEnvio(null);
    setEnvioConCargaPerdida(false);
    crear.mutate(
      { ...definicion, consent: true, requestKey: llave.current.key, ...(at ? { at } : {}) },
      {
        onSuccess: () => {
          terminado.current = true;
          toast.success(at ? "Difusión programada" : "Difusión enviada");
          router.push("/difusiones");
        },
        onError: (e) => {
          alRechazar(e);
          const r = errorDeEnvio(e);
          setErrorDeEnvio(r.texto);
          setEnvioConCargaPerdida(!!r.cargaPerdida);
          setConfirmando(false);
          if (r.nuevaLlave) llave.current = null;
        },
        onSettled: () => {
          enviando.current = false;
        },
      },
    );
  };

  const alEnviarAhora = () => {
    setErrorDeEnvio(null);
    if (!consentimiento) return setAvisoDeCasilla(true);
    setConfirmando(true);
  };

  const alProgramar = () => {
    setErrorDeEnvio(null);
    if (!consentimiento) return setAvisoDeCasilla(true);
    const at = fecha && hora ? instanteEnColombia(fecha, hora) : null;
    if (!at) return setErrorDeHora("Elige la fecha y la hora para programar la difusión.");
    // Si es el mismo envío que ya se intentó (la misma llave), que decida el servidor: pudo haber quedado registrado.
    const repite = llave.current?.firma === JSON.stringify({ definicion, at });
    if (!repite && new Date(at).getTime() <= Date.now()) return setErrorDeHora("Esa fecha y hora ya pasó. Elige una futura.");
    setErrorDeHora(null);
    enviar(at);
  };

  const contada = vistaPrevia.listo ? vistaPrevia.data : undefined;
  const vista = contada && { ...contada, cost: (conFecha ? conTarifa.data?.cost : undefined) ?? contada.cost };
  const destinatarios = vista?.recipients ?? 0;
  const sePuede = !!vista && !impedimento(vista) && !vistaPrevia.calculando && !crear.isPending;

  return (
    <div className="space-y-4">
      <Encabezado
        seccion="Crear"
        titulo="Nueva"
        resalte="difusión"
        volver={{ href: "/difusiones", nombre: "Difusiones" }}
        acciones={
          <Button type="button" variant="secondary" onClick={salir} disabled={crear.isPending}>
            Cancelar
          </Button>
        }
      />
      <ol aria-label="Pasos" className="grid grid-cols-4 gap-2">
        {PASOS.map((nombre, i) => (
          <li key={nombre} aria-current={i === paso ? "step" : undefined} className={cn("flex min-w-0 flex-col items-center gap-1 rounded-2xl border bg-surface px-1 py-2 text-center text-[11px] font-bold md:flex-row md:gap-2.5 md:px-3 md:py-2.5 md:text-left md:text-sm", i === paso ? "border-brand bg-brand-soft/50" : "border-border")}>
            <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center rounded-full text-[12px]", i === paso ? "bg-brand text-brand-foreground" : i < paso ? "bg-success text-white" : "bg-surface-2")}>
              {i < paso ? <Check className="size-4" /> : i + 1}
            </span>
            <span className="min-w-0 break-words">{nombre}</span>
          </li>
        ))}
      </ol>

      {aviso ? <Aviso tone="warning">{aviso}</Aviso> : null}
      {filtroQuitado ? <Aviso>Quitamos un filtro que ya no existe. Revisa la audiencia antes de enviar.</Aviso> : null}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 gap-3.5">
          {paso === 0 ? <PasoPlantilla borrador={b} onCambio={cambiar} /> : null}
          {paso === 1 && plantilla ? <PasoDatos plantilla={plantilla} borrador={b} onCambio={cambiar} /> : null}
          {paso === 2 ? <PasoAudiencia borrador={b} onCambio={cambiar} vista={vista} calculando={vistaPrevia.calculando} error={vistaPrevia.error} onReintentar={vistaPrevia.reintentar} hayAudiencia={tieneAudiencia} ocupado={cargaOcupada} onOcupado={setCargaOcupada} huecosConColumna={conColumna} onQuitarArchivo={quitarArchivoPerdido} /> : null}
          {paso === 3 && plantilla && canal ? (
            <PasoRevisar
              borrador={b}
              plantilla={plantilla}
              nombreDelCanal={canal.name}
              vista={vista}
              error={vistaPrevia.error}
              onReintentar={vistaPrevia.reintentar}
              consentimiento={consentimiento}
              onConsentimiento={(v) => {
                setConsentimiento(v);
                if (v) setAvisoDeCasilla(false);
              }}
              avisoDeCasilla={avisoDeCasilla}
              cuando={cuando}
              onCuando={(v) => {
                setCuando(v);
                setErrorDeHora(null);
              }}
              fecha={fecha}
              hora={hora}
              onFecha={(v) => {
                setFecha(v);
                setErrorDeHora(null);
              }}
              onHora={(v) => {
                setHora(v);
                setErrorDeHora(null);
              }}
              errorDeEnvio={errorDeEnvio_}
              cargaPerdida={envioConCargaPerdida}
              onQuitarArchivo={quitarArchivoPerdido}
              errorDeHora={errorDeHora}
            />
          ) : null}

          {/* Con «Ayuda» encendida, los botones flotantes ocupan la esquina de abajo a la derecha: la barra les deja ese ancho para que no tapen «Siguiente». */}
          <Card data-testid="barra-del-asistente" className={cn(tarjeta, "flex flex-wrap items-center justify-between gap-3 p-3", ayuda && "md:pr-20")}>
            <Button type="button" variant="secondary" disabled={paso === 0 || crear.isPending || cargaOcupada} onClick={() => setPaso(paso - 1)}>
              <ChevronLeft aria-hidden /> Atrás
            </Button>
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-2">
              {paso < 3 && faltas.length ? (
                <p id="falta-para-seguir" className="min-w-0 text-[12.5px] break-words text-muted">
                  Falta: {enLista(faltas)}
                </p>
              ) : null}
              {paso < 3 ? (
                <Button type="button" variant="primary" disabled={!puedeSeguir} aria-describedby={faltas.length ? "falta-para-seguir" : undefined} onClick={() => setPaso(paso + 1)}>
                  Siguiente <ChevronRight aria-hidden />
                </Button>
              ) : cuando === "PROGRAMAR" ? (
                <Button type="button" variant="primary" disabled={!sePuede} loading={crear.isPending} onClick={alProgramar}>
                  Programar
                </Button>
              ) : (
                <Button type="button" variant="primary" disabled={!sePuede} onClick={alEnviarAhora}>
                  {vista ? `Enviar a ${personas(destinatarios)}` : "Enviar"}
                </Button>
              )}
            </div>
          </Card>
        </div>
        <AntesDeEnviar borrador={b} plantilla={plantilla} vista={vista} />
      </div>

      <Dialog
        open={confirmando}
        onOpenChange={(abierto) => !abierto && !crear.isPending && setConfirmando(false)}
        title={`¿Enviar ahora a ${entero(destinatarios)} ${destinatarios === 1 ? "persona" : "personas"}?`}
        description="Los mensajes empiezan a salir enseguida. Podrás cancelar lo que falte, pero lo que ya salió no se puede recoger."
        footer={
          <>
            <Button variant="ghost" disabled={crear.isPending} onClick={() => setConfirmando(false)}>
              Volver
            </Button>
            <Button variant="primary" loading={crear.isPending} onClick={() => enviar()}>
              Sí, enviar ahora
            </Button>
          </>
        }
      />

      <Dialog
        open={saliendo}
        onOpenChange={setSaliendo}
        title="¿Salir sin enviar?"
        description="Esta difusión no se guarda: si sales ahora, tendrás que empezar de nuevo."
        footer={
          <>
            <Button variant="ghost" onClick={() => setSaliendo(false)}>
              Seguir editando
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                terminado.current = true;
                router.push("/difusiones");
              }}
            >
              Salir sin guardar
            </Button>
          </>
        }
      />
    </div>
  );
}
