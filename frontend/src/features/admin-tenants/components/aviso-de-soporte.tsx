"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, PencilLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/primitives";
import { Dialog } from "@/components/ui/overlays";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import { disconnectRealtime } from "@/lib/realtime/socket";
import { adminService, type EstadoDeSoporte } from "../api/admin.service";

/** Mínimo de letras del motivo: el servidor pide lo mismo (tenancy.schemas.ts). */
const MOTIVO_MINIMO = 5;
/** Aviso que lanza el cliente de la API cuando el servidor responde «solo lectura»: la franja vuelve a preguntar cómo está el permiso. */
export const EVENTO_SOLO_LECTURA = "redzy:soporte-solo-lectura";

export const llaveDeSoporte = (cuentaId: string) => ["soporte-acotado", cuentaId] as const;

const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });

/** El reloj de la franja: avanza solo para que «puedes escribir hasta…» se apague a su hora sin recargar. */
function useAhora(cadaMs = 15_000) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), cadaMs);
    return () => clearInterval(reloj);
  }, [cadaMs]);
  return ahora;
}

/**
 * X5 · Sesión de soporte acotada. Mientras el operador está en la cuenta de un cliente, esta franja no se va: dice en qué cuenta está,
 * si solo mira o puede escribir, y trae «Salir». Escribir pide un permiso con su motivo, que dura 30 minutos y queda anotado.
 * Quien manda es el servidor: la franja solo muestra lo que él decide.
 */
export function AvisoDeSoporte() {
  const cuenta = useActiveAccount();
  const router = useRouter();
  const qc = useQueryClient();
  const ahora = useAhora();
  const [pidiendo, setPidiendo] = useState(false);
  const [motivo, setMotivo] = useState("");
  const esOperador = useSession((s) => !!s.user?.isPlatformAdmin);
  const activa = useSession((s) => s.activeAccountId);
  // Cuenta ajena = la activa no es propia. Vale también si la sesión todavía no la trae en su lista (una empresa recién creada).
  const cuentaId = esOperador && activa && (!cuenta || cuenta.porOperador) ? activa : null;

  const estado = useQuery({
    queryKey: llaveDeSoporte(cuentaId ?? ""),
    queryFn: () => adminService.soporte(cuentaId!),
    enabled: !!cuentaId,
    refetchInterval: 60_000,
  });
  const refrescar = estado.refetch;
  useEffect(() => {
    if (!cuentaId) return;
    const alRechazo = () => void refrescar();
    window.addEventListener(EVENTO_SOLO_LECTURA, alRechazo);
    return () => window.removeEventListener(EVENTO_SOLO_LECTURA, alRechazo);
  }, [cuentaId, refrescar]);

  const permiso = useMutation({
    mutationFn: (texto: string) => adminService.pedirPermisoDeEscritura(cuentaId!, texto),
    onSuccess: (nuevo: EstadoDeSoporte) => {
      qc.setQueryData(llaveDeSoporte(cuentaId!), nuevo);
      setPidiendo(false);
      toast.success("Ya puedes escribir durante 30 minutos. Todo queda anotado.");
    },
    onError: (e) => toast.error(e.message),
  });

  /** Deja la cuenta del cliente en la web: vuelve a la propia (o a ninguna), corta el tiempo real, borra lo que había en pantalla y va a «Empresas». */
  const volverAEmpresas = useCallback(() => {
    const { user, setActiveAccount } = useSession.getState();
    const propia = user?.accounts.find((a) => !a.porOperador);
    if (propia) setActiveAccount(propia.id);
    else useSession.setState({ activeAccountId: null });
    disconnectRealtime();
    qc.clear();
    router.push("/admin/empresas");
  }, [qc, router]);

  const salir = useMutation({
    mutationFn: () => adminService.salirDeCuenta(cuentaId!),
    onSuccess: volverAEmpresas,
    onError: (e) => toast.error(e.message),
  });

  // La entrada caducó (8 horas) o se cerró en otra pestaña: no se queda viendo datos del cliente sin aviso ni botón de salir.
  const caducada = !!cuentaId && estado.data?.vigente === false;
  useEffect(() => {
    if (caducada) volverAEmpresas();
  }, [caducada, volverAEmpresas]);

  // Sin entrada vigente no hay sesión de soporte que avisar (el servidor ya no deja pasar y la web vuelve a «Empresas»).
  if (!cuentaId || estado.data?.vigente === false || (!cuenta && !estado.data)) return null;
  const nombre = cuenta?.name ?? estado.data?.cuenta.name ?? "otra empresa";

  const escribeHasta = estado.data?.escribeHasta ?? null;
  const puedeEscribir = !!escribeHasta && new Date(escribeHasta).getTime() > ahora;
  const listo = motivo.trim().length >= MOTIVO_MINIMO;
  const cerrar = () => setPidiendo(false);

  return (
    <>
      <div
        role="status"
        aria-label="Sesión de soporte"
        data-testid="aviso-de-soporte"
        data-modo={puedeEscribir ? "escritura" : "lectura"}
        className="peer flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b-2 border-amber-500 bg-amber-100 px-3 py-2 text-[13px] text-amber-950 md:rounded-tl-[28px] md:px-8"
      >
        <p className="flex min-w-0 flex-1 basis-56 flex-wrap items-center gap-x-2 gap-y-1">
          {puedeEscribir ? <PencilLine className="size-4 shrink-0" aria-hidden /> : <Eye className="size-4 shrink-0" aria-hidden />}
          <span className="min-w-0 break-words">
            Estás en la cuenta de <strong>«{nombre}»</strong>
          </span>
          <span data-testid="modo-de-soporte" className="rounded-full border border-amber-600 bg-white px-2 py-0.5 text-[12px] font-semibold text-amber-950">
            {puedeEscribir ? `Puedes escribir hasta las ${hora(escribeHasta)}` : "Solo lectura"}
          </span>
        </p>
        <div className="flex w-full gap-2 sm:w-auto">
          {puedeEscribir ? null : (
            <Button
              type="button"
              className="h-11 flex-1 sm:flex-none"
              onClick={() => {
                setMotivo("");
                setPidiendo(true);
              }}
            >
              Permiso para escribir
            </Button>
          )}
          <Button type="button" variant="primary" className="h-11 flex-1 sm:flex-none" loading={salir.isPending} onClick={() => salir.mutate()}>
            Salir
          </Button>
        </div>
      </div>

      {pidiendo ? (
        <Dialog
          open
          onOpenChange={(v) => !v && cerrar()}
          title="Permiso para escribir"
          description={`Vas a poder cambiar datos de «${nombre}» durante 30 minutos. Queda anotado con tu nombre, el motivo y cada cambio que hagas.`}
          className="max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-h-[85dvh] max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]"
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!listo || permiso.isPending) return;
              permiso.mutate(motivo.trim());
            }}
          >
            <Field label="Motivo" hint={`Mínimo ${MOTIVO_MINIMO} letras. Lo ve solo el equipo de Redzy.`}>
              <Textarea aria-label="Motivo" className="text-base" rows={3} maxLength={300} enterKeyHint="done" autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: corregir la etiqueta que quedó mal" />
            </Field>
            {/* Pegado al borde de la ventana: con el teclado abierto el botón principal no se pierde al desplazar. */}
            <div className="sticky bottom-0 -mx-6 -mb-4 flex flex-col-reverse gap-2 border-t border-border bg-surface px-6 py-3 sm:flex-row sm:justify-end">
              <Button type="button" className="h-11" onClick={cerrar}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" className="h-11" disabled={!listo} loading={permiso.isPending}>
                Dar permiso
              </Button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </>
  );
}
