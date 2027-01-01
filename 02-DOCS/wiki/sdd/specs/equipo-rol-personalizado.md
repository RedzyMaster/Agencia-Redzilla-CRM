---
type: spec
title: Spec — Equipo, rol Personalizado
description: Un rol a la medida de cada persona, con permisos y alcance de chats y contactos.
tags: [sdd, spec, equipo, permisos]
timestamp: 2027-01-01T00:30:00Z
topic: sdd
slug: equipo-rol-personalizado
status: clarified
branch: feat/equipo-rol-personalizado
---

# Spec — Equipo, rol «Personalizado»

> Maqueta aprobada: `02-DOCS/raw/maquetas/equipo/equipo.html`, pestaña «Permisos». La persona responsable decidió el 2026-12-31: todos los interruptores menos «Cambiar permisos», tres alcances, rama nueva.

## Problem & why

Los cinco roles fijos no sirven cuando una persona necesita un poco más o un poco menos que un asesor.

## Cost of not building it

- Para dejar que alguien vea la auditoría o invite gente hay que hacerlo administrador.

## The cheapest alternative

Sumar interruptores sueltos al asesor. No permite quitar ni ampliar lo que ve.

## Goals

- Encender solo lo que cada persona necesita, sin cambiar nada a los roles de hoy.

## Users & context

Propietario y administrador en Ajustes → Equipo → Permisos.

## Points to clarify

Ninguna.

## What the user can do

1. Poner a una persona el rol «Personalizado», al invitarla o después.
2. Encender: responder clientes, asignar chats, etiquetas, eliminar contactos, crear plantillas, enviar difusiones, ver asesores, invitar personas, modificar el bot, ver auditoría.
3. Elegir qué chats y contactos ve: todos, los de sus equipos o solo los suyos.

## What result they get

Esa persona puede exactamente lo encendido y ve exactamente su alcance.

## Behaviour

- Parte de un asesor: lo que no aparece en la lista funciona como para un asesor.
- Lo apagado se niega en el servidor, no solo en la pantalla.
- El alcance vale para chats y contactos. Embudo, seguimientos, difusiones e informes siguen siendo solo los suyos.
- «Los de sus equipos»: lo suyo, más los chats y contactos de los equipos donde está.
- Sin «responder clientes» no recibe chats en el reparto.
- Con «invitar personas» solo invita asesores u observadores, con correos que no sean ya del equipo, y sin dar más de lo que tiene. Al observador (lee todo) solo lo invita quien ya ve todos los chats.
- Sin «asignar chats» toma chats libres, pero no se los quita a un compañero ni cambia el responsable de un contacto.
- Nada de un contacto fuera de su alcance se lee ni se cambia.
- Con «modificar el bot» cambia la IA y su entrenamiento, no las llaves ni el consumo.

## What it must respect

- Cambiar roles y permisos es solo de propietario y administrador.
- Aislamiento por cuenta.
- Los roles actuales se comportan igual que antes.

## How it proves it

`backend/test/rol-personalizado.e2e-spec.ts` y `frontend/e2e/rol-personalizado.spec.ts`.

## Non-goals / out of scope

Cambiar permisos delegado, invitación por enlace sin correo, permisos por canal.

## Acceptance criteria

- [ ] AC1 Cada interruptor apagado devuelve 403 en su acción; encendido la permite.
- [ ] AC2 Cada alcance muestra en bandeja y contactos solo lo suyo, lo de sus equipos o todo.
- [ ] AC3 Una persona personalizada nunca puede cambiar roles, permisos ni contraseñas ajenas, ni invitar administradores o gerentes.
- [ ] AC4 Quitar el rol Personalizado borra sus permisos propios.
- [ ] AC5 Otra cuenta no se ve afectada ni puede leer estos permisos.
