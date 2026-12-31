"use client";

import { useState } from "react";
import { AlertCircle, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Aviso, Card, Field, Input, Skeleton } from "@/components/ui/primitives";
import { Dialog } from "@/components/ui/overlays";
import { useChannels } from "@/features/settings/hooks/use-settings";
import { cn } from "@/lib/utils";
import { useAccionesDeAgente, useAgentes } from "../hooks/use-agentes";
import { MenuDelAgente } from "./menu-del-agente";
import { ESTADOS, enLista, pasosQueFaltan } from "./estados-de-agente";

const MAXIMO = 5;

export function ErrorDeCarga({ reintentar }: { reintentar: () => void }) {
  return (
    <Aviso
      action={
        <Button size="sm" onClick={reintentar}>
          Reintentar
        </Button>
      }
    >
      No pudimos cargar los agentes.
    </Aviso>
  );
}

export function AgentesLista({ canEdit, abrir }: { canEdit: boolean; abrir: (id: string) => void }) {
  const { data: agentes, isError, refetch } = useAgentes();
  const { data: canales = [] } = useChannels();
  const { crear } = useAccionesDeAgente();
  const [nombre, setNombre] = useState<string | null>(null);

  if (!agentes && isError) return <ErrorDeCarga reintentar={() => void refetch()} />;
  if (!agentes) return <Skeleton className="h-64 rounded-2xl" />;

  const nombreDeCanal = (id: string) => canales.find((c) => c.id === id)?.name;
  const sinAgente = canales.filter((c) => !agentes.some((a) => a.channelIds.includes(c.id))).map((c) => c.name);
  const enviar = () => {
    if (!nombre?.trim()) return;
    crear.mutate(nombre.trim(), {
      onSuccess: (a) => {
        setNombre(null);
        abrir(a.id);
      },
    });
  };

  return (
    <div className="space-y-3">
      {canEdit ? (
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => setNombre("")} disabled={agentes.length >= MAXIMO}>
            <Plus /> Crear agente
          </Button>
        </div>
      ) : null}
      {agentes.map((a) => {
        const faltan = pasosQueFaltan(a);
        const estado = ESTADOS[a.state];
        return (
          <Card key={a.id} className="flex items-center p-0">
            <button type="button" data-testid="agente-fila" onClick={() => abrir(a.id)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-2xl px-5 py-3 text-left hover:bg-surface-2">
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold break-words">{a.name}</span>
                {a.channelIds.length ? <span className="block text-[13px] break-words text-muted">{a.channelIds.map(nombreDeCanal).filter(Boolean).join(" · ")}</span> : null}
                {faltan.length ? (
                  <span className="flex items-start gap-1.5 text-[13px] text-danger">
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    Falta: {enLista(faltan)}
                  </span>
                ) : null}
              </span>
              <span className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", estado.tono)}>
                <estado.icono className="size-3.5" aria-hidden />
                {estado.etiqueta}
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
            </button>
            {canEdit ? (
              <div className="mr-2">
                <MenuDelAgente agente={a} canales={a.channelIds.map(nombreDeCanal)} unico={agentes.length <= 1} lleno={agentes.length >= MAXIMO} alDuplicar={abrir} />
              </div>
            ) : null}
          </Card>
        );
      })}
      <p data-testid="agentes-pie" className="text-[13px] text-muted">
        {agentes.length} de {MAXIMO} agentes
        {sinAgente.length ? ` · ${enLista(sinAgente)} ${sinAgente.length === 1 ? "no tiene agente" : "no tienen agente"}: ahí contesta tu equipo` : ""}
      </p>

      <Dialog
        open={nombre !== null}
        onOpenChange={(v) => !v && setNombre(null)}
        title="Crear agente"
        description="Empieza apagado. No contesta a nadie hasta que tú lo enciendas."
        footer={
          <Button variant="primary" onClick={enviar} disabled={!nombre?.trim()} loading={crear.isPending}>
            Crear
          </Button>
        }
      >
        <Field label="Nombre del agente">
          <Input aria-label="Nombre del agente" value={nombre ?? ""} maxLength={40} onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => e.key === "Enter" && enviar()} placeholder="Ventas, Soporte…" autoFocus />
        </Field>
      </Dialog>
    </div>
  );
}
