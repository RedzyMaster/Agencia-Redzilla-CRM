---
type: verification
title: Verificación — equipo-equipos — 2026-12-31
description: Evidencia de los equipos de asesores.
tags: [sdd, verification]
timestamp: 2026-12-31T22:30:00Z
topic: sdd
slug: equipo-equipos
source_state: e8108c47 (limpio salvo archivos del arnés)
---

# Verificación — equipo-equipos

## Controles
- Backend: build y lint sin errores; unitarias 5867/5867.
- Backend e2e de equipos, reparto, ajustes y ficha: pasan.
- Backend e2e completo (base de pruebas nueva con datos de ejemplo): 1057 pasan, 45 fallan, 44 omitidas.
  Los 45 son de pagos, IA, botones de flujos y un esquema de difusiones. Los mismos 10 archivos fallan también
  en `origin/desarrollo` sin este cambio.
- Frontend: tsc, lint (0 errores) y build; pantallas de equipo 48/48 en seis anchos.
- Playwright completo: **no ejecutado**.
- Revisión de tres (seguridad, corrección, pruebas): aprobada tras corregir.

## Vuelta atrás
- `git revert -m 1 <merge>`. La migración `20270114090000_equipos_de_asesores` solo agrega dos tablas y una
  columna opcional; el código anterior funciona con ellas puestas.

## Veredicto: PASS con la salvedad de los fallos que ya estaban en desarrollo.
