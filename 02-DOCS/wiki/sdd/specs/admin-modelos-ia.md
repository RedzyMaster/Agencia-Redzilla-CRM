---
type: spec
title: Spec — Elegir el modelo de la IA de arranque en el administrador
description: QUÉ y POR QUÉ de elegir el modelo de cada proveedor de la IA de arranque desde el panel del administrador.
tags: [sdd, spec]
timestamp: 2026-12-30T00:00:00Z
topic: sdd
slug: admin-modelos-ia
status: approved
branch: feat/admin-modelos-ia
---

# Spec — Elegir el modelo en el administrador

> Pedido por la persona responsable el 2026-12-30: «haz lo de que en el administrador se pueda elegir el modelo y que a los clientes no les deje elegir el nivel de razonamiento». Ficha escrita después de construir el cambio.

## Problem & why
La llave de la IA se pone en el administrador, pero el modelo venía fijo en el código. Quien paga la IA no podía cambiarlo por uno más barato o mejor sin pedir un cambio de programa.

## Cost of not building it
Cada cambio de modelo exige modificar el programa y volver a publicar. Si un modelo se retira o sube de precio, no hay reacción desde la plataforma.

## The cheapest alternative
Una variable de configuración en el servidor. No basta: la persona responsable no es técnica y no podría probar el modelo antes de usarlo.

## Goals
- Elegir el modelo de cada proveedor de la IA de arranque desde el panel.
- No guardar un modelo que no responde.

## Non-goals / out of scope
- Que los clientes elijan modelo o nivel de razonamiento.
- Escribir nombres de modelo libres.

## Users & context
El equipo de la plataforma, en computador o celular.

## What the user can do
En «IA de la plataforma», elegir el modelo de Groq, Gemini u OpenRouter de una lista.

## What result they get
Con llave puesta se prueba antes de guardar; si no responde, se queda el anterior y se explica por qué. El cambio queda en la auditoría.

## What it must respect
Sin elegir nada, todo sigue con el modelo de fábrica. Las llaves nunca aparecen en errores ni registros. Solo el equipo de la plataforma puede cambiarlo.

## How it proves it
Pruebas del servidor y de navegador; registro en `02-DOCS/raw/worklog/2026-12-30-admin-modelos-ia.md`.

## Behaviour
Cambiar el modelo afecta a las respuestas siguientes de la IA de arranque. No toca las cadenas propias de cada cuenta.

## Acceptance criteria
- Dado un modelo de la lista que responde, cuando se elige, entonces se guarda y la IA de arranque lo usa.
- Dado un modelo que no responde, cuando se elige, entonces no se guarda y el mensaje no contiene la llave.
- Dado un cambio guardado, cuando el servidor se reinicia, entonces sigue puesto.
- Dado un cambio guardado, cuando se mira la auditoría, entonces aparece quién lo hizo y qué modelo eligió.

## Points to clarify
- **decisión diferida** — el modelo se prueba solo con texto y con la primera llave del panel.

## Revisions
- 2026-12-30: primera versión.
