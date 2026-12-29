---
type: verification
title: Verification — redzy-preguntar — 2026-12-29
description: Cierre de la rama feat/redzy-asistente contra desarrollo, con lo que se corrió y lo que no.
tags: [sdd, verification]
timestamp: 2026-12-29T14:40:00Z
topic: sdd
slug: redzy-preguntar
source_state: 98ae674c (clean)
---

# Verification — redzy-preguntar — 2026-12-29

`desarrollo` ya integrado (PR 374); sin commits nuevos en `origin/desarrollo` al verificar.

## Controles
- backend: `oxlint --type-aware src/ test/` sin errores · `vitest run` 363 archivos, 5570 pruebas · `nest build` y `tsc` sin errores
- frontend: `eslint` 0 errores (5 avisos) · `tsc` sin errores · `next build` ok
- integración del servidor, pasada completa (72 archivos, antes de las correcciones de revisión): 893 pasan, 18 saltadas, 2 fallan y 1 archivo no arranca (dos por tiempo con la máquina cargada, uno por no encontrar `pnpm`); Bold y cuenta bloqueada aparte: 21 pasan
- integración, después de las correcciones: esos 3 archivos pasan solos (con `pnpm` a la vista) y pasan `redzy*`, `sin-responder` e `ia-entrenamiento`
- pantallas después de las correcciones: `redzy` 1440 y 390 · `redzy-chat` 360 · `redzy-preguntas` 1440 · `redzy-privacidad` 375 · `redzy-deshacer` 1366: todas pasan
- pantallas antes de las correcciones (no tocan lo corregido): `redzy-aspecto`, `tour-redzy`, `version-basica`, `informes-basicos`, `recorrido-celular` y las que usan `HojaInferior` a 375 (menús, fichas, auditoría, API, botón web, conectar WhatsApp, secuencias, flujos, adjuntos, difusiones, bienvenida)
- dos tropiezos aislados que pasan al repetir: `redzy-preguntas` 360 (30 de 30 en dos vueltas) y `recorrido-celular` «conexión de WhatsApp» (2 de 2)
- seguridad: sin dependencias nuevas; `pnpm audit --prod` avisa lo anterior a la rama (servidor 21, 7 altos; web 1 alto)

## Criterios de aceptación
- A1–A53: cada uno tiene al menos una prueba que lo nombra o lo cubre (A37 en `redzy-privacidad.spec.ts`, A53 en `redzy-chat.spec.ts` y `redzy.spec.ts`); el detalle por tarea, en el avance.
- [ ] «Antes de publicar, al menos 60 frases con la IA real» (T024): **sin verificar**, no hay llave de prueba.

## Revisión
- ronda 1: 4 por corregir, 1 pregunta y 2 menores (L172–L178), corregidos con prueba vista fallar
- ronda 2, solo las correcciones: aprobada; 2 menores aparcados (L179, L180)

## Rollback plan
- `git revert -m 1 <commit de fusión>` y volver a desplegar. Sin migraciones, sin datos que deshacer, sin variables nuevas.

## Capas no ejecutadas
- **SUSTITUIDA** — `pnpm test:e2e` completo en la web (unas 4.700 pruebas, 6 anchos): se corrieron las pantallas tocadas. No detecta roturas en pantallas que no se miraron ni en los anchos no probados de cada archivo.
- **HERRAMIENTA-AUSENTE** — IA real (T024): no corrió nada en su lugar; las pruebas usan IA simulada.

## Hallazgos descartados
- ninguno

## Verdict: FAIL — 1 abierto (la tanda con IA real, que la spec pide antes de publicar). El resto pasa.
