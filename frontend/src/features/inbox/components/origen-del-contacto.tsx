import { ExternalLink, Megaphone } from "lucide-react";
import type { PersonSource } from "@/features/contacts/types";
import { cn } from "@/lib/utils";
import { origenDelChat } from "../lib/origen";
import type { ConversationDetail } from "../types";
import { ChannelIcon } from "./channel-icon";

function Dato({ nombre, children }: { nombre: string; children: string }) {
  return (
    <div>
      <dt className="text-[12px] text-muted">{nombre}</dt>
      <dd className="line-clamp-3 font-medium break-words" title={children}>
        {children}
      </dd>
    </div>
  );
}

/** De dónde llegó el contacto: si fue por Meta, qué anuncio; si no, por qué canal o cómo se creó. */
export function OrigenDelContacto({ conversation, primerOrigen }: { conversation: ConversationDetail; primerOrigen?: PersonSource | null }) {
  const o = origenDelChat(conversation, primerOrigen);
  return (
    <div data-testid="origen-del-contacto" className="space-y-3 text-[13px]">
      <div className="flex items-center gap-2.5">
        <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full", o.deMeta ? "bg-info/10 text-info" : "bg-foreground/[0.06]")}>
          {o.deMeta ? <Megaphone className="size-[18px]" /> : <ChannelIcon type={conversation.channel.type} />}
        </span>
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-foreground">{o.titulo}</p>
          <p className="text-[12px] leading-snug text-muted">{o.detalle}</p>
        </div>
      </div>
      <dl className="space-y-2">
        {o.anuncio ? <Dato nombre="Anuncio">{o.anuncio}</Dato> : null}
        {o.texto ? <Dato nombre="Texto del anuncio">{o.texto}</Dato> : null}
        {o.idDelAnuncio ? <Dato nombre="ID del anuncio">{o.idDelAnuncio}</Dato> : null}
        <Dato nombre="Escribió a">{conversation.channel.name}</Dato>
      </dl>
      {o.enlace ? (
        <a href={o.enlace} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand">
          Ver el anuncio <ExternalLink aria-hidden className="size-3.5" />
        </a>
      ) : null}
    </div>
  );
}
