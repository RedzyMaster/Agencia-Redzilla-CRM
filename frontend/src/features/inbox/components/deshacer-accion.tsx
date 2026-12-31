"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { inboxService } from "../api/inbox.service";
import type { Message } from "../types";

/** Deshacer lo que Redzy hizo en el CRM, desde su nota en el chat. */
export function DeshacerAccion({ m }: { m: Message }) {
  const rol = useActiveAccount()?.role;
  const [ocupado, setOcupado] = useState(false);
  const [hecho, setHecho] = useState(false);
  if (hecho || m.payload?.undone) return <p className="mt-1.5 text-[12px] font-medium text-muted">Deshecho</p>;
  if (!rol || rol === "VIEWER") return null;
  return (
    <Button
      size="sm"
      variant="ghost"
      className="mt-1.5"
      loading={ocupado}
      onClick={async () => {
        setOcupado(true);
        try {
          await inboxService.deshacerAccion(m.conversationId, m.id);
          setHecho(true);
        } catch (e) {
          toast.error((e as Error).message);
        } finally {
          setOcupado(false);
        }
      }}
    >
      <Undo2 /> Deshacer
    </Button>
  );
}
