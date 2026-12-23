"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { BandejaVacia } from "@/features/inbox/components/bandeja-vacia";
import { ChatPanel } from "@/features/inbox/components/chat-panel";
import { useFiltrosBandeja } from "@/features/inbox/hooks/use-filtros-bandeja";

/** Bandeja: el chat al centro y los detalles a la derecha. La lista está en el diseño de la ruta (layout.tsx). */
export default function InboxPage() {
  const params = useParams<{ id?: string[] }>();
  const activeId = params.id?.[0];
  return activeId ? (
    <Suspense fallback={<div className="chat-pattern flex-1" />}>
      <ChatConLista conversationId={activeId} />
    </Suspense>
  ) : (
    <BandejaVacia />
  );
}

/** El botón «Volver» (en móvil) regresa a la lista con la misma vista y los mismos filtros. */
function ChatConLista({ conversationId }: { conversationId: string }) {
  const { consulta, filtros } = useFiltrosBandeja();
  return <ChatPanel key={conversationId} conversationId={conversationId} volverHref={consulta ? `/bandeja?${consulta}` : "/bandeja"} archivada={!!filtros.archived} />;
}
