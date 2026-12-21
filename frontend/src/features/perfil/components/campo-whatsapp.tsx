"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Aviso, Input, Label, Select } from "@/components/ui/primitives";
import { mensajeDeError } from "@/features/auth/mensaje-de-error";
import { useSession } from "@/features/auth/store/session.store";
import { perfilService } from "../api/perfil.service";
import { MENSAJE_WHATSAPP, PAISES, armarWhatsapp, separarWhatsapp } from "../whatsapp-dueno";

/**
 * Formulario del WhatsApp del dueño: indicativo + número, en una columna. El número abre el teclado numérico del celular
 * (`type="tel"`, `inputMode="tel"`). Los campos y el botón miden al menos 44 px. Guarda en el servidor y, al salir bien, en la sesión.
 */
export function CampoWhatsapp({ onGuardado, textoBoton = "Guardar WhatsApp", secundario }: { onGuardado?: () => void; textoBoton?: string; secundario?: React.ReactNode }) {
  const guardado = useSession((s) => s.user?.whatsapp ?? null);
  const setWhatsapp = useSession((s) => s.setWhatsapp);
  const inicial = separarWhatsapp(guardado);
  const [indicativo, setIndicativo] = useState(inicial.indicativo);
  const [numero, setNumero] = useState(inicial.numero);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idNumero = useId();
  const idPais = useId();

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const completo = armarWhatsapp(indicativo, numero);
    if (!completo) {
      setError(MENSAJE_WHATSAPP);
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const r = await perfilService.guardarWhatsapp(completo);
      setWhatsapp(r.whatsapp);
      onGuardado?.();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={guardar} noValidate className="space-y-3">
      <div>
        <Label htmlFor={idPais}>País</Label>
        <Select id={idPais} value={indicativo} onChange={(e) => setIndicativo(e.target.value)} className="h-11 text-base sm:text-sm">
          {PAISES.map((p) => (
            <option key={p.indicativo} value={p.indicativo}>
              {p.nombre} (+{p.indicativo})
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor={idNumero}>Tu WhatsApp</Label>
        <div className="flex items-center gap-2">
          <span className="grid h-11 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 px-3 text-base font-medium sm:text-sm" aria-hidden>
            +{indicativo}
          </span>
          <Input
            id={idNumero}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder={PAISES.find((p) => p.indicativo === indicativo)?.ejemplo ?? ""}
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
            aria-invalid={error ? true : undefined}
            className="h-11 min-w-0 flex-1 text-base sm:text-sm"
          />
        </div>
        <p className="mt-1 text-xs text-muted">Aquí te avisamos del cobro de tu plan. Lo mandamos desde el número de soporte de Redzilla.</p>
      </div>
      {error ? <Aviso tone="danger">{error}</Aviso> : null}
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button type="submit" variant="primary" className="h-11 w-full sm:w-auto" loading={enviando}>
          {textoBoton}
        </Button>
        {secundario}
      </div>
    </form>
  );
}
