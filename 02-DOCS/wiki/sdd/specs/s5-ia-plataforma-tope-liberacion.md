---
type: spec
title: Spec — S5 · IA de la plataforma: tope del Básico y liberación a mano
description: QUÉ y POR QUÉ del tope diario de 400 y de la liberación de la IA decidida por el dueño (tarea S5 de la salida a vender).
tags: [sdd, spec, ia, planes]
timestamp: 2026-12-21T18:00:00Z
topic: sdd
slug: s5-ia-plataforma-tope-liberacion
status: clarified
branch: feat/s5-salida
---

# Spec — S5 · IA de la plataforma: tope del Básico y liberación a mano

> Slug: `s5-ia-plataforma-tope-liberacion` · Status: clarified (las tres decisiones las tomó la persona responsable en el chat, 2026-12-21) · Inherits: [constitution](../constitution.md)

## Problem & why

El valor de respaldo del tope diario de la IA de arranque (`AI_PLATFORM_DAILY_CAP`) decía 300, mientras que el plan Básico sembrado en la base y el PRD decían 400. Además el PRD prometía que la IA se suelta sola tras 30 respuestas revisadas y 90 % de acierto, pero la app siempre la dejó en manos del dueño. Y la llave real de la IA de la plataforma aún no está puesta.

## Cost of not building it

Un plan nuevo sin fila de tope se frenaría en 300 sin que nadie lo decidiera, y el PRD prometería algo que el producto no hace: el cliente espera que la IA se suelte sola y no pasa nunca.

## The cheapest alternative

Dejar todo y avisar en una nota. No sirve: el número seguiría contradiciéndose entre código, ejemplos y PRD, y la promesa falsa quedaría escrita.

## Goals

- El tope del Básico es 400 al día en todos los sitios: base, respaldo del código y ejemplos de configuración.
- La liberación de la IA es a mano y el PRD lo dice; la app no promete lo contrario.
- La persona responsable tiene los pasos para poner la llave real en el panel y probar con una cuenta nueva.

## Non-goals / out of scope

- Soltar la IA sola (decidido que no), migraciones, pantallas nuevas, cambiar cómo se cuenta el tope.
- Poner la llave real: la pone la persona responsable; nunca se escribe en el repositorio ni en el chat.

## Users & context

- **Dueño o administrador de una cuenta:** revisa respuestas y decide cuándo soltar la IA.
- **Persona responsable de la plataforma:** pone la llave en «IA de la plataforma».

## What the user can do

El dueño ve cuándo la IA ya está lista (30 respuestas revisadas y 90 % de acierto) y decide apagar el entrenamiento y encender «Responde solo». Un asesor no puede soltarla.

## What result they get

La IA nunca responde sola a clientes reales sin que una persona autorizada lo decida. Un plan sin fila de tope usa 400.

## What it must respect

- Regla 10 de la constitución: ninguna llave en el repositorio ni en los ejemplos; el número que cambia no es un secreto.
- Regla 13: la pantalla de entrenamiento no cambia, y a 375 px y 1366 px no se desplaza de lado.
- Reglas 7 y 15: sin cambios de acceso entre cuentas; la decisión queda en `decisions.md`.

## How it proves it

Vitest: el respaldo es 400, el Básico sembrado es 400 y los ejemplos dicen 400. Playwright a 375 y 1366 px: la pantalla dice «Tú decides cuándo», no promete que se suelta sola y no se desplaza de lado.

## Behaviour

Sin la variable `AI_PLATFORM_DAILY_CAP`, el respaldo es 400. El Básico usa su fila (400). `trainingState` y la tarjeta de entrenamiento no cambian: lista no significa suelta.

## Decisions (aprobadas por la persona responsable)

- No hay llave real puesta hoy; se pone en el panel.
- Tope del Básico: 400.
- Liberación a mano.

## Acceptance criteria

- [ ] Sin `AI_PLATFORM_DAILY_CAP`, `parseEnv` devuelve 400. (Vitest)
- [ ] `backend/.env.example` y `deploy/.env.production.example` traen `AI_PLATFORM_DAILY_CAP=400`. (Vitest)
- [ ] La migración que siembra el Básico lo deja en 400. (Vitest)
- [ ] El PRD (M10) dice que la liberación es a mano y que nunca se suelta sola. (revisión del texto)
- [ ] La tarjeta de entrenamiento con 30 respuestas y 90 % dice «Tú decides cuándo», no promete soltarse sola y no se desplaza de lado a 375 y 1366 px. (Playwright)
- [ ] La decisión está en `decisions.md` con fecha, opciones y motivo. (revisión del texto)

## Points to clarify

Ninguno abierto. Pendiente fuera del código: la persona responsable pone la llave real en «IA de la plataforma» y, si el servidor tiene `AI_PLATFORM_DAILY_CAP=300` puesto a mano, lo cambia a 400 o lo quita.
