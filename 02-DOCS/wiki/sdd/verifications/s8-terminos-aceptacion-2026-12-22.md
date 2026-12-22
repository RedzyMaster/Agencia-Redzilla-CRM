---
type: verification
title: Verification — s8-terminos-aceptacion — 2026-12-22
description: Controles ejecutados para S8, con lo que falta.
tags: [sdd, verification]
timestamp: 2026-12-22T15:30:00Z
topic: sdd
slug: s8-terminos-aceptacion
source_state: origin/desarrollo 0b7c7668 + cambios sin commit (dirty)
---

# Verification — s8-terminos-aceptacion

## Controles
- backend: `pnpm lint` PASS, `pnpm build` PASS, `pnpm test` PASS (3742 de 3742).
- backend e2e completo: 802 de 815. Los 13 fallos (billing-bold, broadcasts-engine, broadcasts-role-change, cuenta-bloqueada, templates-management) fallan igual, los mismos 13, en `origin/desarrollo` sin estos cambios.
- frontend: `tsc --noEmit` PASS, `pnpm lint` PASS (solo avisos), `pnpm build` PASS.
- Playwright de registro, ingreso, términos y recorrido (1366, 375 y 360): pasa, salvo `ingreso-google.spec.ts:222`, que encuentra la ventana «Deja tu WhatsApp» encima del Perfil.

## Criterios
- [x] 1 — `terminos.spec.ts`.
- [x] 2 y 3 — `terminos-aceptacion.e2e-spec.ts`, `google-ingreso`, `facebook-ingreso`.
- [x] 4 — `terminos-aceptacion.spec.ts`.
- [x] 5 — `terminos-aceptacion.spec.ts`, `registro.spec.ts`, `recorrido-celular.spec.ts`; capturas en `02-DOCS/raw/capturas/s8/`.

## Rollback plan
- Revertir el merge del PR. La migración solo agrega una tabla y dos columnas opcionales: pueden quedarse sin estorbar.

## Capas no ejecutadas
- **HERRAMIENTA-AUSENTE** — ninguna.
- **SUSTITUIDA** — `pnpm test:e2e` completo del frontend: aún no terminado; se corrieron solo los archivos afectados. No detecta roturas en otras pantallas.
- **NO EJECUTADA** — revisión independiente de 3 revisores (nivel 2): no se pidió usar agentes.

## Verdict: FAIL — falta el Playwright completo. El PR queda como borrador.

## Tras aprobar el texto (2026-12-22)
La persona responsable aprobó el texto. Se quitó el aviso de borrador y la versión pasó a `2026-12-22`. Repetido: e2e de registro, Google, Facebook y aceptación 105/105; Playwright de términos, registro, ingreso y recorrido (1366 y 375) 85 pasan y solo falla `ingreso-google.spec.ts:222`. Sigue pendiente el Playwright completo.
