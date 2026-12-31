---
type: verification
title: Verification — ia-conversacion-natural — 2026-12-31
description: Parte C de ia-ordenes-y-conversacion-natural.
tags: [sdd, verification]
timestamp: 2026-12-31T23:40:00Z
topic: sdd
slug: ia-conversacion-natural
source_state: tras la segunda vuelta de revisión
---

# Verification — ia-conversacion-natural — 2026-12-31

## Stack gate
- backend: build y lint sin errores; unit 5890/5890; e2e test/ia- test/reparto test/bandeja test/inbox 290/290.
- frontend: tsc y build; lint 0 errores; Playwright de IA en escritorio-1440 y movil-390: 98 pasan, 2 omitidas.

## Criterios
- [x] Encendida, hasta tres mensajes en orden; apagada, uno y sin reacciones: test/ia-conversacion-natural.e2e-spec.ts.
- [x] Reacción de vez en cuando, solo emojis admitidos: ia-conversacion-natural.e2e-spec.ts.
- [x] «Con revisión» se ve separada y sale en mensajes aparte: ia-conversacion-natural.e2e-spec.ts.
- [x] «Escribiendo…»: whatsapp-cloud.adapter.escribiendo.spec.ts (Meta simulado).
- [x] Aviso de costo junto al interruptor: e2e/ia-agentes.spec.ts.

## Rollback plan
- git revert del merge. La columna AiAgent.naturalConversation puede quedarse; no la lee el código anterior. Se apaga sin revertir con el interruptor.

## Capas no ejecutadas
- **NO-APLICA** — Gemini y WhatsApp reales: simulados. Falta ver con un número real que «escribiendo…» y la reacción se vean.

## Revisión
- Tres revisores (errores, seguridad, pruebas): 1 bloqueante 0, a corregir 8 y varios menores; corregidos con su prueba. Segunda vuelta: 1 más, corregido con su prueba. Sin cubrir: chat web sin conversación natural y el texto partido del chat de prueba.

## Verdict: PASS
