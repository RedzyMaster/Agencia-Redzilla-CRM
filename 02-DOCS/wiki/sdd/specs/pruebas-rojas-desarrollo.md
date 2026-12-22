---
type: spec
title: Spec — Pruebas que ya fallaban en desarrollo y zonas de toque del chat
description: Dejar en verde las pruebas rojas de desarrollo y hacer tocables los botones del chat en celular.
tags: [sdd, spec, pruebas, bandeja]
timestamp: 2026-12-22T19:00:00Z
topic: sdd
slug: pruebas-rojas-desarrollo
status: draft
branch: claude/zealous-blackwell-86b7d6
---

# Spec — Pruebas que ya fallaban en desarrollo

> Status: draft. Falta la aprobación de la persona responsable.
> Inherits: [constitution v1.3.0](../constitution.md).

## Problem & why

`desarrollo` tenía pruebas que fallaban sin ningún cambio encima, así que un fallo nuevo se confundía con los viejos.

## Lo que puede hacer la persona

Tocar con el dedo, en el chat de celular, Volver, el interruptor de Redzy, las acciones de un mensaje y la caja de escribir
sin fallar el toque, y abrir la ficha tocando el nombre. En celular el teléfono del encabezado es solo texto
(decidido por la persona responsable el 2026-12-22): se copia desde la ficha. En computador no cambia.

## El resultado que recibe

Las pruebas de la API y las dos de pantalla señaladas dicen la verdad sobre el sistema. El chat se ve igual que antes.

## Lo que debe respetar

- No cambia ninguna regla de cobro, de planes ni de permisos: en esas partes solo se corrigen pruebas.
- Se ve igual, salvo que el teléfono en celular pierde el icono de copiar. Regla 13 de la constitución.
- No se fusiona sin la persona responsable.

## Cómo lo demuestra

- [ ] Las 7 pruebas de la API que fallaban pasan.
- [ ] `frontend/e2e/redzy.spec.ts:39` pasa repetida en celular.
- [ ] Los botones citados y el nombre miden 44 px (`recorrido-celular.spec.ts`), con capturas a 375 px.
- [ ] En celular el teléfono no es botón y se copia desde la ficha (`encabezado-del-chat.spec.ts`).

## Fuera de alcance

- Otras pruebas de pantalla que fallan y no estaban en la lista.
