---
type: spec
title: Spec — Canales por miembro del equipo
description: Cada miembro que no es propietario ni administrador puede quedar limitado a algunos canales; solo ve, recibe y es avisado de esos chats.
tags: [sdd, spec, equipo, permisos]
timestamp: 2027-01-01T20:00:00Z
topic: sdd
slug: equipo-canales
status: clarified
branch: feat/equipo-canales
---

# Spec — Canales por miembro del equipo

## Problem & why
Hoy todo el equipo puede ver los chats de todas las líneas según su rol. El responsable pidió que, al invitar a alguien que no es administrador, se le den los canales.

## Cost of not building it
Un negocio con varias líneas no puede separar quién atiende cada una.

## The cheapest alternative
Separarlos por equipos de reparto: ordena quién recibe, pero no impide ver.

## Goals
Elegir al invitar y en la ficha qué canales ve cada miembro.

## Users & context
Propietario y administrador (eligen); gerente, asesor, observador y personalizado (quedan limitados).

## Non-goals / out of scope
Lista de contactos, embudo, informes, seguimientos y difusiones no se filtran por canal.

## What the user can do
Marcar canales al invitar y cambiarlos en la ficha.

## What result they get
La persona limitada ve en la bandeja solo los chats de esos canales, y solo esos le llegan en vivo, como aviso, llamada o reparto.

## What it must respect
Sin canales marcados = todos (nadie cambia al publicar). Propietario y administrador ven todo. Quien tiene canales limitados solo puede dar los suyos.

## How it proves it
Pruebas de integración y de pantalla de la rama.

## Behaviour
Al invitar o en la ficha se marcan canales. Al cambiarlos, las sesiones abiertas los toman sin volver a entrar.

## Acceptance criteria
- [x] AC1 Un miembro limitado no lista ni abre chats de otro canal.
- [x] AC2 No se le puede asignar un chat de otro canal, ni a mano ni por reparto.
- [x] AC3 Los avisos en vivo de un chat de otro canal no le llegan.
- [x] AC4 No puede dar acceso a canales que no ve, ni se aceptan canales de otra cuenta.
- [x] AC5 Notificaciones al celular y llamadas respetan el canal.

## Assumptions
Un canal borrado no amplía el acceso. Vuelta atrás: revertir el merge; las columnas nuevas pueden quedarse.

## Points to clarify
Ninguno.
