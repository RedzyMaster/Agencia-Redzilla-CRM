"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeft, BookOpen, ChevronDown, Copy, MapPin, MessageCircle, Plus, Send, Smile, Trash2, type LucideIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Mascot } from "@/components/brand/brand";
import { Button } from "@/components/ui/button";
import { Card, Field, Input, Segmented, Select, Skeleton, Textarea } from "@/components/ui/primitives";
import { Dialog } from "@/components/ui/overlays";
import { useSession } from "@/features/auth/store/session.store";
import { useChannels } from "@/features/settings/hooks/use-settings";
import { cn } from "@/lib/utils";
import { agentesService, type Agente, type CambiosDeAgente } from "../api/agentes.service";
import { useAccionesDeAgente, useAgentes } from "../hooks/use-agentes";
import { ArchivosDelAgente } from "./archivos-del-agente";
import { ParaEnviar } from "./para-enviar";
import { QuePuedeHacer } from "./que-puede-hacer";
import { CuandoRespondeUnaPersona } from "./cuando-responde-una-persona";
import { Avanzado } from "./avanzado";
import { ChatDePrueba } from "./chat-de-prueba";
import { ErrorDeCarga } from "./agentes-lista";
import { ESTADOS, enLista, pasosQueFaltan } from "./estados-de-agente";

/** Con «+» y entre 8 y 15 cifras: sin el indicativo del país, el número del cliente nunca coincide. */
const numeroValido = (n: string) => /^\+[0-9 ()-]+$/.test(n) && /^\d{8,15}$/.test(n.replace(/\D/g, ""));
const enNumeros = (texto: string) =>
  texto
    .split(/[,\n]/)
    .map((n) => n.trim())
    .filter(Boolean);

/** Un paso ya completo llega plegado, para que se vea lo que falta; el primero siempre abre. */
function Paso({ n, titulo, icono: Icono, listo, opcional = false, children }: { n: number; titulo: string; icono: LucideIcon; listo: boolean; opcional?: boolean; children: ReactNode }) {
  const [abierto, setAbierto] = useState(n === 1 || (!listo && !opcional));
  return (
    <Card data-testid={`paso-${n}`} className="px-5">
      <details open={abierto} onToggle={(e) => setAbierto(e.currentTarget.open)}>
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
              <Icono className="size-5" aria-hidden />
            </span>
            <h3 className="text-[15px] font-semibold">
              {n}. {titulo}
            </h3>
          </span>
          <span className="flex items-center gap-2">
            <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", listo ? "bg-success/10 text-success" : opcional ? "bg-surface-2 text-muted" : "bg-warning/10 text-warning")}>{listo ? "Listo" : opcional ? "Opcional" : "Falta"}</span>
            <ChevronDown className={cn("size-4 text-muted transition-transform", abierto && "rotate-180")} aria-hidden />
          </span>
        </summary>
        <div className="space-y-3 pb-5">{children}</div>
      </details>
    </Card>
  );
}

interface Props {
  canEdit: boolean;
  volver: () => void;
  abrir: (id: string) => void;
}

export function AgenteEditor({ id, ...props }: Props & { id: string }) {
  const { data: agentes, isError, refetch } = useAgentes();
  const agente = agentes?.find((a) => a.id === id);
  if (!agentes && isError) return <ErrorDeCarga reintentar={() => void refetch()} />;
  if (!agentes) return <Skeleton className="h-96 rounded-2xl" />;
  if (!agente)
    return (
      <Card className="space-y-3 p-5">
        <p className="text-sm">Ese agente ya no existe.</p>
        <Button onClick={props.volver}>Ver los agentes</Button>
      </Card>
    );
  return <Formulario key={agente.id} agente={agente} agentes={agentes} {...props} />;
}

