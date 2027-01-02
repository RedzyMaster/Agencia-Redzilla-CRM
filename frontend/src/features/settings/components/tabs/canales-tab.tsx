"use client";

import { useState } from "react";
import { Code2, Pencil, Phone, Plus, QrCode } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Aviso, Badge, Card, CardHeader, Skeleton, Switch, Tip } from "@/components/ui/primitives";
import { EmptyState } from "@/components/brand/brand";
import { BOTON_DEL_HEROE, EnEncabezado } from "@/features/shell/components/encabezado";
import { useNumeroSoporte } from "@/features/shell/hooks/use-numero-soporte";
import { enlaceDeAyuda } from "@/features/shell/soporte";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { useEquipos } from "@/features/team";
import { ChannelIcon, CHANNEL_META } from "@/features/inbox/components/channel-icon";
import { timeAgo } from "@/lib/format";
import { useChannels, useSettingsMutations } from "../../hooks/use-settings";
import type { Channel } from "../../api/settings.service";
import { ConectarCanal } from "../conectar-canal";
import { ConectarWhatsapp } from "../conectar-whatsapp";
import { EstadoDelHistorial } from "../estado-del-historial";
import { EditarCanal, esNumeroReal } from "../editar-canal";
import { LlamadasHorario } from "../llamadas-horario";
import { ProbarNumero } from "../probar-numero";
import { BotonWeb } from "../boton-web";

const ESTADO_CANAL: Record<Channel["status"], { nombre: string; tono: "success" | "danger" | "neutral" }> = {
  CONNECTED: { nombre: "Conectado", tono: "success" },
  ERROR: { nombre: "Con error", tono: "danger" },
  DISCONNECTED: { nombre: "Desconectado", tono: "neutral" },
};

