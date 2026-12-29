"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/primitives";
import { authService } from "../api/auth.service";
import { mensajeDeError } from "../mensaje-de-error";
import { useBotonALaVista } from "../teclado";
import { useAvisoDeGoogle } from "../use-aviso-de-google";
import { useAvisoDeFacebook } from "../use-aviso-de-facebook";
import { BotonFacebook } from "./boton-facebook";
import { CampoClave } from "./campo-clave";
import { AccesoMarco, BOTON_ACCESO, CAMPO_ACCESO, ENLACE_ACCESO } from "./acceso-marco";
import { BotonGoogle } from "./boton-google";
import { CasillaTerminos, FALTA_ACEPTAR } from "@/features/legal/casilla-terminos";
import { VERSION_TERMINOS } from "@/features/legal/version";

const schema = z.object({
  businessName: z.string().trim().min(2, "Escribe el nombre de tu negocio").max(80, "El nombre es demasiado largo"),
  email: z.string().trim().email("Escribe un correo válido"),
  password: z.string().min(10, "Usa al menos 10 caracteres").max(200, "La contraseña es demasiado larga"),
  acepto: z.boolean().refine((v) => v, FALTA_ACEPTAR),
});
type Values = z.infer<typeof schema>;

const ERROR = "mt-1 text-xs leading-4 text-danger empty:hidden";

export function RegistroForm() {
  const [enviado, setEnviado] = useState<Values | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reenvio, setReenvio] = useState<"listo" | "enviando" | "hecho">("listo");
  const avisoGoogle = useAvisoDeGoogle();
  const avisoFacebook = useAvisoDeFacebook();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { businessName: "", email: "", password: "", acepto: false } });

  const registrar = ({ businessName, email, password }: Values) => authService.register({ businessName, email, password, termsVersion: VERSION_TERMINOS });

  const formulario = useRef<HTMLFormElement>(null);
  useBotonALaVista(formulario);

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      await registrar(values);
      setEnviado(values);
    } catch (e) {
      setError(mensajeDeError(e));
    }
  });

  const reenviar = async () => {
    if (!enviado) return;
    setError(null);
    setReenvio("enviando");
    try {
      await registrar(enviado);
      setReenvio("hecho");
    } catch (e) {
      setError(mensajeDeError(e));
      setReenvio("listo");
    }
  };

  if (enviado) {
    return (
      <AccesoMarco
        conRedzy
        titulo="Revisa tu correo"
        subtitulo={
          <>
            Enviamos un mensaje a <strong>{enviado.email}</strong>. Ábrelo y toca «Verificar mi correo». Si no lo ves, mira en spam.
          </>
        }
      >
        {reenvio === "hecho" ? <p role="status" className="mb-3 text-sm text-zinc-700">Te lo enviamos otra vez.</p> : null}
        {error ? <p role="alert" className="mb-3 text-sm text-danger">{error}</p> : null}
        <Button type="button" variant="primary" size="lg" className={BOTON_ACCESO} loading={reenvio === "enviando"} disabled={reenvio === "hecho"} onClick={reenviar}>
          Reenviar correo
        </Button>
        <div className="mt-2 flex flex-wrap justify-center gap-x-4">
          <button
            type="button"
            className={ENLACE_ACCESO}
            onClick={() => {
              setEnviado(null);
              setReenvio("listo");
            }}
          >
            Cambiar mis datos
          </button>
          <Link href="/login" className={ENLACE_ACCESO}>
            Volver al ingreso
          </Link>
        </div>
      </AccesoMarco>
    );
  }

  const { errors, isSubmitting } = form.formState;
  return (
    <AccesoMarco conRedzy titulo="Crea tu cuenta" subtitulo="Atiende tus chats en minutos.">
      {/* A8 · Si Google devolvió un problema, se dice arriba, antes del formulario */}
      {avisoGoogle ?? avisoFacebook ? (
        <p role="alert" className="mb-2 rounded-md bg-danger/10 px-2 py-1.5 text-left text-xs leading-4 break-words text-danger">
          {avisoGoogle ?? avisoFacebook}
        </p>
      ) : null}
      {/* S8 · Con el teclado abierto (pantalla baja) los campos se juntan para que «Crear cuenta» siga a la vista. */}
      <form ref={formulario} onSubmit={onSubmit} noValidate className="space-y-2 text-left [@media(max-height:500px)]:space-y-1">
        <Field label="Nombre del negocio">
          <Input type="text" aria-label="Nombre del negocio" autoComplete="organization" enterKeyHint="next" className={CAMPO_ACCESO} {...form.register("businessName")} />
          <p className={ERROR}>{errors.businessName?.message}</p>
        </Field>
        <Field label="Correo">
          <Input type="email" aria-label="Correo" inputMode="email" autoComplete="email" autoCapitalize="none" enterKeyHint="next" className={CAMPO_ACCESO} {...form.register("email")} />
          <p className={ERROR}>{errors.email?.message}</p>
        </Field>
        <Field label="Contraseña">
          <CampoClave aria-label="Contraseña" autoComplete="new-password" placeholder="Mínimo 10 caracteres" enterKeyHint="go" className={CAMPO_ACCESO} {...form.register("password")} />
          <p className={ERROR}>{errors.password?.message}</p>
        </Field>
        <CasillaTerminos {...form.register("acepto")} error={errors.acepto?.message} />
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <Button type="submit" variant="primary" size="lg" className={BOTON_ACCESO} loading={isSubmitting}>
          Crear cuenta
        </Button>
      </form>
      {/* A8 · Con Google no hay contraseña ni correo de confirmación: solo falta el nombre del negocio. Va debajo del formulario para que «Crear cuenta» siga a la vista con el teclado abierto. */}
      <div className="my-2 flex items-center gap-3 text-xs text-zinc-600">
        <span aria-hidden className="h-px flex-1 bg-zinc-200" /> o <span aria-hidden className="h-px flex-1 bg-zinc-200" />
      </div>
      <BotonGoogle origen="registro" />
      <BotonFacebook origen="registro" className="mt-2" />
      <Link href="/login" className={ENLACE_ACCESO}>
        Ya tengo cuenta
      </Link>
    </AccesoMarco>
  );
}
