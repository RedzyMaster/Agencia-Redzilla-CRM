---
type: verification
title: Verification — p3-pendientes — 2026-12-28
description: Veredicto con evidencia de los pendientes menores de P3 — controles, criterios de aceptación y revisión.
tags: [sdd, verification, billing]
timestamp: 2026-12-28T13:20:00Z
topic: sdd
slug: p3-pendientes
source_state: dc66c1db + cambio de esta rama (árbol sin commitear al medir; es el contenido del commit que lo registra)
---

# Verification — p3-pendientes — 2026-12-28

## Controles
- Servidor · Vitest `src/modules/tenancy` + `src/modules/billing` → PASS: 267/267 (`cobro-calendario.spec.ts` 51/51).
- Servidor · `nest build` → PASS. oxlint `src/ test/` → sin errores (avisos que ya existían).
- Web · `tsc --noEmit` → PASS. eslint de `src/features/shell` y la prueba tocada → 0 errores. `next build` → PASS.
- Playwright a 375 px y 1366 px (`cobro-explicado`, `cuenta-bloqueada`, `suscripcion-cobro`), contra la API 4345 y la base `redzy_e2e_p3` → PASS: 98 pasan. Corrida hecha después del último cambio de código.
- `rsc risk` → nivel 1 (un revisor). `rsc spec gate` → PASS para `p3-pendientes.md`.

## Criterios de aceptación
- [x] AC1 cambio de día — Playwright «se actualiza solo al cambiar el día en Colombia…»: 0 pedidos un minuto antes, exactamente 1 al cruzar la medianoche, y el aviso cambia.
- [x] AC2 recordatorio «tu WhatsApp» — Playwright «dice que se cortó por falta de pago…».
- [x] AC3 año a 12 meses o más — Vitest «a un año o más de hoy el mes lleva su año…» (incluye el borde 11/12).
- [x] AC4 minuto exacto — Vitest «solo cuenta como fecha de corte el día 6 a las 00:00 en punto…».
- [x] AC5 «En revisión» sin «activo hasta» — Playwright «un pago que Bold rechazó o que quedó en revisión…».
- [x] AC6 montos y fechas iguales — las 49 pruebas anteriores de `cobro-calendario.spec.ts` pasan sin tocarlas.

## Revisión (un revisor de contexto nuevo, lente de corrección)
- Sin fallos importantes en la app. Importante en la prueba: la del cambio de día pasaba aunque se pidiera cada 30 s → corregido: ahora exige 0 pedidos antes y 1 después.
- Menor: en Suscripción se hacían 2 pedidos a medianoche → corregido con `cancelRefetch: false`.
- Menor: enlace a este registro antes de existir → resuelto al crearlo.

## Plan de vuelta atrás
`git revert` del merge. Sin migración ni variables nuevas.

## Capas no ejecutadas
- **SUSTITUIDA** — Playwright completo: corrieron 3 archivos y 2 de los 6 anchos. No detecta un daño en otras pantallas ni en 1440, 1024, 390 o 360 px.
- **SUSTITUIDA** — Vitest completo del servidor: corrieron los módulos de cuentas y cobro. El cambio del servidor es una frase de texto.
- **HERRAMIENTA-AUSENTE** — contraste AA con herramienta y auditoría de dependencias: no se corrieron (no cambian colores ni dependencias).

## Hallazgos descartados
- «Solo la frase "al día" lleva el año; "Abril completo" no» — fuera del alcance de la especificación (AC3 solo cubre esa frase); se deja anotado.
- Que el reloj se reprograma para la medianoche siguiente no tiene prueba propia: lo midió el revisor a mano (+1 en la segunda medianoche); el refresco de 10 minutos lo cubre si fallara.

## Verdict: PASS