export function ChannelsTab() {
  const { data: todos, isPending, error, refetch, isRefetching } = useChannels();
  const { updateChannel } = useSettingsMutations();
  const { data: equipos } = useEquipos();
  const cuenta = useActiveAccount();
  const role = cuenta?.role;
  const basico = cuenta?.basico;
  // R1 · En el Básico solo se muestra WhatsApp; los demás canales se conservan, sin verse.
  const data = basico ? todos?.filter((c) => c.type === "WHATSAPP") : todos;
  const puedeEditar = role === "OWNER" || role === "ADMIN";
  const numeroSoporte = useNumeroSoporte();
  const puedeLlamadas = puedeEditar || role === "MANAGER";
  const [editando, setEditando] = useState<Channel | null>(null);
  const [llamadas, setLlamadas] = useState<Channel | null>(null);
  const [conectando, setConectando] = useState(false);
  const [conectandoWhatsapp, setConectandoWhatsapp] = useState(false);
  const [desactivando, setDesactivando] = useState<Channel | null>(null);
  const [probando, setProbando] = useState<Channel | null>(null);
  const [botonWeb, setBotonWeb] = useState(false);
  const cambiarEstado = (c: Channel, activo: boolean, alTerminar?: () => void) =>
    updateChannel.mutate(
      { id: c.id, status: activo ? "CONNECTED" : "DISCONNECTED" },
      {
        onSuccess: () => {
          toast.success(activo ? "Canal activado" : "Canal desactivado");
          alTerminar?.();
        },
      },
    );
  return (
    <div className="space-y-4">
      {/* Sin canales, la tarjeta vacía ya trae su Redzy y su botón. */}
      {data?.length ? (
      <EnEncabezado
        imagen="/redzy/informes/llamada.webp"
        accion={
          puedeEditar ? (
            <Button variant="primary" className={BOTON_DEL_HEROE} onClick={() => setConectandoWhatsapp(true)}>
              <Plus /> Conectar WhatsApp
            </Button>
          ) : null
        }
      >
        <h2 className="text-xl font-bold">Tus números de WhatsApp</h2>
        <p className="text-[13px] text-white/80">Todo lo que te escriban llega a la misma bandeja.</p>
      </EnEncabezado>
      ) : null}
      <Card>
        <CardHeader
          title="Canales conectados"
          description={basico ? "Los números de WhatsApp de tu cuenta. Todos llegan a la misma bandeja." : "Los números de WhatsApp y el chat web de tu cuenta. Todos llegan a la misma bandeja."}
        />
        {isPending ? (
          <div role="status" aria-label="Cargando canales" className="space-y-2 p-5">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        ) : error ? (
          <div className="p-5">
            <Aviso action={<Button size="sm" variant="secondary" loading={isRefetching} onClick={() => refetch()}>Reintentar</Button>}>No se pudieron cargar los canales. {error.message}</Aviso>
          </div>
        ) : !data?.length ? (
          <EmptyState
            compact
            title="Aún no hay canales conectados"
            description={basico ? "Conecta un número de WhatsApp para empezar a recibir mensajes en la bandeja." : "Conecta un número de WhatsApp o el chat web para empezar a recibir mensajes en la bandeja."}
            action={puedeEditar ? (<Button variant="primary" className="min-h-11" onClick={() => setConectandoWhatsapp(true)}><Plus /> Conectar WhatsApp</Button>) : null}
          />
        ) : (
          <ul className="p-2">
            {data?.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl px-3 py-3 hover:bg-surface-2/50">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2">
                  <ChannelIcon type={c.type} className="size-5" />
                </span>
                <div className="min-w-0 flex-1 basis-40">
                  <p className="font-medium break-words">{c.name}</p>
                  <p className="text-[12px] break-words text-muted">
                    {CHANNEL_META[c.type].label} · {c.displayIdentifier ?? c.externalId} · {c.lastMessageAt ? `último mensaje ${timeAgo(c.lastMessageAt)}` : "sin mensajes"}
                    {equipos?.length ? ` · ${equipos.find((e) => e.channelIds.includes(c.id))?.name ?? "Sin equipo"}` : ""}
                  </p>
                  <EstadoDelHistorial canal={c} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {c.settings?.simulated ? <Badge tone="info">De prueba</Badge> : null}
                  <Badge tone={ESTADO_CANAL[c.status].tono}>{ESTADO_CANAL[c.status].nombre}</Badge>
                  {puedeEditar ? (
                    <Tip content={esNumeroReal(c) ? "Editar nombre, cuenta o token" : "Cambiar el nombre"}>
                      <Button size="sm" variant="secondary" className="min-h-11 sm:min-h-9" aria-label={`Editar ${c.name}`} onClick={() => setEditando(c)}>
                        <Pencil /> Editar
                      </Button>
                    </Tip>
                  ) : null}
                  {puedeLlamadas && c.type === "WHATSAPP" ? (
                    <Tip content="Horario de llamadas">
                      <Button size="sm" variant="secondary" className="min-h-11 sm:min-h-9" aria-label={`Llamadas de ${c.name}`} onClick={() => setLlamadas(c)}>
                        <Phone /> Llamadas
                      </Button>
                    </Tip>
                  ) : null}
                  {/* Apagar un canal corta los mensajes: se confirma. Encenderlo no hace daño: va directo. */}
                  <Switch
                    checked={c.status === "CONNECTED"}
                    disabled={!puedeEditar || updateChannel.isPending}
                    onCheckedChange={(v) => (v ? cambiarEstado(c, true) : setDesactivando(c))}
                    label={`Canal ${c.name} activo`}
                  />
                </div>
                {/* B3 · Probar que el número recibe y compartir su chat. */}
                {puedeLlamadas && c.type === "WHATSAPP" && c.status === "CONNECTED" ? (
                  <Button size="sm" variant="secondary" className="min-h-11 basis-full sm:min-h-9 sm:basis-auto" aria-label={`Probar ${c.name}`} onClick={() => setProbando(c)}>
                    <QrCode /> Probar mi número y compartir
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {/* E4 · Botón de WhatsApp para la página web del cliente, con código y QR. */}
        {puedeLlamadas && data?.length ? (
          <div className="flex flex-col gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium">Botón de WhatsApp para tu web</p>
              <p className="text-[13px] text-muted">Pon un botón en tu página, o imprime un código QR, para que te escriban con un toque.</p>
            </div>
            <Button size="sm" variant="secondary" className="min-h-11 w-full sm:min-h-9 sm:w-auto" onClick={() => setBotonWeb(true)}>
              <Code2 /> Crear mi botón
            </Button>
          </div>
        ) : null}
        {puedeEditar ? (
          <details className="border-t border-border px-5 text-[13px]">
            <summary className="min-h-11 cursor-pointer py-3 font-medium">Avanzado</summary>
            <div className="space-y-2 pb-3">
              <p className="text-[12px] text-muted">Para conexiones hechas a mano con el ID del número y el token de Meta{basico ? " " : ", "}{basico ? "o un número de prueba" : "un número de prueba o el chat web"}. Si puedes, usa «Conectar WhatsApp».</p>
              <Button size="sm" variant="secondary" className="min-h-11" onClick={() => setConectando(true)}>
                <Plus /> Conectar con ID y token
              </Button>
            </div>
          </details>
        ) : null}
        <details className="border-t border-border px-5 py-3 text-[12px] text-muted">
          <summary className="cursor-pointer font-medium">Datos técnicos</summary>
          <p className="mt-2 break-words">
            Dirección que se configura en Meta para recibir los mensajes de WhatsApp (webhook): <code>/api/webhooks/whatsapp</code>
          </p>
        </details>
      </Card>
      {basico && puedeEditar && data?.length ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-dashed border-border p-5">
          <div className="min-w-0">
            <h2 className="text-base font-bold">¿Otro número?</h2>
            <p className="text-[13px] text-muted">Si tu plan no lo incluye, lo ampliamos.</p>
          </div>
          <Button asChild variant="secondary" className="min-h-11">
            <a href={enlaceDeAyuda(cuenta?.name, numeroSoporte)} target="_blank" rel="noopener noreferrer">
              Preguntar por WhatsApp
            </a>
          </Button>
        </div>
      ) : null}
      <ConectarCanal open={conectando} onClose={() => setConectando(false)} />
      <ConectarWhatsapp open={conectandoWhatsapp} onClose={() => setConectandoWhatsapp(false)} />
      <EditarCanal channel={editando} onClose={() => setEditando(null)} />
      <LlamadasHorario channel={llamadas} onClose={() => setLlamadas(null)} />
      <ProbarNumero channel={probando} onClose={() => setProbando(null)} />
      <BotonWeb open={botonWeb} onClose={() => setBotonWeb(false)} />
      <Dialog
        open={!!desactivando}
        onOpenChange={(abierto) => !abierto && setDesactivando(null)}
        title="Desactivar canal"
        description={desactivando ? `«${desactivando.name}» dejará de recibir y enviar mensajes hasta que lo actives de nuevo. Sus chats no se borran.` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDesactivando(null)}>
              Cancelar
            </Button>
            <Button variant="danger" loading={updateChannel.isPending} onClick={() => desactivando && cambiarEstado(desactivando, false, () => setDesactivando(null))}>
              Desactivar
            </Button>
          </>
        }
      />
    </div>
  );
}
