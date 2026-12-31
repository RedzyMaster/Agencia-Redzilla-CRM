---
type: verification
title: Verification — ia-asignar-y-agentes — 2026-12-31
description: Partes A, F y G de ia-ordenes-y-conversacion-natural.
tags: [sdd, verification]
timestamp: 2026-12-31T23:00:00Z
topic: sdd
slug: ia-asignar-y-agentes
source_state: tras las dos rondas de revisión
---

# Verification — ia-asignar-y-agentes — 2026-12-31

## Stack gate
- backend: build, tsc y lint sin errores; unit 5886/5886; e2e test/ia- test/reparto test/bandeja test/inbox 275/275.
- frontend: tsc y build; lint 0 errores (4 avisos anteriores); Playwright ia-agentes, ia-acciones, ia-pausa, ia-archivos en escritorio-1440 y movil-390: 52/52.
- Prueba antigua que falla también sin estos cambios: ia-encabezado-y-volver «quien habló va en negrita».

## Criterios
- [x] Asignar con un nombre de una sola persona: test/ia-acciones.e2e-spec.ts.
- [x] Nombre inexistente o ambiguo no asigna por nombre: ia-acciones.e2e-spec.ts y buscar-persona.spec.ts.
- [x] No asigna a un observador: ia-acciones.e2e-spec.ts. Desactivados y otras cuentas quedan fuera por la misma consulta (sin prueba propia).
- [x] Apagarse solo en ese chat y volver a encender; opciones apagadas no hacen nada; «Deshacer»: ia-acciones.e2e-spec.ts.
- [x] Menú de tres puntos, borrado y desplegable: e2e/ia-agentes.spec.ts.
- [x] Un agente como mucho por canal: clave primaria de AiAgentChannel.

## Rollback plan
- git revert del merge. No hay migraciones.

## Capas no ejecutadas
- **NO-APLICA** — Gemini y WhatsApp reales: el modelo va simulado; que entienda la orden escrita en las instrucciones se prueba a mano.
- **HERRAMIENTA-AUSENTE** — ninguna.

## Revisión
- Dos rondas: 1 bloqueante, 5 a corregir y 1 menor; todos corregidos con su prueba.

## Verdict: PASS
