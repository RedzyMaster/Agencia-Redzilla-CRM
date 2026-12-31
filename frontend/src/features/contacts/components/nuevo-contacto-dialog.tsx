"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Phone, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Input, Label } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { useContactMutations, useContactStats } from "../hooks/use-contacts";
import { LineaCarga } from "./linea-carga";

const VACIO = { telefono: "", correo: "", nombre: "", apellidos: "", linea: "" };

/** Los campos de la ventana: más altos y redondeados, con el ícono dentro a la izquierda. */
const CAMPO = "h-11 rounded-xl bg-surface-2/50 pl-10 shadow-none hover:border-foreground/30 focus:bg-surface";
const ICONO = "pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted transition-colors peer-focus:text-brand";

/** Las iniciales de quien se está escribiendo (o un círculo vacío). */
function iniciales(nombre: string, apellidos: string) {
  return ((nombre.trim()[0] ?? "") + (apellidos.trim()[0] ?? "")).toUpperCase();
}

/** Etiqueta con «(Obligatorio)» u «(Opcional)» en pequeño. */
function Campo({ etiqueta, htmlFor, obligatorio = false, children }: { etiqueta: string; htmlFor?: string; obligatorio?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <Label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-semibold">
        {etiqueta} <span className="text-xs font-normal text-muted">({obligatorio ? "Obligatorio" : "Opcional"})</span>
      </Label>
      {children}
    </div>
  );
}

/**
 * Ventana para añadir un contacto: celular (obligatorio), correo, nombre y apellidos, y la línea cuando la cuenta tiene más de una.
 * Si el celular o el correo ya son de una persona, no se duplica: se abre la que ya existía. «Continuar» lleva a la ficha.
 */
export function NuevoContactoDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (abierto: boolean) => void }) {
  const router = useRouter();
  const { create } = useContactMutations();
  const [form, setForm] = useState(VACIO);
  const { data: stats } = useContactStats("");
  const lineas = stats?.channels ?? [];
  const variasLineas = lineas.length > 1;
  // Con una sola línea no se pregunta: el contacto queda en ella.
  const lineaElegida = variasLineas ? form.linea : (lineas[0]?.id ?? "");
  const puedeContinuar = !!form.telefono.trim() && (!variasLineas || !!form.linea);

  const cerrar = () => {
    setForm(VACIO);
    onOpenChange(false);
  };

  const continuar = () =>
    create.mutate(
      {
        phone: form.telefono.trim() || undefined,
        email: form.correo.trim() || undefined,
        firstName: form.nombre.trim() || undefined,
        lastName: form.apellidos.trim() || undefined,
        channelId: lineaElegida || undefined,
      },
      {
        onSuccess: (r) => {
          cerrar();
          if (!r.created) toast("Ese contacto ya existía: se abrió su ficha");
          router.push(`/contactos/${r.personId}`);
        },
      },
    );

  return (
    <Dialog
      open={open}
      onOpenChange={(abierto) => (abierto ? onOpenChange(true) : cerrar())}
      title="Nuevo Contacto"
      description="Si el celular o el correo ya existen, no se realizará duplicidad en la base de datos."
      footer={
        <>
          <Button variant="ghost" onClick={cerrar}>
            Cancelar
          </Button>
          <Button variant="primary" loading={create.isPending} disabled={!puedeContinuar} onClick={continuar}>
            Continuar
          </Button>
        </>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (puedeContinuar && !create.isPending) continuar();
        }}
      >
        {/* Los botones están en el pie de la ventana, fuera del formulario: sin este, Enter no enviaría. */}
        <button type="submit" hidden tabIndex={-1} aria-hidden />

        {/* Un círculo que se llena con las iniciales a medida que se escribe el nombre. */}
        <div aria-hidden className="flex flex-col items-center gap-2 rounded-2xl bg-brand-soft/50 py-4">
          <span className={cn("grid size-16 place-items-center rounded-full border-2 border-dashed text-xl font-bold transition-all", iniciales(form.nombre, form.apellidos) ? "border-brand bg-brand text-brand-foreground shadow-md shadow-brand/25" : "border-brand/40 bg-surface text-brand/60")}>
            {iniciales(form.nombre, form.apellidos) || <UserRound className="size-7" strokeWidth={1.5} />}
          </span>
          <span className="max-w-full truncate px-4 text-[13px] font-medium text-muted">{[form.nombre.trim(), form.apellidos.trim()].filter(Boolean).join(" ") || "Contacto sin nombre todavía"}</span>
        </div>

        <Campo etiqueta="Número de celular" htmlFor="nc-telefono" obligatorio>
          <div className="relative">
            <Input id="nc-telefono" inputMode="tel" autoComplete="off" autoFocus value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} placeholder="300 123 4567" className={cn("peer", CAMPO)} />
            <Phone className={ICONO} />
          </div>
          <p className="mt-1.5 pl-1 text-xs text-muted">Acepta +57, espacios o puntos.</p>
        </Campo>
        <Campo etiqueta="Dirección de email" htmlFor="nc-correo">
          <div className="relative">
            <Input id="nc-correo" type="email" autoComplete="off" value={form.correo} onChange={(e) => setForm({ ...form, correo: e.target.value })} placeholder="nombre@correo.com" className={cn("peer", CAMPO)} />
            <Mail className={ICONO} />
          </div>
        </Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Nombre" htmlFor="nc-nombre">
            <div className="relative">
              <Input id="nc-nombre" autoComplete="off" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} maxLength={60} className={cn("peer", CAMPO)} />
              <UserRound className={ICONO} />
            </div>
          </Campo>
          <Campo etiqueta="Apellidos" htmlFor="nc-apellidos">
            <div className="relative">
              <Input id="nc-apellidos" autoComplete="off" value={form.apellidos} onChange={(e) => setForm({ ...form, apellidos: e.target.value })} maxLength={60} className={cn("peer", CAMPO)} />
              <UserRound className={ICONO} />
            </div>
          </Campo>
        </div>
        {variasLineas ? <LineaCarga value={form.linea} onChange={(v) => setForm({ ...form, linea: v })} obligatorio /> : null}
      </form>
    </Dialog>
  );
}
