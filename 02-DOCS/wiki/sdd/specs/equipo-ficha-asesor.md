---
type: spec
title: Spec — Equipo, parte 2 — pantalla de Equipo y ficha del asesor
description: Lista de personas en tarjetas, ficha con cuenta, cifras, conexiones e historial, y vista de permisos por rol
tags: [sdd, spec, equipo, ficha]
timestamp: 2026-12-31T17:30:00Z
topic: sdd
slug: equipo-ficha-asesor
status: clarified
branch: feat/equipo-ficha
---

# Spec — Equipo, parte 2

> La persona responsable aprobó la [maqueta](../../../raw/maquetas/equipo/equipo.html) y pidió el 2026-12-31 seguir con «Sí, parte 2».

## Problem & why

No se ve cómo trabaja cada persona, con qué entra, ni se puede corregir su nombre. La pantalla actual está cargada.

## Cost of not building it

- Quien dirige no sabe quién tiene chats sin responder ni cuándo estuvo conectado.

## The cheapest alternative

Mirar Informes y Auditoría por separado. No muestran cómo entra cada quien ni se filtran por persona en un solo lugar.

## Goals

- Todo lo de una persona, en una ficha, filtrable por fechas.

## Users & context

Propietario y administrador ven la ficha y gestionan. Los demás ven la lista como hoy.

## Behaviour

Igual a la maqueta aprobada, con el encabezado real de Ajustes.

## What the user can do

1. Ver las personas en tarjetas (Activas, Invitadas, Desactivadas), buscar y abrir una ficha.
2. En la ficha: correo, con qué entra, avisos en el celular, chats abiertos, sin responder, por canal, conexiones e historial de lo que hizo, por fechas (hoy, ayer, 7, 15, 30 días o elegidas).
3. Enviarle el enlace para cambiar su contraseña.
4. Cambiar su nombre, su rol, sus permisos de envío, y desactivarla o activarla.
5. Ver qué puede hacer cada rol.

## What result they get

Una ficha por persona sin salir de Ajustes.

## What it must respect

- Nunca se muestra ni se escribe una contraseña. El correo solo lo cambia la propia persona.
- El nombre lo cambia otra persona solo si el miembro pertenece únicamente a esta cuenta (el nombre es el mismo en todas).
- La ficha y sus datos: solo propietario y administrador, solo de su cuenta.
- El propietario no se cambia desde otra cuenta de usuario.

## How it proves it

- Pruebas de servidor `backend/test/ficha-asesor.e2e-spec.ts` y de pantalla `frontend/e2e/ajustes-equipo.spec.ts`.

## Non-goals / out of scope

- Reparto por reglas, equipos, rol Personalizado, invitación por enlace y foto, «recibe chats nuevos».

## Acceptance criteria

- AC1 La ficha de un miembro de otra cuenta, o pedida por gerente, asesor u observador, se rechaza.
- AC2 Las cifras y el historial respetan las fechas elegidas.
- AC3 El enlace de contraseña llega al correo de la persona y la respuesta no lo contiene.
- AC4 Cambiar el nombre de quien pertenece a otra cuenta se rechaza con un mensaje claro.
- AC5 La pantalla se ve como la maqueta en computador y celular.

## Points to clarify

Ninguna.
