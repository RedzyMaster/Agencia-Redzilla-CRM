---
type: verification
title: Verification — pruebas-rojas-desarrollo — 2026-12-22
description: Controles sobre la corrección de las pruebas que fallaban en desarrollo y las zonas de toque del chat.
tags: [sdd, verification]
timestamp: 2026-12-22T19:00:00Z
topic: sdd
slug: pruebas-rojas-desarrollo
source_state: 489fe2e3 (dirty: medido antes del commit, sin cambios de código posteriores)
---

# Verification — pruebas-rojas-desarrollo — 2026-12-22

Base y puertos propios (Postgres 5477, Redis 6477, API 4377, web 3377).

## Controles
- API `pnpm test:e2e`, base limpia: 802 pasan y 3 se pasan de 5 s (M34, R34, registro). Esos tres archivos, solos: 73 de 73.
- API `pnpm test`: 3.762 pasan y 1 se pasa de tiempo (`import-reader.spec.ts`, mide tiempos). Solo: 110 de 110.
- API `pnpm lint` y `pnpm build`: sin errores.
- Web `pnpm lint` (0 errores, 5 avisos que ya estaban), `tsc --noEmit` y `pnpm build`: sin errores.
- Playwright de chat (compositor, borrador, burbujas-y-notas, citar-y-reaccionar, encabezado-del-chat, adjuntos-menu, recorrido-celular, redzy) a 375 y 1366: 184 pasan, 26 omitidas, 6 fallan:
  - 4 de `adjuntos-menu.spec.ts` a 1366: fallan igual con el código original.
  - `citar-y-reaccionar.spec.ts:58` a 1366: era de este cambio; corregido (el área mayor solo aplica en celular), 4 de 4.
  - `recorrido-celular.spec.ts:121` a 375: quedan solo el nombre (24 px) y el teléfono (22 px) del encabezado.
- `redzy.spec.ts:39` repetida 10 veces a 375 y 390: 20 de 20.
- `adjuntar-archivo.spec.ts:65` a 1366: falla igual con el código original (la mascota flotante tapa «Quitar el archivo»).

## Criterios
- [x] Las 7 pruebas de la API listadas pasan.
- [x] `redzy.spec.ts:39` es estable.
- [x] Volver, interruptor de Redzy, acciones del mensaje y caja de escribir miden 44 px, sin cambio visual (`pruebas-rojas-capturas/`).
- [ ] `recorrido-celular.spec.ts:121` en verde: falta decidir nombre y teléfono del encabezado.

## Plan de vuelta atrás
`git revert` de la fusión. No hay migraciones ni variables nuevas.

## Capas no ejecutadas
- **SUSTITUIDA** — Playwright completo (9.012 pruebas, unas 8 horas): se corrió el grupo de chat en dos anchos. No detecta fallos en otras pantallas ni en los anchos 1440, 1024, 390 y 360.

## Hallazgos descartados
- «Acciones del mensaje tapado por el encabezado»: el botón estaba desplazado fuera de la lista, no cubierto; la medición ahora lo distingue (`e2e/auditoria-celular.ts`).

## Verdict: FAIL — 1 punto abierto (nombre y teléfono del encabezado) y Playwright completo sin correr. La PR queda en borrador.
