---
type: spec
title: Spec — Pruebas que ya fallaban en desarrollo y zonas de toque del chat
description: Dejar en verde las pruebas rojas de desarrollo y hacer tocables los botones del chat en celular.
tags: [sdd, spec, pruebas, bandeja]
timestamp: 2026-12-22T19:00:00Z
topic: sdd
slug: pruebas-rojas-desarrollo
status: approved
branch: claude/zealous-blackwell-86b7d6
---

# Spec — Pruebas que ya fallaban en desarrollo

> Status: approved. Aprobada por la persona responsable el 2026-12-22 («Sí, apruebo la spec»).
> Inherits: [constitution v1.3.0](../constitution.md).

## Problem & why

`desarrollo` tenía pruebas que fallaban sin ningún cambio encima, así que un fallo nuevo se confundía con los viejos.

## Cost of not building it

Cada cambio nuevo llega con fallos viejos mezclados y alguien tiene que separarlos a mano antes de integrar.

## The cheapest alternative

Anotar la lista de fallos conocidos y ignorarlos. No sirve: esconde fallos nuevos en esas mismas pruebas.

## Goals

- Las pruebas señaladas vuelven a decir la verdad sobre el sistema.
- El chat en celular se puede usar con el dedo.

## Users & context

Quien integra cambios en `desarrollo`, y quien atiende chats desde el celular.

## What the user can do

Tocar con el dedo, en el chat de celular, Volver, el interruptor de Redzy, las acciones de un mensaje y la caja de escribir
sin fallar el toque, y abrir la ficha tocando el nombre.

## What result they get

Las pruebas de la API y las dos de pantalla señaladas pasan. El chat se ve igual que antes.

## What it must respect

- No cambia ninguna regla de cobro, de planes ni de permisos: en esas partes solo se corrigen pruebas.
- Se ve igual, salvo que el teléfono en celular pierde el icono de copiar. Regla 13 de la constitución.
- No se fusiona sin la persona responsable.

## How it proves it

Con las pruebas citadas en los criterios de aceptación y capturas a 375 px.

## Behaviour

En celular el teléfono del encabezado es solo texto (decidido por la persona responsable el 2026-12-22):
se copia desde la ficha. En computador no cambia.

## Non-goals / out of scope

- Otras pruebas de pantalla que fallan y no estaban en la lista.

## Acceptance criteria

- [x] Las 7 pruebas de la API que fallaban pasan.
- [x] `frontend/e2e/redzy.spec.ts:39` pasa repetida en celular.
- [x] Los botones citados y el nombre miden 44 px (`recorrido-celular.spec.ts`), con capturas a 375 px.
- [x] En celular el teléfono no es botón y se copia desde la ficha (`encabezado-del-chat.spec.ts`).

## Assumptions

- Las pruebas que esperaban reglas antiguas se actualizan a la regla vigente, no al revés.

## Points to clarify

Ninguno abierto.
