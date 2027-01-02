"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Aviso, Field, Input, Switch } from "@/components/ui/primitives";
import { COMO_UN_ASESOR } from "@/features/auth/permisos";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { ROLE_LABEL, type AccountRole } from "@/features/auth/types";
import { useTeamMutations } from "@/features/team";
import { cn } from "@/lib/utils";
import { conPermisosExtra, ROLES_PARA_INVITAR } from "../lib/roles";
import { EditorDePermisos } from "./equipo/editor-permisos";
import { SelectorDeCanales } from "./equipo/selector-de-canales";

/** Separa lo que se escribió o pegó en correos sueltos, sin repetidos. */
const separar = (texto: string) => [...new Set(texto.split(/[\s,;]+/).map((c) => c.trim().toLowerCase()).filter(Boolean))];
const ES_CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Los enlaces que quedaron listos, para copiarlos y compartirlos (se hayan enviado o no por correo). */
export function EnlacesDeInvitacion({ enlaces }: { enlaces: { correo: string; enlace: string }[] }) {
  const copiar = (enlace: string) =>
    navigator.clipboard.writeText(enlace).then(
      () => toast.success("Enlace copiado"),
      () => toast.error("No se pudo copiar. Selecciónalo y cópialo a mano."),
    );
  return (
    <ul className="space-y-2">
      {enlaces.map((x) => (
        <li key={x.correo} className="flex items-center gap-2 rounded-xl bg-success/10 px-3 py-2 text-[13px]">
          <div className="min-w-0 flex-1">
            <p className="font-semibold break-all">Enlace de invitación listo para {x.correo}</p>
            <code className="block overflow-hidden text-ellipsis whitespace-nowrap text-muted select-all">{x.enlace}</code>
          </div>
          <Button size="sm" variant="secondary" className="min-h-11 sm:min-h-0" aria-label={`Copiar el enlace de ${x.correo}`} onClick={() => copiar(x.enlace)}>
            <Copy /> Copiar
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** Invitar uno o varios correos eligiendo el rol (con lo que puede hacer a la vista) y, si aplica, permisos extra. */
export function InvitarPersonas({ cupos, misCanales, onClose }: { cupos: number | null; misCanales?: string[]; onClose: () => void }) {
  const { invite } = useTeamMutations();
  const [texto, setTexto] = useState("");
  const [elegido, setRole] = useState<AccountRole | "CUSTOM">("ADVISOR");
  const role: AccountRole = elegido === "CUSTOM" ? "ADVISOR" : elegido;
  const [propios, setPropios] = useState(COMO_UN_ASESOR);
  // Quien invita por permiso o es gerente (no propietario ni administrador) no ajusta nada: el gerente suma asesores; por permiso,
  // asesores y, si ve todos los chats, observadores.
  const cuentaDeQuienInvita = useActiveAccount();
  const propiosDeQuienInvita = cuentaDeQuienInvita?.permisos;
  const limitado = !!propiosDeQuienInvita || cuentaDeQuienInvita?.role === "MANAGER";
  const opciones = limitado
    ? ROLES_PARA_INVITAR.filter((r) => r.rol === "ADVISOR" || (r.rol === "VIEWER" && propiosDeQuienInvita?.ve === "todos"))
    : [...ROLES_PARA_INVITAR, { rol: "CUSTOM" as const, puede: "Tú eliges qué ve y qué puede hacer" }];
  // Gerente y asesor envían por defecto; aquí se puede quitar antes de invitar.
  const [plantillas, setPlantillas] = useState(true);
  const [difusiones, setDifusiones] = useState(true);
  const [enlaces, setEnlaces] = useState<{ correo: string; enlace: string }[]>([]);
  const [fallos, setFallos] = useState<string[]>([]);
  const [canales, setCanales] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const correos = separar(texto);
  const malos = correos.filter((c) => !ES_CORREO.test(c));

  async function enviar() {
    setEnviando(true);
    setFallos([]);
    const pendientes: string[] = [];
    const errores: string[] = [];
    // Uno por uno: así cada correo respeta el cupo del plan y se sabe cuál falló.
    for (const correo of correos) {
      try {
        const r = await invite.mutateAsync({ email: correo, role, permisos: { ...(limitado ? {} : elegido === "CUSTOM" ? { permisos: propios } : { canManageTemplates: plantillas, canSendBroadcasts: difusiones }), ...(role !== "ADMIN" && canales.length ? { channelIds: canales } : {}) } });
        if (r.sentTo) toast.success(`Le enviamos la invitación a ${correo}`);
        if (r.inviteUrl) setEnlaces((l) => [...l.filter((x) => x.correo !== correo), { correo, enlace: r.inviteUrl! }]);
      } catch (e) {
        pendientes.push(correo);
        errores.push(`${correo}: ${(e as Error).message}`);
      }
    }
    setTexto(pendientes.join(", "));
    setFallos(errores);
    setEnviando(false);
  }

  return (
    <Dialog
      open
      onOpenChange={(v) => (v || enviando ? undefined : onClose())}
      title="Invitar miembros"
      description={cupos === null ? "Cada usuario confirma su correo con el enlace." : cupos === 0 ? "No te quedan cupos en tu plan." : `Te ${cupos === 1 ? "queda 1 cupo" : `quedan ${cupos} cupos`} en tu plan.`}
      className="max-w-2xl"
      footer={
        <>
          <Button variant="ghost" disabled={enviando} onClick={onClose}>
            {enlaces.length ? "Listo" : "Cancelar"}
          </Button>
          <Button variant="primary" className="min-h-11" loading={enviando} disabled={!correos.length || malos.length > 0} onClick={enviar}>
            Enviar invitación
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Correo (puedes pegar varios, separados por coma)">
          <Input aria-label="Correo" inputMode="email" autoComplete="off" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="correo@empresa.com" className="max-md:min-h-11 max-md:text-base" />
        </Field>
        {malos.length && /[\s,;]$/.test(texto) ? (
          <p role="alert" className="text-[13px] text-danger">
            Revisa: {malos.join(", ")}
          </p>
        ) : null}
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-semibold">Rol</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {opciones.map((r) => (
              <label key={r.rol} className={cn("cursor-pointer rounded-2xl border-2 p-3 has-focus-visible:ring-2 has-focus-visible:ring-brand", elegido === r.rol ? "border-brand bg-brand/5" : "border-border")}>
                <input type="radio" name="rol" className="sr-only" checked={elegido === r.rol} onChange={() => setRole(r.rol)} />
                <span className="block text-sm font-bold">{r.rol === "CUSTOM" ? "Personalizado" : ROLE_LABEL[r.rol]}</span>
                <span className="block text-[13px] text-muted">{r.puede}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {role !== "ADMIN" ? <SelectorDeCanales value={canales} onChange={setCanales} permitidos={misCanales} /> : null}
        {elegido === "CUSTOM" ? <EditorDePermisos value={propios} onChange={setPropios} /> : null}
        {!limitado && elegido !== "CUSTOM" && conPermisosExtra(role) ? (
          <fieldset className="space-y-2">
            <legend className="mb-1.5 text-[13px] font-semibold">Envíos</legend>
            <div className="flex items-center gap-3 text-sm">
              <Switch checked={plantillas} onCheckedChange={setPlantillas} label="Podrá crear plantillas" /> Puede crear plantillas
            </div>
            <div className="flex items-center gap-3 text-sm">
              <Switch checked={difusiones} onCheckedChange={setDifusiones} label="Podrá enviar difusiones" /> Puede enviar difusiones
            </div>
          </fieldset>
        ) : null}
        {fallos.length ? <Aviso tone="danger">{fallos.join(" · ")}</Aviso> : null}
        {enlaces.length ? <EnlacesDeInvitacion enlaces={enlaces} /> : null}
      </div>
    </Dialog>
  );
}
