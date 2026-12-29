"use client";

import { useState } from "react";
import { Copy, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Avatar, Badge, Card, CardHeader, Input, Select, Switch } from "@/components/ui/primitives";
import { ROLE_LABEL, type AccountRole } from "@/features/auth/types";
import { usePushMembers } from "@/features/push";
import { PRESENCE_COLOR, PRESENCE_LABEL, useMembers, useTeamMutations } from "@/features/team";
import { timeAgo } from "@/lib/format";

/** Un interruptor con su nombre a la vista, para que se sepa cuál es cuál. */
function Permiso({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 text-[12px] text-muted">
      {titulo}
      {children}
    </span>
  );
}

export function TeamTab() {
  const { data } = useMembers();
  const { invite, update } = useTeamMutations();
  const { data: push } = usePushMembers();
  const devicesByUser = new Map((push?.members ?? []).map((p) => [p.userId, p.devices]));
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AccountRole>("ADVISOR");
  const [link, setLink] = useState<string | null>(null);
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Invitar al equipo" description="La persona recibe un enlace para crear su contraseña" />
        <div className="flex flex-wrap gap-2 p-5">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="correo@empresa.com" className="max-w-xs" />
          <Select value={role} onChange={(e) => setRole(e.target.value as AccountRole)} className="w-44">
            {(["ADMIN", "MANAGER", "ADVISOR", "VIEWER"] as AccountRole[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </Select>
          <Button variant="primary" loading={invite.isPending} disabled={!email} onClick={() => invite.mutate({ email, role }, { onSuccess: (r) => (setLink(r.inviteUrl), setEmail(""), r.sentTo && toast.success(`Le enviamos la invitación a ${r.sentTo}`)) })}>
            <Plus /> Invitar
          </Button>
          {link ? (
            <div className="flex w-full items-center gap-2 rounded-lg bg-success/10 px-3 py-2 text-[13px] text-success">
              Enlace de invitación listo:
              <code className="truncate">{link}</code>
              <button onClick={() => (navigator.clipboard.writeText(link), toast.success("Enlace copiado"))} aria-label="Copiar">
                <Copy className="size-4" />
              </button>
            </div>
          ) : null}
        </div>
      </Card>
      <Card>
        <CardHeader title="Miembros" description="El asesor ve solo lo suyo; el observador solo lee." />
        <ul className="p-2">
          {data?.members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-2/50">
              <span className="relative">
                <Avatar name={m.name} size={36} />
                <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-surface" style={{ background: PRESENCE_COLOR[m.presence] }} />
              </span>
              <div className="min-w-40 flex-1">
                <p className="font-medium">{m.name}</p>
                <p className="text-[12px] text-muted">
                  {m.email} · {PRESENCE_LABEL[m.presence]} {m.lastSeenAt ? `· ${timeAgo(m.lastSeenAt)}` : ""}
                </p>
              </div>
              <Badge tone={m.attentionScore >= 60 ? "success" : "danger"}>Atención {m.attentionScore}</Badge>
              {push?.enabled ? (
                (devicesByUser.get(m.userId) ?? 0) > 0 ? (
                  <Badge tone="success">Avisos activados · {devicesByUser.get(m.userId)} {devicesByUser.get(m.userId) === 1 ? "dispositivo" : "dispositivos"}</Badge>
                ) : (
                  <Badge tone="neutral">Sin avisos</Badge>
                )
              ) : null}
              {m.role === "OWNER" ? (
                <Badge tone="brand">Propietario</Badge>
              ) : (
                <Select value={m.role} onChange={(e) => update.mutate({ id: m.id, role: e.target.value as AccountRole })} className="h-8 w-40 text-[13px]">
                  {(["ADMIN", "MANAGER", "ADVISOR", "VIEWER"] as AccountRole[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </Select>
              )}
              {/* Propietario y administrador ya gestionan plantillas por su rol; el observador no escribe. */}
              {m.role === "MANAGER" || m.role === "ADVISOR" ? (
                <Permiso titulo="Plantillas">
                  <Switch checked={m.canManageTemplates} onCheckedChange={(v) => update.mutate({ id: m.id, canManageTemplates: v })} label="Puede gestionar plantillas" />
                </Permiso>
              ) : null}
              {/* Igual con difusiones: propietario y administrador siempre pueden, el observador nunca. */}
              {m.role === "MANAGER" || m.role === "ADVISOR" ? (
                <Permiso titulo="Difusiones">
                  <Switch checked={m.canSendBroadcasts} onCheckedChange={(v) => update.mutate({ id: m.id, canSendBroadcasts: v })} label="Puede enviar difusiones" />
                </Permiso>
              ) : null}
              {m.role !== "OWNER" ? (
                <Permiso titulo="Activo">
                  <Switch checked={m.isActive} onCheckedChange={(v) => update.mutate({ id: m.id, isActive: v })} label="Activo" />
                </Permiso>
              ) : null}
            </li>
          ))}
          {data?.invitations.map((i) => (
            <li key={i.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-muted">
              <Avatar name={i.email} size={36} />
              <span className="flex-1">{i.email}</span>
              <Badge tone="warning">Invitación pendiente · {ROLE_LABEL[i.role]}</Badge>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
