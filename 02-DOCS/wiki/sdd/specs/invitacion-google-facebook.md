---
type: spec
title: Spec — Unirse al equipo con Google o Facebook
description: Desde el enlace de invitación, la persona puede unirse con Google o Facebook sin que el enlace solo baste para entrar.
tags: [sdd, spec, auth, equipo]
timestamp: 2027-01-01T22:00:00Z
topic: sdd
slug: invitacion-google-facebook
status: clarified
branch: feat/invitacion-google-facebook
---

# Spec — Unirse al equipo con Google o Facebook

> Status: clarified (la persona responsable lo pidió en la lista de «Tu equipo» y confirmó «Sí, rama nueva» el 2027-01-01)
> Inherits: [constitution](../constitution.md)

## Problem & why

Quien recibe una invitación solo puede unirse con el código que llega a su correo. La lista pide poder unirse también con Facebook o Gmail, como en otras herramientas.

## Cost of not building it

La persona invitada tiene que buscar el código en su correo aunque ya tenga la sesión de Google abierta en el celular.

## The cheapest alternative

Dejar solo el código. Funciona, pero no cumple lo pedido.

## Goals

- La invitación muestra «Continuar con Google» y «Continuar con Facebook».
- El enlace solo no basta: quien invita también lo conoce. Entra quien demuestra que el correo invitado es suyo.

## Non-goals / out of scope

- Invitaciones sin correo (un enlace para cualquiera).
- Migraciones o variables nuevas.
- Cambiar cómo se entra o se crea una cuenta fuera de la invitación.

## Users & context

- Persona invitada (asesor, gerente, administrador, observador o propietario), casi siempre desde el celular.

## Behaviour

Abre el enlace, elige Google, Facebook o código, y termina dentro del equipo.

## What the user can do

- Unirse con Google si es la cuenta del correo invitado.
- Conectar Facebook y confirmar el correo con el código; si su Facebook ya estaba unido a ese correo, entra sin escribir nada.
- Seguir uniéndose solo con el código.

## What result they get

Queda en el equipo con el cargo, canales y permisos de la invitación, con la sesión abierta. La identidad queda unida para las siguientes entradas.

## What it must respect

- Facebook no dice si un correo está verificado: nunca une por el correo que entrega.
- El propietario acepta los términos vigentes antes de salir a Google o Facebook.
- Una identidad ya unida a otra persona se rechaza.

## How it proves it

Con las pruebas automáticas de abajo.

## Acceptance criteria

- AC1: Google con el correo invitado (verificado) une y abre sesión.
- AC2: Google con otro correo, o sin verificar, no crea ni une nada y la invitación sigue vigente.
- AC3: una invitación vencida o usada no se acepta.
- AC4: el propietario sin términos aceptados no entra.
- AC5: Facebook por primera vez no entra sin el código; con el código queda unido.
- AC6: un Facebook ya unido entra solo si su correo es el invitado.
- AC7: un token de invitación con forma rara se rechaza antes de guardarse o usarse en una redirección.

Pruebas: `backend/test/invitacion-social.e2e-spec.ts` y `frontend/e2e/invitacion-social.spec.ts`.

## Points to clarify

Ninguna.

## Assumptions

- El código al correo no se pide con Google: Google ya demostró ese correo.
- La foto de Google o Facebook solo llena el hueco; en el primer ingreso por código con Facebook no se copia (se trae la siguiente vez que entre con Facebook).
