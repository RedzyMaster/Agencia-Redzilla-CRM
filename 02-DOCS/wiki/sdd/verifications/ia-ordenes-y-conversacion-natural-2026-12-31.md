---
type: verification
title: Verificación — partes B, D y E — 2026-12-31
description: Pausa opcional al responder una persona, no interrumpir al cliente y nombre de lo que se envía.
tags: [sdd, verification]
timestamp: 2026-12-31T21:30:00Z
topic: sdd
slug: ia-ordenes-y-conversacion-natural
source_state: bddab7ad (clean)
---

# Partes B, D y E

## Controles
- Backend: build y lint sin errores; unit 5860/5860; e2e test/ia- 194/194.
- Frontend: tsc y build sin errores; lint 0 errores (4 avisos previos); Playwright e2e/ia- (1440 y 390): 269 pasan, 9 omitidas, 2 fallan.
- Las 2 que fallan son «quien habló va en negrita», desactualizada en desarrollo desde df7622b5.

## Revisión
Tres revisores (nivel 2, por la migración) y una segunda ronda sobre las correcciones. 1 bloqueante y 6 a corregir, todos corregidos con prueba. El arreglo de la segunda ronda no tuvo tercera revisión: lo cubre una prueba vista en rojo.

## Límites conocidos
- Cada descarte gasta una consulta a la IA (máximo dos seguidos).
- Con la pausa apagada, si el asesor escribe justo mientras sale la respuesta de Redzy, pueden cruzarse.
- No probado con Gemini ni WhatsApp reales.

## Cómo deshacer
Revertir la PR. La columna AiAgent.pauseOnHumanReply puede quedarse: tiene valor por defecto y el código anterior la ignora.
