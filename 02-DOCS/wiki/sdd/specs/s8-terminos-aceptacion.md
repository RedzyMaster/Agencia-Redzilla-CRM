---
type: spec
title: Spec — S8 · Términos legales y aceptación al registrarse
description: QUÉ y POR QUÉ de los términos completos y de la aceptación obligatoria, con quién, cuándo y qué versión.
tags: [sdd, spec, auth, legal]
timestamp: 2026-12-22T15:00:00Z
topic: sdd
slug: s8-terminos-aceptacion
status: clarified
branch: feat/s8-salida
---

# Spec — S8 · Términos legales y aceptación al registrarse

> Slug: `s8-terminos-aceptacion` · Status: clarified · Created: 2026-12-22
> Inherits: [constitution](../constitution.md).
> Las decisiones y la migración las aprobó la persona responsable en la conversación del 2026-12-22. Este documento se escribió con el código ya hecho, al pedirlo el control de riesgo antes de subir.

## Problem & why

Los términos no dicen precio, cobro, gracia, corte, cancelación ni qué pasa con los datos. Nadie acepta nada al crear su cuenta.

## Cost of not building it

Se vendería sin condiciones escritas y sin prueba de que el cliente las aceptó.

## The cheapest alternative

Solo publicar el texto. No sirve: no queda constancia de quién lo aceptó.

## Goals

- Términos y privacidad completos, en español sencillo, marcados como borrador hasta su aprobación legal.
- Nadie crea su acceso sin aceptar.
- Queda guardado quién, cuándo, qué versión y por qué camino.

## Non-goals / out of scope

- Aceptación de cuentas existentes y de asesores invitados.
- Botón de cancelar y borrado automático de datos.
- Cambios en la pantalla de ingreso.

## Users & context

Quien se registra (correo, Google o Facebook) y el dueño que entra por invitación, sobre todo desde el celular.

## What the user can do

- Leer los términos y la privacidad desde la casilla, sin perder lo escrito.
- Marcar la casilla y crear su acceso.

## What result they get

- Una fila en `TermsAcceptance` con cuenta, persona, versión, camino y hora.

## What it must respect

- El servidor es quien rechaza, no solo la pantalla.
- Solo vale la versión vigente.
- Estándar de celular del PRD: 375 px, toque de 44 px, botón visible con el teclado.
- El texto no promete lo que la app no hace.

## How it proves it

- `backend/test/terminos-aceptacion.e2e-spec.ts`, `google-ingreso` y `facebook-ingreso`.
- `frontend/e2e/terminos-aceptacion.spec.ts` y `terminos.spec.ts`.

## Acceptance criteria

1. Los términos dicen precio, cobro por calendario, gracia, corte, cancelación, datos y contacto.
2. Sin aceptar la versión vigente no se crea acceso por ninguno de los cuatro caminos.
3. Cada acceso creado deja su aceptación; la de correo conserva la hora en que se marcó.
4. El asesor invitado no ve casilla.
5. La casilla y el botón principal se usan bien a 375 px.

## Behaviour

| Caso | Qué pasa |
| --- | --- |
| Registro, Google o Facebook sin marcar | La pantalla lo pide; el servidor responde 400 y no crea nada |
| Versión vieja del texto | Se rechaza y se pide actualizar la página |
| Registro por correo hecho antes del despliegue, sin verificar | El enlace ya no sirve; hay que registrarse otra vez |
| Invitación de dueño | Muestra la casilla y la exige |
| Invitación de otro cargo | Sin casilla |

## Assumptions

- El precio vigente del Básico es $80.000; si el administrador lo cambia, el texto se actualiza a mano.

## Points to clarify

- [decisión] Aprobación legal del texto y derecho de retracto: la hace la persona responsable antes de fusionar.
