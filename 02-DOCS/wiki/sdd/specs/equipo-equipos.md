---
type: spec
title: Spec — Equipo, equipos de asesores
description: Equipos con filtros en bandeja y contactos, y reparto por equipo.
tags: [sdd, spec, equipo, equipos, reparto]
timestamp: 2026-12-31T21:00:00Z
slug: equipo-equipos
topic: sdd
branch: feat/equipo-equipos
status: clarified
---

# Spec — Equipo, equipos de asesores

> Maqueta aprobada: `02-DOCS/raw/maquetas/equipo/equipo.html`, pestaña «Equipos». La persona responsable pidió el 2026-12-31: «Haz el paso 1 y luego detente».

## Problem & why

El negocio no puede agrupar a sus asesores (Ventas, Soporte), ver los chats y clientes de un grupo ni repartir distinto en cada uno.

## Cost of not building it

- Los chats de ventas y de soporte se mezclan y se reparten entre todos.
- No se puede saber cómo va cada grupo.

## The cheapest alternative

Usar etiquetas para marcar el área. No agrupa personas ni reparte dentro del grupo.

## Goals

- Agrupar asesores, filtrar por grupo y repartir dentro de él, sin cambiar nada a quien no cree equipos.

## Users & context

Propietario y administrador en Ajustes → Equipo; gerentes y asesores en la bandeja y contactos.

## Points to clarify

Ninguna.

## What the user can do

1. En Ajustes → Equipo → Equipos (propietario y administrador): crear, editar y borrar equipos con nombre, color, personas y, si quiere, los canales que atiende. El gerente los ve.
2. Ver por equipo sus clientes, chats abiertos y sin responder, y abrir la bandeja o contactos filtrados.
3. Filtrar la bandeja y contactos por equipo.
4. En un chat, pasarlo a un equipo.
5. En Reparto, elegir las reglas de cada equipo, o dejar las del negocio; y a qué equipo pasa cuando no hay nadie disponible.

## What result they get

Cada grupo ve y atiende lo suyo, con sus propias reglas si quiere.

## Behaviour

Vale para todo reparto automático y para pasar un chat a mano.

## What it must respect

- Un chat recibe equipo por su canal (cuando entra o cuando hay que repartirlo) o porque alguien lo pasa. Un canal es de un solo equipo.
- «Chats de un equipo»: los que llevan ese equipo, y los que no llevan ninguno y atiende alguien del equipo.
- «Clientes de un equipo»: los que tienen un chat de ese equipo o su responsable es del equipo.
- Un chat con equipo se reparte solo entre las personas activas del equipo, con sus reglas y su propio turno.
- El filtro por equipo nunca amplía lo que un asesor ya puede ver.
- Con «el primero que responde», el asesor ve por tomar solo los chats de sus equipos y, si el negocio reparte así, los que no tienen equipo.
- Sin equipos creados, todo se comporta como antes.

## Acceptance criteria

- [ ] Otra cuenta no puede ver, cambiar ni borrar mis equipos, ni meter en ellos personas, canales o chats ajenos.
- [ ] Solo propietario y administrador crean, editan, borran equipos y cambian sus reglas.
- [ ] Un chat nuevo de un canal con equipo queda en ese equipo y se reparte entre sus personas.
- [ ] Pasar un chat a un equipo lo deja con alguien de ese equipo o sin asignar, con nota.
- [ ] Sin nadie disponible y con equipo de respaldo, pasa a ese equipo.
- [ ] La bandeja, contactos, la exportación y las acciones masivas filtran por equipo.
- [ ] Borrar un equipo no borra chats ni clientes.

## How it proves it

`backend/test/equipos.e2e-spec.ts` y `frontend/e2e/equipos.spec.ts`.

## Non-goals / out of scope

Equipo al invitar, permisos «los de sus equipos» (van con el rol Personalizado), pasar a un equipo desde automatizaciones.
