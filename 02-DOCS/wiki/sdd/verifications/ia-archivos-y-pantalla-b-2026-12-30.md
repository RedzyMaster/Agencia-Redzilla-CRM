---
type: verification
title: Verification — ia-archivos-y-pantalla (parte B) — 2026-12-30
description: Controles y revisión de la parte B (el agente envía archivos y ubicaciones).
tags: [sdd, verification]
timestamp: 2026-12-30T00:00:00Z
topic: sdd
slug: ia-archivos-y-pantalla
source_state: rama feat/ia-envia-archivos, base 33f6ea21
---

# Verificación — parte B

## Controles
- Servidor: `pnpm build` y `pnpm lint` sin errores.
- Unidad `ai` e `inbox`: 2039 pasan (118 archivos). Con `channels`, antes de las pruebas nuevas: 2454 pasan.
- e2e completo en base limpia: 1046 pasan, 8 omitidas; la limpieza de `broadcasts-schema` se quedó sin tiempo y al repetirla sola pasó 17/17.
- Web: `tsc` y `pnpm build` sin errores; lint sin errores (7 avisos que ya estaban).
- Navegador (computador y celular), `ia-*`, `adjuntar-archivo`, `un-solo-nombre`: 281 pasan, 9 omitidas.

## Criterios de la especificación
- [x] 4 envío según «cuándo» — `ia-archivos-para-enviar.e2e-spec.ts`, `ai-envios.spec.ts`
- [x] 5 Con revisión no sale sin una persona — mismos archivos
- [x] 6 el chat de prueba muestra y no envía — e2e y navegador
- [x] 7 accesos — e2e (otra empresa, gerencia y asesor)
- [x] 8 bloques de la pantalla — navegador

## Revisión (riesgo 2)
- Vuelta 1: 1 bloqueante (los archivos salían con un mensaje solo parecido), corregido; texto fallido, quitar a la vez, errores internos y ubicación en chat web, corregidos; huecos de pruebas, cubiertos.

- Vuelta 2: lo escrito mientras la IA pensaba quedaba marcado como su propuesta, corregido; huecos de pruebas, cubiertos.
- Vuelta 3: seguridad y pruebas sin hallazgos; corrección encontró un bucle de pantalla con propuestas de un solo signo, corregido después de la vuelta (un solo cambio de condición, con prueba) y confirmado aparte.
- Últimas corridas: servidor `ai`, `inbox`, `channels` 2472 pasan más las nuevas de `ai-envios` (20/20); e2e de IA 87/87; navegador `ia-propuesta`, `ia-sugerir`, `ia-corregir` 41 pasan, 3 omitidas.

## Cómo revertir
- Revertir la PR. La migración solo agrega columnas y permite vacíos: puede quedarse.

## No comprobado
- Envío real por WhatsApp y decisión real de Gemini sobre cuándo enviar: las pruebas simulan el modelo y el canal.
