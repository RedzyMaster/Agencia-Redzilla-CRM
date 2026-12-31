---
type: spec
title: El propietario no pierde su rango por una invitación
branch: fix/propietario-no-se-degrada
timestamp: 2026-12-30T00:00:00Z
topic: sdd
slug: propietario-no-se-degrada
---

# El propietario no pierde su rango por una invitación

## Problem & why

Un administrador podía invitar el correo del propietario con otro rol. Si el propietario aceptaba con su contraseña, quedaba degradado.

## Cost of not building it

La cuenta puede quedarse sin propietario y nadie de la cuenta puede devolvérselo.

## The cheapest alternative

Avisar por pantalla. No impide la degradación.

## Goals

El propietario conserva su rango.

## Users & context

Propietario y administradores de una cuenta.

## Behaviour

Una invitación nunca le baja el cargo al propietario.

## What the user can do

Invitar a cualquier correo menos al del propietario.

## What result they get

«Ese correo es el del propietario de la cuenta» al invitarlo; «Ya eres el propietario de esta cuenta» al aceptar una invitación anterior.

## What it must respect

Las invitaciones de propietario de la plataforma siguen funcionando.

## How it proves it

Prueba de punta a punta en `backend/test/ajustes-equipo.e2e-spec.ts`, vista fallar antes del arreglo.

## Non-goals / out of scope

Cambiar de propietario.

## Acceptance criteria

- AC1 Invitar el correo del propietario (sin importar mayúsculas) responde 400.
- AC2 Aceptar con otro rol una invitación pendiente del propietario responde 400 y sigue siendo propietario.
- AC3 Nadie pasa a ser propietario cambiando su cargo en Equipo.

## Points to clarify

Ninguna.
