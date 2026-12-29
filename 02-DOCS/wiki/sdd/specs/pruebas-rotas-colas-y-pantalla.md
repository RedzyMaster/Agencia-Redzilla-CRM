---
type: spec
title: Spec — Pruebas que fallaban en desarrollo
description: Cada prueba usa sus propias colas y dos pruebas de pantalla dejan de depender de la edad de los datos y de la forma de una esquina.
tags: [sdd, spec, pruebas]
timestamp: 2026-12-29T00:00:00Z
topic: sdd
slug: pruebas-rotas-colas-y-pantalla
status: clarified
branch: fix/pruebas-rotas
---

# Spec — Pruebas que fallaban en desarrollo

> Status: clarified (la persona responsable la aprobó el 2026-12-29) · Inherits: [constitution](../constitution.md) · Seguimiento: [ftd/pruebas-rotas-colas-y-pantalla](../../ftd/pruebas-rotas-colas-y-pantalla.md)

## Problem & why
Hay pruebas que fallan en `desarrollo` sin que ningún cambio las toque, y así no se puede cumplir la regla 2 antes de una PR.

## What the user can do
Correr las pruebas señaladas aunque haya otro Redzilla encendido en el mismo equipo.

## What result they get
Las pruebas señaladas del backend y de la pantalla pasan.

## What it must respect
- En producción no cambia nada: el prefijo de colas sigue siendo `redzy` si no se define `QUEUE_PREFIX`.
- No se tocan secretos ni llaves: en `.env.example` solo se agrega un comentario sobre `QUEUE_PREFIX`.
- No se borran bases; las pruebas solo borran de Redis las claves de su propio prefijo.

## How it proves it
- `test/colas-aparte.e2e-spec.ts`: las colas de las pruebas no son las del servidor normal.
- Las 11 pruebas de los tres archivos del backend pasan con una segunda API encendida en el mismo Redis.
- `compositor.spec.ts` y el grupo del tono de `silenciar-favoritos.spec.ts` pasan en los seis anchos.

## Out of scope
Cambios en la aplicación que ve el cliente; otras pruebas que dependan de la edad de los datos.
