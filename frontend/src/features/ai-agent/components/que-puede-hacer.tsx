"use client";

import { Card, Switch } from "@/components/ui/primitives";
import type { AccionDeAgente } from "../api/agentes.service";

const ACCIONES: { clave: AccionDeAgente; titulo: string; que: string }[] = [
  { clave: "STAGE", titulo: "Mover en el embudo", que: "Pasa al cliente a otra etapa abierta. Nunca lo marca como ganado o perdido." },
  { clave: "REMINDER", titulo: "Crear un recordatorio", que: "Para tu equipo. Al cliente no le llega nada." },
  { clave: "DATA", titulo: "Anotar datos del cliente", que: "Nombre, correo y ciudad que el cliente escriba, solo si el dato está vacío." },
  { clave: "ASSIGN", titulo: "Asignar a un asesor", que: "Cuando tus instrucciones lo digan. Si el nombre no es de una sola persona, lo reparte y lo anota. En ese chat deja de responder." },
  { clave: "OFF", titulo: "Apagarse en un chat", que: "En el punto que digan tus instrucciones. Envía su última respuesta y se apaga solo en ese chat." },
];

/** Lo que el agente puede hacer en el CRM además de responder. */
export function QuePuedeHacer({ activas, onChange, canEdit }: { activas: AccionDeAgente[]; onChange: (a: AccionDeAgente[]) => void; canEdit: boolean }) {
  return (
    <Card data-testid="que-puede-hacer" className="space-y-3 p-5">
      <div>
        <h3 className="text-[15px] font-semibold">Qué puede hacer</h3>
        <p className="text-[13px] text-muted">En «Activo» lo hace solo y queda anotado en el chat, donde se puede deshacer. En «Con revisión», solo si envías su propuesta.</p>
      </div>
      <ul className="divide-y divide-border">
        {ACCIONES.map((a) => (
          <li key={a.clave} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">{a.titulo}</p>
              <p className="text-[13px] text-muted">{a.que}</p>
            </div>
            <Switch
              label={a.titulo}
              checked={activas.includes(a.clave)}
              // Siempre en el mismo orden: dejarlo como estaba no cuenta como cambio.
              onCheckedChange={(si) => onChange(ACCIONES.map((x) => x.clave).filter((c) => (c === a.clave ? si : activas.includes(c))))}
              disabled={!canEdit}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}
