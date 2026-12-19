---
type: spec
title: Spec — X2 · Agencias sin cuenta: pantalla neutra
description: QUÉ y POR QUÉ de la pantalla neutra para quien es de una agencia y no tiene cuenta (pieza 2 de 7 del administrador aparte).
tags: [sdd, spec, auth, admin]
timestamp: 2026-12-19T20:00:00Z
topic: sdd
slug: x2-agencias-sin-cuenta
status: clarified
branch: feat/x2-admin-aparte
---

# Spec — X2 · Agencias sin cuenta: pantalla neutra

> Slug: `x2-agencias-sin-cuenta` · Status: clarified (el plan y las dos decisiones abiertas las aprobó la persona responsable en el chat, 2026-12-19) · Inherits: [constitution](../constitution.md)

## Problem & why

Quien entra con un usuario de agencia que no tiene ninguna cuenta se manda a `/admin/empresas` (`destinoDeEntrada`). Esa pantalla exige ser operador de la plataforma y el servidor contesta 403: la persona ve una pantalla rota. Aún no existe el panel de agencias.

## Cost of not building it

Una persona de agencia que se registra o recibe una invitación ve errores al primer ingreso y cree que el producto falla. No tiene cómo salir ni cómo pedir ayuda.

## The cheapest alternative

Cerrarle la sesión con un mensaje en el ingreso (lo que ya se hace con quien no tiene cuentas ni agencia). No sirve: deja a la persona fuera sin saber que su usuario existe ni cómo hablar con soporte.

## Goals

- Quien es de una agencia y no tiene cuenta entra a una pantalla clara en vez de un error, y puede salir o pedir ayuda.
- El administrador sigue siendo solo para el equipo de la plataforma.

## Non-goals / out of scope

- Panel de agencias; dirección y cookie propias del administrador; segundo factor; sesión de soporte acotada (otras piezas).
- Cambios en el servidor, en el diseño del ingreso o migraciones.

## Users & context

- **Persona de agencia sin cuenta:** invitada o registrada como parte de una agencia, aún sin cuenta de empresa; suele entrar desde el celular.
- **Operador de la plataforma:** equipo de Redzy; no cambia.

## What the user can do

Entrar, ver que su acceso aún no está disponible, cerrar sesión o escribir a soporte por WhatsApp.

## What result they get

Una pantalla clara, sin error 403 y sin menú de la app de clientes.

## What it must respect

- El servidor sigue exigiendo operador en todo `/admin`.
- El operador sigue entrando al administrador; quien tiene cuentas entra a la Bandeja; quien no tiene cuentas ni agencia sigue como hoy (sesión cerrada con mensaje).
- Celular a 375 px: pantalla completa, sin desplazamiento lateral, botones de al menos 44 px, textos que bajan de línea, contraste AA.

## How it proves it

Playwright en los 6 anchos del proyecto (375 y 1366 px incluidos): regla de entrada, pantalla sin 403 ni menú, tamaños táctiles, cerrar sesión, enlace de soporte, desvío de `/admin` a mano, operador intacto.

## Behaviour

Al ingresar (correo, Google o raíz), `destinoDeEntrada` decide: con cuentas → `/bandeja`; operador → `/admin/empresas`; solo agencia → `/sin-cuenta`; nada → sesión cerrada con mensaje. Dentro de la app, quien no tiene cuentas ni rol de plataforma es llevado a `/sin-cuenta` desde cualquier ruta.

## Decisions (aprobadas por la persona responsable)

- «Escribir a soporte» reutiliza el número y el enlace de asistencia de la pantalla «cuenta en pausa».
- Quien sin cuentas ni rol de plataforma abre cualquier ruta de la app, incluida `/admin/...` a mano, va a la pantalla neutra.

## Acceptance criteria

1. `destinoDeEntrada`: con cuentas → `/bandeja`; operador → `/admin/empresas`; solo agencia → `/sin-cuenta`; nada → `null`.
2. `/sin-cuenta` muestra «Tu acceso aún no está disponible», «Escribir a soporte» y «Cerrar sesión», sin menú y sin pedir nada a `/api/admin`.
3. A 375 y 1366 px no hay desplazamiento lateral ni vertical y los botones miden ≥ 44 px.
4. «Cerrar sesión» cierra la sesión en el servidor y lleva a `/login`.
5. `/admin/empresas` a mano, sin cuentas ni rol de plataforma, termina en `/sin-cuenta`.
6. Quien tiene cuenta que abre `/sin-cuenta` termina en `/bandeja`; el operador sigue en el administrador.

## Points to clarify

Ninguno abierto: las dos dudas (enlace de soporte y desvío de `/admin` a mano) las resolvió la persona responsable.
