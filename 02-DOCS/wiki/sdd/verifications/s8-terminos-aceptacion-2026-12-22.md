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

## Verdict (primera pasada): FAIL — faltaba el Playwright completo.

## Tras aprobar el texto (2026-12-22)
La persona responsable aprobó el texto. Se quitó el aviso de borrador y la versión pasó a `2026-12-22`. Repetido: e2e de registro, Google, Facebook y aceptación 105/105; Playwright de términos, registro, ingreso y recorrido (1366 y 375) 85 pasan y solo falla `ingreso-google.spec.ts:222`. Sigue pendiente el Playwright completo.

## Playwright completo (2026-12-22, sobre 81e8f923)
- Corrida completa 1366 + 375: 2741 pasan, 110 fallan, 162 saltadas, 1 sin correr.
- Las 110 repetidas de una en una: 100 fallan, 10 pasan.
- Las 100 sin este cambio (base común con `desarrollo`): 99 fallan igual, por nombre de prueba. La restante («reintentar repite el mismo identificador», 375) pasó 6 de 6 con el cambio: fallo intermitente.
- Conclusión: no se encontró ningún fallo causado por S8. `desarrollo` queda con 99 pruebas de pantalla que ya fallaban.

## Verdict final: criterios 1 a 5 cumplidos; la batería completa NO está en verde por fallos anteriores a S8. Sin revisión independiente.

## Tras unir `desarrollo` (40 commits nuevos)
Único choque: `decisions.md` (se conservan ambas entradas). Sin migraciones nuevas. Backend lint y build limpios; unitarias 3777 de 3779 y las 2 lentas pasan solas; e2e de registro/ingreso/aceptación 115/115. Frontend tsc, lint y build limpios; Playwright de términos, registro e ingreso: 71 pasan y falla `ingreso-google.spec.ts:222` (ventana «Deja tu WhatsApp»). La batería completa no se repitió sobre el código unido.
