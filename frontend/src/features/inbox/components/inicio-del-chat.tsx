"use client";

import { Megaphone, MessageCircle } from "lucide-react";
import { Avatar } from "@/components/ui/primitives";
import { formatPhone } from "@/lib/format";
import { datosDelCliente } from "../lib/datos-del-cliente";
import type { ConversationDetail } from "../types";

/**
 * La «portada» del chat, al principio de todo: la foto, el nombre, el teléfono o ID y por dónde llegó (un anuncio de Meta, con el
 * ID de la campaña si lo trae, o directo al número de la cuenta). Solo se ve al subir hasta el primer mensaje.
 */
export function InicioDelChat({ conversation, cuenta }: { conversation: ConversationDetail; cuenta: string }) {
  const nombre = conversation.person.name?.trim() || "Sin nombre";
  const datos = datosDelCliente(conversation.person.identifiers, conversation.channel.type);
  const contacto = datos.telefono ? formatPhone(datos.telefono) : datos.usuario ? `@${datos.usuario}` : datos.id;
  const anuncio = conversation.referral;
  const llegada = new Date(conversation.createdAt).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
  return (
    <section data-testid="inicio-del-chat" aria-label="Inicio de la conversación" className="mx-auto mb-4 flex max-w-sm flex-col items-center gap-1 pt-2 text-center">
      <Avatar name={nombre} src={conversation.person.avatarUrl} size={72} />
      <h2 className="mt-2 font-display text-[18px] leading-tight font-bold text-foreground">{nombre}</h2>
      {contacto ? <p className="text-[13px] font-medium text-foreground/70">{contacto}</p> : null}
      <p className="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1 text-[12px] font-medium text-foreground/80 shadow-card">
        {anuncio ? <Megaphone className="size-3.5 shrink-0 text-brand" /> : <MessageCircle className="size-3.5 shrink-0 text-brand" />}
        <span className="truncate">{anuncio ? "Llegó por un anuncio de Meta" : `Llegó directo · ${cuenta}`}</span>
      </p>
      {anuncio?.headline ? <p className="max-w-full truncate text-[12px] text-muted">«{anuncio.headline}»</p> : null}
      {anuncio?.source_id ? <p className="text-[11px] text-muted tabular">ID de la campaña: {anuncio.source_id}</p> : null}
      <p className="mt-0.5 text-[11px] text-muted">Conversación iniciada el {llegada}</p>
    </section>
  );
}
