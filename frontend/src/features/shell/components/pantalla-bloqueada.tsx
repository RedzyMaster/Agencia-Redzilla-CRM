"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { CreditCard, LifeBuoy, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HojaInferior } from "@/components/ui/hoja-inferior";
import { Aviso } from "@/components/ui/primitives";
import { Mascot } from "@/components/brand/brand";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { usePagar, useResumenDeCobro } from "../hooks/use-cobro";
import { useDesconectarWhatsApp, useWhatsAppConectados } from "../hooks/use-desconectar";
import { esPlanDemo, PRECIO_MENSUAL_COP, pesos } from "../planes";
import { useNumeroSoporte } from "../hooks/use-numero-soporte";
import { enlaceDeAyuda } from "../soporte";
import { VueltaDeBold } from "./suscripcion-page";
import { DesgloseDeCobro } from "./desglose-de-cobro";

const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * La única pantalla de una cuenta bloqueada por falta de pago (A4, módulo M3). Redzy explica en una frase qué pasó y qué se recupera;
 * solo hay tres cosas por hacer: pagar, desconectar el WhatsApp o escribir a asistencia. Cabe en una vista del celular, sin desplazarse.
 */
export function PantallaBloqueada() {
  const cuenta = useActiveAccount();
  const numeroSoporte = useNumeroSoporte();
  const resumen = useResumenDeCobro();
  const pagar = usePagar();
  const conectados = useWhatsAppConectados();
  const desconectar = useDesconectarWhatsApp();
  const vuelta = useSearchParams().get("pago");
  const [confirmando, setConfirmando] = useState(false);

  const demo = esPlanDemo(cuenta?.plan);
  // A6 · El precio es el del plan de la cuenta. Mientras carga se muestra el del Básico; si el plan no tiene precio definido (null) no se puede pagar.
  const precio = resumen.data ? resumen.data.precioMensualCop : (PRECIO_MENSUAL_COP.Básico ?? null);
  const sinPrecio = precio === null;
  const cobro = resumen.data?.cobro ?? null;
  const puedeDesconectar = cuenta?.role === "OWNER" || cuenta?.role === "ADMIN";
  const quedan = conectados.data ?? [];
  const yaDesconectado = conectados.isSuccess && quedan.length === 0;

  return (
    <div className="flex min-h-full flex-1 flex-col items-center justify-center gap-3 px-4 py-4 text-center sm:gap-4 sm:py-6" data-testid="pantalla-bloqueada">
      <Mascot pose="renovacion" size={64} className="shadow-card sm:size-[104px]" />
      <div className="max-w-md space-y-1.5">
        <h1 className="font-display text-xl font-bold sm:text-2xl">Tu cuenta está en pausa</h1>
        <p className="text-sm text-foreground/80">
          {demo ? "Tu prueba gratuita terminó y no vimos el pago." : cuenta?.planVenceEl ? `Tu servicio se cortó el ${fecha(cuenta.planVenceEl)} por falta de pago.` : "Tu servicio se cortó por falta de pago."} {cuenta?.basico ? "La IA y los envíos están detenidos." : "La IA, los flujos y los envíos están detenidos."}
        </p>
        <p className="text-sm text-foreground/80">Al pagar todo vuelve solo: tus chats, contactos y automatizaciones siguen aquí.</p>
      </div>

      {vuelta ? <VueltaDeBold id={vuelta} /> : null}

      <div className="flex w-full max-w-sm flex-col gap-2.5">
        {cobro ? <DesgloseDeCobro cobro={cobro} titulo="Para volver, hoy pagas" compacto /> : null}
        {resumen.isError && !cobro ? <Aviso tone="warning">No pudimos mostrar el total en este momento. Puedes pagar igual: Bold te muestra el valor antes de cobrar.</Aviso> : null}
        <Button variant="primary" size="lg" className="h-12 w-full text-base" onClick={() => pagar.mutate()} loading={pagar.isPending} disabled={sinPrecio}>
          <CreditCard /> {sinPrecio ? "Precio por definir" : cobro ? `Pagar ${pesos(cobro.montoCop)}` : "Pagar"}
        </Button>
        {pagar.isError ? <Aviso tone="danger">{pagar.error.message}</Aviso> : null}
        {puedeDesconectar && !yaDesconectado ? (
          <Button size="lg" className="w-full" onClick={() => setConfirmando(true)} disabled={!quedan.length}>
            <Unplug /> Desconectar mi WhatsApp
          </Button>
        ) : null}
        <Button asChild size="lg" className="w-full">
          <a href={enlaceDeAyuda(cuenta?.name, numeroSoporte)} target="_blank" rel="noopener noreferrer">
            <LifeBuoy /> Escribir a asistencia
          </a>
        </Button>
        {puedeDesconectar && !yaDesconectado ? <p className="text-[13px] text-foreground/80" data-testid="recordatorio-desconectar">Si no vas a pagar ahora, puedes desconectar tu WhatsApp para usar tu número en otra parte.</p> : null}
        {yaDesconectado ? <p role="status" className="text-[13px] text-muted">Tu WhatsApp está desconectado. Tus chats se conservan.</p> : null}
      </div>

      <HojaInferior
        open={confirmando}
        onOpenChange={setConfirmando}
        title="¿Desconectar tu WhatsApp?"
        description="Podrás usar tu número en otra parte."
        footer={
          <div className="flex flex-col gap-2">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              loading={desconectar.isPending}
              onClick={() => desconectar.mutate(quedan.map((c) => c.id), { onSuccess: () => setConfirmando(false) })}
            >
              Sí, desconectar
            </Button>
            <Button size="lg" className="w-full" onClick={() => setConfirmando(false)}>Ahora no</Button>
          </div>
        }
      >
        <p className="text-sm text-foreground/80">Tu cuenta sigue en pausa y tus chats, contactos y datos se conservan. Para volver a conectarlo, paga y conéctalo de nuevo desde Ajustes.</p>
        {desconectar.isError ? <Aviso tone="danger" className="mt-3">{desconectar.error.message}</Aviso> : null}
      </HojaInferior>
    </div>
  );
}
