"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageContainer } from "@/components/layout/page-header";
import { Encabezado } from "@/features/shell/components/encabezado";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/primitives";
import { Dialog } from "@/components/ui/overlays";
import { authService } from "@/features/auth/api/auth.service";
import { useSession } from "@/features/auth/store/session.store";
import { api, ApiError } from "@/lib/api/client";

interface Operador {
  id: string;
  name: string;
  email: string;
  segundoFactor: boolean;
  ultimoIngreso: string | null;
  soyYo: boolean;
}

/** En celular la ventana sube desde abajo. */
const DESDE_ABAJO =
  "max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-h-[85dvh] max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]";
const PIE = "sticky bottom-0 -mx-6 -mb-4 flex flex-col-reverse gap-2 border-t border-border bg-surface px-6 py-3 sm:flex-row sm:justify-end";

const fecha = (iso: string) => new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" }).format(new Date(iso));

/** X7 · Quiénes operan la plataforma, su segundo factor, y la ayuda para quien perdió el teléfono. */
export function OperadoresPage() {
  const qc = useQueryClient();
  const lista = useQuery({ queryKey: ["admin", "operadores"], queryFn: () => api.get<Operador[]>("/admin/operadores", { noAccount: true }), retry: false });
  const [reiniciar, setReiniciar] = useState<Operador | null>(null);
  const [cambiar, setCambiar] = useState(false);
  const [texto, setTexto] = useState("");

  const cerrar = () => {
    setReiniciar(null);
    setCambiar(false);
    setTexto("");
  };
  const reinicio = useMutation({
    mutationFn: (v: { id: string; motivo: string }) => api.post(`/admin/operadores/${v.id}/reiniciar-segundo-factor`, { motivo: v.motivo }, { noAccount: true }),
    onSuccess: () => {
      toast.success("Listo. Esa persona lo activa de nuevo la próxima vez que entre.");
      cerrar();
      void qc.invalidateQueries({ queryKey: ["admin", "operadores"] });
    },
    onError: (e) => toast.error(e.message),
  });
  const cambio = useMutation({
    mutationFn: (codigo: string) => authService.cambiarTelefono(codigo),
    onSuccess: () => {
      toast.success("Entra de nuevo para activar el teléfono nuevo.");
      qc.clear();
      useSession.getState().clear();
    },
    onError: (e) => toast.error(e.message),
  });

  const sinSesionDeAdmin = lista.error instanceof ApiError && lista.error.status === 403;

  return (
    <PageContainer className="space-y-4">
      <Encabezado plataforma seccion="Operadores" titulo="Quién administra" resalte="la plataforma" detalle="Entran con contraseña y un código de su teléfono." />
      {lista.isLoading ? <p role="status" className="text-sm text-muted">Cargando…</p> : null}
      {lista.error ? (
        <p role="alert" className="rounded-xl border border-border bg-surface p-4 text-sm">
          {sinSesionDeAdmin ? "Esto solo se maneja entrando por la dirección del administrador (admin.…)." : lista.error.message}
        </p>
      ) : null}
      <ul className="space-y-3">
        {lista.data?.map((o) => (
          <li key={o.id} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-medium break-words">
                {o.name}
                {o.soyYo ? " (tú)" : ""}
              </p>
              <p className="text-sm break-all text-muted">{o.email}</p>
              <p className="text-sm text-muted">
                {o.segundoFactor ? "Segundo factor activado" : "Segundo factor sin activar"}
                {o.ultimoIngreso ? ` · Último ingreso: ${fecha(o.ultimoIngreso)}` : ""}
              </p>
            </div>
            {o.soyYo ? (
              <Button className="h-11 shrink-0" onClick={() => setCambiar(true)}>
                Cambiar de teléfono
              </Button>
            ) : o.segundoFactor ? (
              <Button className="h-11 shrink-0" onClick={() => setReiniciar(o)}>
                Reiniciar segundo factor
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      {reiniciar ? (
        <Dialog open onOpenChange={(v) => !v && cerrar()} title="Reiniciar segundo factor" description={`«${reiniciar.name}» deberá activarlo de nuevo y se le cierran las sesiones. Confirma antes, por otro medio, que es esa persona quien lo pide.`} className={DESDE_ABAJO}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (texto.trim().length >= 5 && !reinicio.isPending) reinicio.mutate({ id: reiniciar.id, motivo: texto.trim() });
            }}
          >
            <Field label="Motivo" hint="Mínimo 5 letras. Queda en la auditoría.">
              <Textarea aria-label="Motivo" className="text-base" rows={3} maxLength={300} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ej.: perdió el teléfono" />
            </Field>
            <div className={PIE}>
              <Button type="button" className="h-11" onClick={cerrar}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" className="h-11" disabled={texto.trim().length < 5} loading={reinicio.isPending}>
                Reiniciar
              </Button>
            </div>
          </form>
        </Dialog>
      ) : null}

      {cambiar ? (
        <Dialog open onOpenChange={(v) => !v && cerrar()} title="Cambiar de teléfono" description="Escribe un código de tu aplicación o uno de recuperación. Después entras de nuevo y activas el teléfono nuevo." className={DESDE_ABAJO}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (texto.trim().length >= 6 && !cambio.isPending) cambio.mutate(texto.trim());
            }}
          >
            <Field label="Código">
              <Input aria-label="Código" className="h-11 text-base" autoComplete="one-time-code" autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={14} value={texto} onChange={(e) => setTexto(e.target.value)} />
            </Field>
            <div className={PIE}>
              <Button type="button" className="h-11" onClick={cerrar}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" className="h-11" disabled={texto.trim().length < 6} loading={cambio.isPending}>
                Cambiar
              </Button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </PageContainer>
  );
}
