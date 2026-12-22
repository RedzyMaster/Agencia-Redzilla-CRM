"use client";

import { Dialog as DialogPrimitive } from "radix-ui";
import { MessageCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActiveAccount, useSession } from "@/features/auth/store/session.store";
import { cn } from "@/lib/utils";
import { CampoWhatsapp } from "./campo-whatsapp";

/** ¿Falta pedirle el WhatsApp? Solo al propietario, y no con la cuenta bloqueada (ahí lo urgente es pagar) ni en «Suscripción». */
export function useWhatsappPendiente(bloqueada: boolean, ruta: string, bienvenidaPendiente: boolean): boolean {
  const user = useSession((s) => s.user);
  const rol = useActiveAccount()?.role;
  const pospuesto = useSession((s) => s.whatsappPospuesto);
  if (!user || rol !== "OWNER" || user.isPlatformAdmin) return false;
  return !user.whatsapp && !pospuesto && !bloqueada && !bienvenidaPendiente && !ruta.startsWith("/suscripcion");
}

/**
 * P4 · Se le pide al dueño su WhatsApp, justo después de la bienvenida (o al entrar si ya la vio y aún no lo dejó).
 * En el celular sube desde abajo y se cierra con «Ahora no» o con la «X»; en el computador es una ventana centrada.
 * «Ahora no» lo deja para el próximo ingreso. El campo de teléfono abre el teclado numérico y el botón queda visible aunque el teclado esté abierto.
 */
export function PedirWhatsappDueno({ open }: { open: boolean }) {
  const posponer = useSession((s) => s.posponerWhatsapp);
  const despues = posponer;
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(v) => !v && despues()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] animate-fade-in bg-black/40 backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          aria-describedby="whatsapp-dueno-desc"
          // El foco entra a la ventana, no a la «X»: así no sale un aro sobre el botón de cerrar al abrirse.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          tabIndex={-1}
          className={cn(
            "fixed z-[60] flex flex-col overflow-hidden bg-surface shadow-pop outline-none",
            // Celular: hoja que sube desde abajo, con tope de alto para que el teclado no la tape. Computador: ventana centrada.
            "max-sm:inset-x-0 max-sm:bottom-0 max-sm:max-h-[92dvh] max-sm:animate-sheet-up max-sm:rounded-t-2xl sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-32px)] sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:animate-dialog-in sm:rounded-2xl sm:border sm:border-border",
          )}
        >
          <div className="flex items-start justify-between gap-3 px-5 pt-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
                <MessageCircle className="size-5" />
              </span>
              <DialogPrimitive.Title className="font-display text-lg font-bold break-words">Deja tu WhatsApp</DialogPrimitive.Title>
            </div>
            <DialogPrimitive.Close aria-label="Cerrar" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-foreground">
              <X className="size-5" />
            </DialogPrimitive.Close>
          </div>
          <div className="overflow-y-auto px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <DialogPrimitive.Description id="whatsapp-dueno-desc" className="mb-4 text-sm text-muted">
              Para avisarte a tiempo de tu pago y de cualquier cambio en tu plan. Puedes cambiarlo cuando quieras en Perfil.
            </DialogPrimitive.Description>
            <CampoWhatsapp
              textoBoton="Guardar"
              secundario={
                <Button type="button" variant="ghost" className="h-11 w-full sm:w-auto" onClick={despues}>
                  Ahora no
                </Button>
              }
            />
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
