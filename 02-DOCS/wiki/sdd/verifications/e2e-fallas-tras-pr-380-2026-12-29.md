---
type: verification
title: Verificación — pruebas de pantalla tras la PR 380 — 2026-12-29
description: Evidencia de las pruebas de pantalla corregidas y del hueco para los botones de «Ayuda».
tags: [sdd, verification]
timestamp: 2026-12-29T23:00:00Z
topic: sdd
---

# Verificación — 2026-12-29

## Controles
- Once specs señaladas, 1366 y 375 px, base recién sembrada: 189 pasan, 2 fallan (`ingreso-facebook:236`), 7 omitidas por ancho.
- Tras corregir esa prueba, `ingreso-facebook` completa: 20 pasan.
- `ia-agotada`, `historial`, `aviso-no-tapa-la-caja`, `ayuda-*`, `barras-por-defecto`: 141 pasan, 2 fallan por `E2E_API_URL` sin `/api`; con `/api` esas 2 pasan.
- `pnpm lint`: 0 errores, 5 avisos. `pnpm build`: correcto.

- Final, con `desarrollo` integrado (512c6ff0) y base nueva: las once specs, 191 pasan, 0 fallan, 7 omitidas; `pnpm lint` sin errores y `pnpm build` correcto.

## Capas no ejecutadas
- **SUSTITUIDA** — `pnpm test:e2e` completa (todas las specs, seis anchos): solo las specs de arriba a 1366 y 375. No detecta fallas en el resto de specs ni en otros anchos.
- **NO-APLICA** — controles del backend: no se tocó `backend/`.

## Vuelta atrás
- `git revert` de la fusión; sin migraciones.

## Veredicto: parcial — lo pedido pasa; la tanda completa del proyecto no se corrió.
