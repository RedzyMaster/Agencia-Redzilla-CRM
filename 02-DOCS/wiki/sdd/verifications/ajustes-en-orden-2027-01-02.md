---
type: verification
title: Verification — ajustes-en-orden — 2027-01-02
description: Evidencia de las pantallas de Configuración ordenadas y la imagen del equipo.
tags: [sdd, verification]
timestamp: 2027-01-02T15:30:00Z
topic: sdd
slug: ajustes-en-orden
source_state: ef10645f más las correcciones de la revisión
---

# Verification — ajustes-en-orden — 2027-01-02

## Controles
- Servidor: vitest 399 archivos, 5960 pruebas, pasan. e2e equipos, reparto, auditoría y etiquetas: 74 pasan.
- Servidor: `tsc -p tsconfig.build.json` y `nest build` pasan. `tsc -p tsconfig.json` da errores en pruebas `*.spec.ts` de IA que esta rama no toca. oxlint: solo avisos en archivos ajenos.
- Web: `tsc` y `next build` pasan; eslint 0 errores, 3 avisos.
- Pantalla (Playwright, Edge): 1440 px y 375 px por tandas. Capturas de cada pantalla comparadas con la maqueta.

## Revisión (ronda 1)
- Seguridad y corrección: pasan (3 detalles menores, corregidos). Pruebas: pidió cobertura de AC1, AC3–AC7; añadida (`ajustes-orden.spec`, ampliaciones de `equipos` y `plantillas-gestion`): 89 pasan en 375 y 1440 px sobre base limpia.

## Criterios
- [x] AC1 equipos.spec. AC2 equipos.e2e-spec. AC3 equipo-reparto y ajustes-orden. AC4 rol-personalizado y ajustes-orden. AC5 plantillas-gestion, auditoria y ajustes-orden (etiquetas).
- [x] AC6 ajustes-orden. AC7 ajustes-orden. AC8 capturas sin desborde en los dos anchos.

## Pendiente
- `favorita-silencio-etiquetas.spec.ts:12` (estrella en la bandeja) falla en esta máquina; la rama no toca la bandeja. No se comprobó contra `desarrollo`.
- `plantillas-gestion` B2 falló con la base ya usada por otras pruebas y pasó sobre base recién sembrada.
- `plantillas.spec` y `administrar-etiquetas` pasan en los dos anchos (36; el caso de automatizaciones se repitió sobre base en plan Profesional, porque en Básico esa pantalla no existe).

## Rollback plan
- Revertir el PR. La migración solo agrega la columna opcional `Team.image`; puede quedarse sin uso.

## Capas no ejecutadas
- **NO-APLICA** — mutación.
- **SUSTITUIDA** — batería completa de pantalla: tandas de los archivos afectados; no detecta fallos en pantallas no corridas.
- **SUSTITUIDA** — cobertura: sin umbral.

## Hallazgos descartados
ninguno

## Verdict: pasa en lo afectado, con el fallo de bandeja anotado como pendiente.
