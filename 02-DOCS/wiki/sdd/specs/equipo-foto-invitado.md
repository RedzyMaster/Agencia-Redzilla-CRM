---
type: spec
title: Spec — Equipo, parte 3 — la persona invitada pone su nombre y su foto
description: Foto opcional al aceptar la invitación y en el Perfil
tags: [sdd, spec, equipo, invitacion]
timestamp: 2026-12-31T19:00:00Z
topic: sdd
slug: equipo-foto-invitado
status: clarified
branch: feat/equipo-invitacion
---

# Spec — Equipo, parte 3

> La persona responsable pidió el 2026-12-31 seguir («sigamos trabajando y sube todo»). Punto 8 del pedido de Equipo.

## Problem & why

Las personas del equipo se ven como dos letras; quien entra no puede poner su foto.

## Cost of not building it

- El equipo cuesta más de reconocer en la lista y en la ficha.

## The cheapest alternative

Tomar solo la foto de Google. No sirve a quien entra con correo.

## Goals

- Foto opcional y propia.

## Users & context

Quien acepta una invitación y cualquiera desde su Perfil.

## Behaviour

Elige una imagen, se recorta cuadrada y pequeña en su equipo, y se guarda.

## What the user can do

1. Poner su foto al aceptar la invitación (opcional).
2. Cambiarla o quitarla en Perfil.

## What result they get

Su foto en las tarjetas y la ficha de Equipo.

## What it must respect

- Solo cada persona cambia su foto.
- Solo JPEG pequeño generado por la pantalla; nada de enlaces ni otros archivos.
- Aceptar una invitación con un usuario que ya existe no le cambia la foto ni el nombre.

## How it proves it

- `backend/test/foto-perfil.e2e-spec.ts` y `frontend/e2e/foto-perfil.spec.ts`.

## Non-goals / out of scope

- Invitación sin correo, equipos, reparto, rol Personalizado.

## Acceptance criteria

- AC1 La foto elegida al aceptar queda en la persona nueva.
- AC2 Se rechaza lo que no sea un JPEG pequeño.
- AC3 Un usuario existente conserva su foto.
- AC4 En Perfil se puede cambiar y quitar.

## Points to clarify

Ninguna.