function Formulario({ agente, agentes, canEdit, volver, abrir }: Props & { agente: Agente; agentes: Agente[] }) {
  const { data: canales = [] } = useChannels();
  const acc = useSession((s) => s.activeAccountId);
  const { data: archivos = [] } = useQuery({ queryKey: ["ai", acc, "archivos", agente.id], queryFn: () => agentesService.files(agente.id), enabled: !!acc });
  const seEnvia = archivos.some((a) => a.use === "SEND" && !!a.whenToSend);
  const { guardar, duplicar, borrar } = useAccionesDeAgente();
  const [draft, setDraft] = useState<CambiosDeAgente>({});
  const [elegidos, setElegidos] = useState<string[] | null>(null);
  const [numeros, setNumeros] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState<"salir" | "borrar" | null>(null);

  const v = { ...agente, ...draft };
  const set = <K extends keyof CambiosDeAgente>(k: K, val: CambiosDeAgente[K]) =>
    setDraft((d) => {
      const nuevo = { ...d, [k]: val };
      // Volver a dejarlo como estaba no es un cambio.
      if (val === undefined || JSON.stringify(val) === JSON.stringify(agente[k])) delete nuevo[k];
      return nuevo;
    });
  const channelIds = elegidos ?? agente.channelIds;
  const cambiaronCanales = elegidos !== null && [...elegidos].sort().join() !== [...agente.channelIds].sort().join();
  const textoDeNumeros = numeros ?? agente.testPhones.map((n) => `+${n}`).join(", ");
  const listaDeNumeros = enNumeros(textoDeNumeros);
  const enPruebas = v.state === "TEST";
  // Fuera de «Pruebas» el campo no se ve: lo escrito allí ni se valida ni se envía.
  const cambiaronNumeros = enPruebas && numeros !== null && listaDeNumeros.map((n) => n.replace(/\D/g, "")).join() !== agente.testPhones.join();
  const sucio = Object.keys(draft).length > 0 || cambiaronCanales || cambiaronNumeros;
  // Los mismos límites que pide el servidor, dichos antes de guardar: un solo dato malo rechazaría todo el guardado.
  const numerosMal = !enPruebas || numeros === null ? null : listaDeNumeros.some((n) => !numeroValido(n)) ? "Escribe cada número con «+» y el indicativo del país." : listaDeNumeros.length > 10 ? "Puedes poner hasta 10 números." : null;
  const preguntasMal = draft.qualificationCriteria?.some((c) => c.key.length < 2 || c.question.trim().length < 3) ? "Completa cada pregunta: el dato y lo que Redzy debe preguntar." : null;

  // La barra avanza con lo que se va escribiendo, sin esperar a guardar.
  const faltan = pasosQueFaltan({ ...v, channelIds });
  const hechos = 3 - faltan.length;
  const nombreDeCanal = (id: string) => canales.find((c) => c.id === id)?.name ?? "";
  const duenoDe = (canalId: string) => agentes.find((a) => a.id !== agente.id && a.channelIds.includes(canalId));
  const quitados = channelIds.filter((c) => duenoDe(c));
  const estados: { value: Agente["state"]; label: string }[] = (["OFF", "TEST", "REVIEW", "ACTIVE"] as const).map((e) => ({ value: e, label: ESTADOS[e].etiqueta }));
  if (agente.state === "ASSIST") estados.push({ value: "ASSIST", label: ESTADOS.ASSIST.etiqueta });

  const enviar = () => {
    guardar.mutate(
      { id: agente.id, cambios: { ...draft, ...(cambiaronNumeros ? { testPhones: listaDeNumeros } : {}) }, channelIds: cambiaronCanales ? channelIds : undefined },
      {
        onSuccess: () => {
          setDraft({});
          setElegidos(null);
          setNumeros(null);
        },
      },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={() => (sucio ? setConfirmar("salir") : volver())}>
          <ArrowLeft /> Agentes
        </Button>
        {/* En el celular el chat queda debajo de los pasos: este botón lleva hasta él. */}
        <Button className="ml-auto lg:hidden" onClick={() => document.getElementById("chat-de-prueba")?.scrollIntoView({ behavior: "smooth" })}>
          <MessageCircle /> Probar en un chat
        </Button>
        {canEdit ? (
          <Button variant="primary" onClick={enviar} disabled={!sucio || !!numerosMal || !!preguntasMal || !v.name.trim()} loading={guardar.isPending}>
            Guardar cambios
          </Button>
        ) : null}
      </div>

      <Card className="space-y-3 p-4 sm:p-5">
        <div className="flex items-center gap-4" data-testid="cabecera-agente">
          <Mascot pose="trabajando" size={80} className="shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <h2 className="font-display text-xl font-bold break-words">{v.name || "Sin nombre"}</h2>
            <p className="text-[13px] text-muted">{faltan.length ? `Falta: ${enLista(faltan)}` : "Tiene todo lo necesario"}</p>
            <div role="progressbar" aria-label="Avance del agente" aria-valuemin={0} aria-valuemax={3} aria-valuenow={hechos} className="h-2 max-w-sm overflow-hidden rounded-full bg-surface-2">
              <div className={cn("h-full rounded-full transition-[width]", faltan.length ? "bg-brand" : "bg-success")} style={{ width: `${(hechos / 3) * 100}%` }} />
            </div>
          </div>
        </div>
        <Segmented label="Estado del agente" value={v.state} onChange={(e) => set("state", e === "ASSIST" ? undefined : e)} options={estados} disabled={!canEdit} className="max-w-full flex-wrap" />
        <p className="text-[13px] text-muted">{ESTADOS[v.state].que}</p>
        {v.state === "TEST" ? (
          <Field label="Números de prueba" hint="Con el indicativo del país, separados por coma. Ejemplo: +57 300 111 2233. Un chat sin teléfono, como el de la web, no puede ser de prueba.">
            <Input aria-label="Números de prueba" value={textoDeNumeros} onChange={(e) => setNumeros(e.target.value)} inputMode="tel" disabled={!canEdit} />
          </Field>
        ) : null}
        {numerosMal ? (
          <p role="alert" className="text-[13px] text-danger">
            {numerosMal}
          </p>
        ) : null}
        {enPruebas && !listaDeNumeros.length ? <p className="text-[13px] text-warning">Sin números, no le contesta a nadie.</p> : null}
        {preguntasMal ? (
          <p role="alert" className="text-[13px] text-danger">
            {preguntasMal}
          </p>
        ) : null}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-4">
          <Paso n={1} titulo="Cómo debe atender" icono={Smile} listo={!!v.instructions.trim()}>
            <Field label="Instrucciones">
              <Textarea aria-label="Instrucciones" value={v.instructions} onChange={(e) => set("instructions", e.target.value)} rows={5} maxLength={8000} placeholder="A quién atiende, qué ofrece y cuándo pasar a una persona." disabled={!canEdit} />
            </Field>
            <Field label="Tono de la marca">
              <Input aria-label="Tono de la marca" value={v.tone ?? ""} onChange={(e) => set("tone", e.target.value || null)} maxLength={300} placeholder="Cercano, profesional, tutea…" disabled={!canEdit} />
            </Field>
          </Paso>

          <Paso n={2} titulo="Qué debe saber" icono={BookOpen} listo={!!v.knowledgeBase.trim() || v.readFiles > 0}>
            <ArchivosDelAgente agenteId={agente.id} canEdit={canEdit} />
            <Field label="Base de conocimiento" hint="Servicios, precios, horarios, medios de pago, preguntas frecuentes. Redzy no inventa lo que no esté aquí.">
              <Textarea aria-label="Base de conocimiento" value={v.knowledgeBase} onChange={(e) => set("knowledgeBase", e.target.value)} rows={8} maxLength={60000} disabled={!canEdit} />
            </Field>
          </Paso>

          <Paso n={3} titulo="Qué puede enviar" icono={Send} listo={seEnvia} opcional>
            <ParaEnviar agenteId={agente.id} canEdit={canEdit} />
          </Paso>

          <Paso n={4} titulo="Dónde responde" icono={MapPin} listo={channelIds.length > 0}>
            {canales.length ? (
              <ul>
                {canales.map((c) => (
                  <li key={c.id}>
                    <label className="flex min-h-11 items-center gap-3 text-sm">
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 accent-brand"
                        checked={channelIds.includes(c.id)}
                        onChange={(e) => setElegidos(e.target.checked ? [...channelIds, c.id] : channelIds.filter((x) => x !== c.id))}
                        disabled={!canEdit}
                      />
                      <span className="min-w-0 break-words">{c.name}</span>
                      {duenoDe(c.id) ? <span className="text-xs text-muted">lo tiene {duenoDe(c.id)!.name}</span> : null}
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Todavía no tienes canales. Conéctalos en Configuración.</p>
            )}
            {cambiaronCanales && quitados.length ? (
              <p role="status" className="text-[13px] text-warning">
                {quitados.map((c) => `Al guardar, ${nombreDeCanal(c)} deja de atenderlo ${duenoDe(c)!.name}.`).join(" ")}
              </p>
            ) : null}
          </Paso>

          <QuePuedeHacer activas={v.actions ?? []} onChange={(a) => set("actions", a)} canEdit={canEdit} />

          <CuandoRespondeUnaPersona pausa={v.pauseOnHumanReply ?? true} onChange={(p) => set("pauseOnHumanReply", p)} canEdit={canEdit} />

          <Avanzado testId="mas-opciones" titulo="Más opciones" ayuda="Nombre, qué averiguar, espera, duplicar y borrar">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre con el que atiende">
                <Input aria-label="Nombre con el que atiende" value={v.name} onChange={(e) => set("name", e.target.value)} maxLength={40} disabled={!canEdit} />
              </Field>
              <Field label="Espera antes de responder" hint="Junta los mensajes seguidos">
                <Select aria-label="Espera antes de responder" value={v.replyDelaySeconds} onChange={(e) => set("replyDelaySeconds", Number(e.target.value))} disabled={!canEdit}>
                  {[...new Set([0, 5, 8, 15, 30, 60, v.replyDelaySeconds])]
                    .sort((a, b) => a - b)
                    .map((s) => (
                      <option key={s} value={s}>
                        {s === 0 ? "Inmediato" : `${s} segundos`}
                      </option>
                    ))}
                </Select>
              </Field>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Qué debe averiguar</p>
              {v.qualificationCriteria.map((c, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    aria-label={`Dato ${i + 1}`}
                    value={c.key}
                    onChange={(e) =>
                      set(
                        "qualificationCriteria",
                        v.qualificationCriteria.map((x, j) => (j === i ? { ...x, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "") } : x)),
                      )
                    }
                    className="w-32"
                    maxLength={30}
                    disabled={!canEdit}
                  />
                  <Input
                    aria-label={`Pregunta ${i + 1}`}
                    value={c.question}
                    maxLength={200}
                    onChange={(e) =>
                      set(
                        "qualificationCriteria",
                        v.qualificationCriteria.map((x, j) => (j === i ? { ...x, question: e.target.value } : x)),
                      )
                    }
                    disabled={!canEdit}
                  />
                  {canEdit ? (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Quitar pregunta"
                      onClick={() =>
                        set(
                          "qualificationCriteria",
                          v.qualificationCriteria.filter((_, j) => j !== i),
                        )
                      }
                    >
                      <Trash2 />
                    </Button>
                  ) : null}
                </div>
              ))}
              {canEdit && v.qualificationCriteria.length < 10 ? (
                <Button size="sm" variant="ghost" onClick={() => set("qualificationCriteria", [...v.qualificationCriteria, { key: "nuevo", question: "" }])}>
                  <Plus /> Agregar pregunta
                </Button>
              ) : null}
            </div>
            {canEdit ? (
              <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                <Button
                  onClick={() => (sucio ? toast.warning("Guarda los cambios antes de duplicar") : duplicar.mutate(agente.id, { onSuccess: (a) => abrir(a.id) }))}
                  loading={duplicar.isPending}
                  disabled={agentes.length >= 5}
                >
                  <Copy /> Duplicar
                </Button>
                {agentes.length > 1 ? (
                  <Button variant="ghost" onClick={() => setConfirmar("borrar")}>
                    <Trash2 /> Borrar agente
                  </Button>
                ) : (
                  <p className="self-center text-xs text-muted">Es tu único agente: apágalo en vez de borrarlo.</p>
                )}
              </div>
            ) : null}
          </Avanzado>
        </div>

        <ChatDePrueba agenteId={agente.id} sinGuardar={sucio} />
      </div>

      <Dialog
        open={confirmar === "salir"}
        onOpenChange={(x) => !x && setConfirmar(null)}
        title="Tienes cambios sin guardar"
        description="Si sales ahora, se pierden."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmar(null)}>
              Seguir aquí
            </Button>
            <Button variant="primary" onClick={volver}>
              Salir sin guardar
            </Button>
          </>
        }
      />
      <Dialog
        open={confirmar === "borrar"}
        onOpenChange={(x) => !x && setConfirmar(null)}
        title={`¿Borrar ${agente.name}?`}
        description={`${agente.channelIds.length ? `${enLista(agente.channelIds.map(nombreDeCanal))} ${agente.channelIds.length === 1 ? "se queda" : "se quedan"} sin agente. ` : ""}Los chats y los mensajes se conservan.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmar(null)}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={() => void borrar.mutateAsync(agente.id).then(volver, () => {})} loading={borrar.isPending}>
              Borrar
            </Button>
          </>
        }
      />
    </div>
  );
}
