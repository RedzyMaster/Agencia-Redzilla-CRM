---
type: spec
title: Spec — Equipo, formas de reparto
description: Elegir cómo se reparten los chats, quién recibe y qué pasa en cada caso
tags: [sdd, spec, equipo, reparto]
timestamp: 2026-12-31T20:00:00Z
topic: sdd
slug: equipo-reparto-modos
status: clarified
branch: feat/equipo-reparto-modos
---

# Spec — Formas de reparto

> Maqueta aprobada: `02-DOCS/raw/maquetas/equipo/equipo.html`, pestaña «Reparto». La persona responsable dijo «Sí, sigamos» el 2026-12-31.

## Problem & why

El negocio no puede elegir cómo le llegan los chats a su equipo.

## Cost of not building it

- Hay una sola forma de reparto y nadie la ve.
- Sin Redzy, los chats nuevos quedan sin responsable.

## The cheapest alternative

Explicar en pantalla la forma actual. No permite elegirla.

## Goals

- Elegir la forma y los límites del reparto, sin cambiar nada a quien no toque el ajuste.

## Users & context

Propietario y administrador, en Ajustes → Equipo → Reparto.

## Behaviour

Se guarda por cuenta. Vale para todo reparto automático (Redzy, reglas, tiempos vencidos y bajas).

## What the user can do

1. Elegir: por turnos, al que menos tiene, el primero que responde, o a mano.
2. Decidir si reciben solo los conectados, el máximo de chats, el horario y quién no recibe.
3. Repartir también los chats nuevos que Redzy no atiende.
4. Elegir qué pasa si alguien se desconecta o está ocupado, y si un cliente vuelve a escribir.
5. Ver el historial de asignaciones.

## What result they get

Los chats llegan como lo eligieron.

## What it must respect

- Sin ajuste guardado todo se comporta como antes («al que menos tiene», solo conectados, sin tope ni horario).
- Nunca recibe quien está desactivado o es solo observador.
- Cada cuenta lee y cambia solo su ajuste; solo propietario y administrador.
- Los tiempos de respuesta se siguen configurando en la Bandeja.
- La asignación a mano siempre funciona.

## How it proves it

- `backend/src/modules/routing/pick-advisor.spec.ts`, `backend/src/modules/routing/reglas-de-reparto.spec.ts`, `backend/test/reparto-modos.e2e-spec.ts`, `frontend/e2e/equipo-reparto.spec.ts`.

## Non-goals / out of scope

- Equipos y reparto por equipo, rol Personalizado, invitación sin correo.

## Acceptance criteria

- AC1 Cada forma reparte como dice.
- AC2 Con tope, quien llegó se salta; fuera de horario el chat espera.
- AC3 Quien se quitó del reparto no recibe.
- AC4 En «el primero que responde», quien responde un chat sin responsable se lo queda.
- AC5 Con «repartir los nuevos», un chat que espera a una persona se asigna solo.
- AC6 Con «pasar los sin responder», si la persona sigue ausente pasados unos minutos sus chats esperando cambian de manos.
- AC7 Un asesor no puede ver ni cambiar el ajuste.

## Points to clarify

Ninguna.
