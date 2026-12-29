---
type: verification
title: Verification — redzy-preguntar — 2026-12-29 (segunda pasada)
description: Mensajes que llegan mientras la IA contesta y librerías con avisos, sumados al PR 375.
tags: [sdd, verification]
timestamp: 2026-12-29T15:45:00Z
topic: sdd
slug: redzy-preguntar
source_state: f87e1e26 (clean)
---

# Verification — redzy-preguntar — 2026-12-29, segunda pasada

Dos tareas pedidas después del cierre, dentro del mismo PR. `origin/desarrollo` sin commits nuevos.

## Controles
- backend: `oxlint` 0 · `tsc` 0 · `nest build` 0 · `vitest run` 364 archivos, 5578 pruebas
- integración del servidor: 75 archivos; 72 pasan en la pasada completa (918 pruebas, 8 saltadas). Los 3 restantes: `billing-bold` y `cuenta-bloqueada` piden `BOLD_SANDBOX` y aparte dan 21/21; `broadcasts-create` agotó un tiempo de 5 s y solo da 22/22
- frontend: `eslint` 0 errores (5 avisos) · `tsc` 0 · `next build` 0
- pantallas que usan el tiempo real: `cabeceras-seguridad` 1440 10/10 · `probar-numero` 1440 y 390 9/9 · `difusiones-lista` 1440 23 (1 saltada)
- seguridad: `pnpm audit --prod` sin avisos en las dos partes; con herramientas quedan 5 (servidor) y 1 (web); `pnpm install --frozen-lockfile` acepta los archivos de versiones

## Comportamiento comprobado
- reproducido antes de corregir: con cola y base reales, el segundo mensaje quedaba sin respuesta y sin contar
- 8 pruebas unitarias y 3 de integración en `ia-mientras-responde`; las de los casos del revisor se vieron fallar
- trazabilidad: A52 (un cliente que la IA no va a contestar queda «sin responder»)

## Revisión
- `rsc risk` nivel 1. Ronda 1: 3 por corregir y 2 menores; ronda 2: aprobada
- corregidos L181, L182 y L184. Aparcados L183 (mensaje entregado tarde por WhatsApp; ya pasaba), L185 (las vueltas no agrupan) y L186 (con texto y audio, el audio no cuenta; igual que un turno normal)

## Rollback plan
- `git revert b19afcfe` (el arreglo) o `git revert f87e1e26` (las librerías), y volver a desplegar. Sin migraciones ni datos que deshacer.

## Capas no ejecutadas
- **SUSTITUIDA** — `pnpm test:e2e` completo en la web: se corrieron las pantallas que usan el tiempo real. No detecta roturas en otras.
- **SUSTITUIDA** — imagen de Docker: no se construyó; se comprobó la instalación estricta en esta máquina con la misma versión de `pnpm`. No detecta fallos propios de la imagen.
- **HERRAMIENTA-AUSENTE** — IA real (T024): no corrió nada en su lugar.

## Hallazgos descartados
- ninguno

## Verdict: FAIL — sigue abierta la tanda con IA real (T024). Lo de esta pasada queda comprobado.
