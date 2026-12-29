---
type: spec
title: Spec — J1 · Ingreso (login) y registro
description: Qué debe poder hacer una persona al entrar y registrarse en el plan Básico, y qué se oculta.
tags: [sdd, spec, ingreso]
timestamp: 2026-12-29T17:00:00Z
topic: sdd
slug: j1-ingreso-registro
status: approved (la persona responsable aprobó el resumen el 2026-12-29)
branch: feat/j1-basico
---

# Spec — J1 · Ingreso (login) y registro

> Escrita a partir del encargo y las respuestas de la persona responsable (2026-12-29), después de programar. La persona aprobó qué puede hacer, el resultado, lo que respeta, cómo se demuestra y lo que queda fuera. Los demás apartados se completaron después, con el texto del mismo encargo, sin cambiar el alcance.

## Problem & why

El ingreso y el registro muestran cosas que el plan Básico no tiene (botón «Correo», otros canales, «Plan Pro»), y quien llega nuevo puede esperar algo que no va a recibir.

## Cost of not building it

El plan Básico se vende con un ingreso que promete otra cosa.

## The cheapest alternative

Borrar esas piezas. Descartada: el encargo pide ocultar sin borrar.

## Goals

Que una persona nueva cree su cuenta, verifique el correo y entre sin ayuda, viendo solo lo que su plan tiene.

## Users & context

Quien crea una cuenta o entra al CRM, en celular o en computador.

## What the user can do

Crear su cuenta, verificar el correo, entrar, reenviar el correo, recuperar la contraseña y entrar con Google o con Facebook.

## What result they get

Entra sin ayuda. No ve el botón «Correo», otros canales ni «Plan Pro». El ingreso se ve como antes salvo lo pedido.

## What it must respect

- Mismo diseño y animaciones; cambios mínimos.
- Ocultar, no borrar. «Continuar con Facebook» se queda.
- El registro no confirma si un correo ya existe.
- Estándar de celular de la etapa 01 (375 y 1366 px).
- Sin migración; el backend no cambia.

## How it proves it

- `ingreso-basico.spec.ts`, `login-compacto.spec.ts`: sin «Correo», solo WhatsApp, sin «API», «Plan Pro» ni «demo»; errores en español; ojo de contraseña; «Ingresar» y «Recupera tu acceso» a la vista en celular.
- `registro.spec.ts`: crear, reenviar, verificar, recuperar y enlace vencido.
- `ingreso-google.spec.ts`, `ingreso-facebook.spec.ts`: entrar y permiso negado, con proveedores simulados.
- Capturas antes y después en `../../ftd/j1-capturas/`.

## Behaviour

El botón «Correo» y la ventana «Entra sin contraseña» no se muestran; su código se conserva. Google y Facebook van en dos columnas en computador y apilados en celular. Los avisos de error salen en español. La contraseña se puede ver al escribirla.

## Out of scope

Precio y prueba gratis (J4), envío de correos en producción sin permiso, cambios en la autenticación del servidor.

## Acceptance criteria

1. Una persona nueva crea su cuenta, verifica el correo y entra sin ayuda.
2. No se ve el botón «Correo», ni otros canales, ni «Plan Pro».
3. El ingreso se ve como antes salvo lo pedido.
4. Con el teclado abierto en celular, «Ingresar» y «Crear cuenta» siguen a la vista.
5. Registrar un correo que ya existe muestra la misma respuesta que uno nuevo.

## Points to clarify

Ninguno que bloquee. Quedan sin probar el correo en producción con un teléfono real y las cuentas reales de Google y Facebook.
