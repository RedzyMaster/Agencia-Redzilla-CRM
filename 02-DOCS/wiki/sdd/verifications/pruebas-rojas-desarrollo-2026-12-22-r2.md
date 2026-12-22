---
type: verification
title: Verification — pruebas-rojas-desarrollo — 2026-12-22 (r2)
description: Teléfono como texto y nombre a 44 px en el encabezado del chat de celular.
tags: [sdd, verification]
timestamp: 2026-12-22T20:00:00Z
topic: sdd
slug: pruebas-rojas-desarrollo
source_state: e7d7074d + 6f9c58d2 (dirty: medido antes del commit, sin cambios de código posteriores)
---

# Verification r2 — pruebas-rojas-desarrollo

Completa [la primera](pruebas-rojas-desarrollo-2026-12-22.md): desde ella cambian el encabezado del chat y su prueba, y se unió `desarrollo`.

## Controles
- `encabezado-del-chat` y `recorrido-celular` a 360, 375, 390 y 1366: 51 pasan, 77 omitidas por ancho, 0 fallan.
- Web `lint`, `tsc --noEmit` y `build`: sin errores. `compose.admin.spec.ts` (llegó con `desarrollo`): pasa.
- 4 chats medidos a 375 px: sin botones pequeños ni tapados.

## Capas no ejecutadas
- **SUSTITUIDA** — no se repitieron la batería de la API (sin cambios en `backend/` desde la primera) ni el grupo completo de chat; Playwright completo sigue sin correr.

## Verdict: FAIL solo por Playwright completo sin correr. Los criterios de la spec tienen prueba; falta que la persona responsable la apruebe.
