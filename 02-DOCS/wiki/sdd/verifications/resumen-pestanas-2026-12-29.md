---
type: verification
title: Verification — resumen-pestanas — 2026-12-29
description: Resumen del Básico con pestañas, fechas y gráficas.
tags: [sdd, verification]
timestamp: 2026-12-29T23:59:00Z
topic: sdd
slug: resumen-pestanas
source_state: 55faf97b (dirty; el commit que lleva este registro contiene esos cambios)
---

# Verificación — resumen-pestanas — 2026-12-29

## Controles
- Backend: unitarias 366 archivos, 5597 pruebas pasan; `tsc -p tsconfig.build.json`, `nest build` y `lint` sin errores.
- Backend e2e `resumen`: 15/15. Las pruebas de los hallazgos fallaron antes de corregir.
- Backend e2e completo: antes de las correcciones, 22 fallas (3 eran las pruebas nuevas). Las otras 19 (auditoría, Bold,
  esquema de difusiones, cuenta bloqueada, IA mientras responde, botones de flujo, sin responder) dan el mismo
  resultado (19 fallan, 39 pasan) con el código de `desarrollo` en `src/modules/analytics`.
- Frontend: `tsc --noEmit` sin errores, `pnpm lint` 0 errores y 5 avisos anteriores, `next build` correcto.
- Playwright `resumen-basico` y `version-basica`, seis anchos: 165 pasan, 15 omitidas.
- Playwright de las pantallas que pasan por el inicio (1366 y 375): 198 pasan, 40 omitidas.

## Revisión
Revisor independiente: 4 hallazgos de cifras y 3 menores, sin fugas entre cuentas. Corregidos los 7.

## Capas no ejecutadas
- **SUSTITUIDA** — Playwright completo: solo las specs de arriba. No ve fallas en otras pantallas.
- **SUSTITUIDA** — `ayuda-whatsapp`: el número de ayuda de este computador no es el que espera la prueba; fallan sus
  casos de enlace. No se comprobó ese enlace.
- **SUSTITUIDA** — e2e completo del servidor después de las correcciones: se repitieron `resumen` y unitarias.

## Vuelta atrás
- `git revert` de la fusión; sin migraciones.

## Veredicto: parcial — lo del Resumen pasa; quedan las 19 fallas previas del e2e del servidor, ajenas a este cambio.
