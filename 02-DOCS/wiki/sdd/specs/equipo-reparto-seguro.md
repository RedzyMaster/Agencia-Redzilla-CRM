---
type: spec
title: Spec — Equipo, parte 1 — reparto seguro, permisos de envío y eliminar en la ficha
description: Nada se asigna ni se queda con quien ya no atiende; gerente y asesor envían por defecto; «Eliminar contacto» en la ficha
tags: [sdd, spec, equipo, reparto, permisos]
timestamp: 2026-12-31T15:00:00Z
topic: sdd
slug: equipo-reparto-seguro
status: clarified
branch: feat/equipo-reparto-seguro
---

# Spec — Equipo, parte 1

> La persona responsable aprobó el 2026-12-31 la propuesta («Sí, haz la maqueta») y la [maqueta](../../../raw/maquetas/equipo/equipo.html) con «Sí, rama nueva». El resto de la maqueta (pantalla, ficha, reparto por reglas, equipos, rol Personalizado) va en partes siguientes.

## Problem & why

Los chats de una persona desactivada se quedan con ella, la IA puede entregarle más, y el servidor acepta asignar a cualquiera. Plantillas y difusiones exigen permiso aparte.

## Cost of not building it

- Clientes esperando a alguien que no puede entrar.

## The cheapest alternative

Repartir a mano al desactivar. Depende de que alguien se acuerde.

## Goals

- Todo chat sin resolver queda con alguien que atiende, o «Sin asignar» a la vista.

## Users & context

Propietario y administrador gestionan el equipo; gerente y asesor atienden.

## Behaviour

El reparto automático no cambia: por turnos y carga, solo conectados.

## What the user can do

1. Desactivar (o pasar a observador) y sus chats sin resolver se reparten solos.
2. Invitar gerente o asesor, que ya pueden usar plantillas y difusiones; el propietario o administrador puede quitarlo.
3. Eliminar un contacto desde su ficha.

## What result they get

Ningún cliente queda esperando a una persona sin acceso.

## What it must respect

- Solo se asigna a quien es de la cuenta, está activo y no es observador. Tomar uno mismo el chat sigue valiendo (incluye a quien entra como agencia).
- El historial de chats resueltos no se borra.
- Eliminar contacto: solo propietario, administrador y gerente, como hoy en la lista.

## How it proves it

- `backend/test/reparto-chats.e2e-spec.ts`, pruebas unitarias y de pantalla.

## Non-goals / out of scope

- Elegir qué hacer con los chats al desactivar, formas de reparto, equipos, rol Personalizado, invitación por enlace.

## Acceptance criteria

- AC1 Asignar a alguien desactivado, observador o de otra cuenta se rechaza.
- AC2 Al desactivar o pasar a observador, sus chats sin resolver pasan a un conectado; sin nadie, quedan «Sin asignar» con una nota.
- AC3 La entrega de la IA y el mensaje de un cliente nunca dejan el chat con quien no atiende.
- AC4 Gerentes y asesores de hoy quedan con plantillas y difusiones; los nuevos entran así; el observador nunca.
- AC5 La ficha muestra «Eliminar contacto» a propietario, administrador y gerente, pide confirmar y vuelve a la lista.

## Points to clarify

Ninguna.
