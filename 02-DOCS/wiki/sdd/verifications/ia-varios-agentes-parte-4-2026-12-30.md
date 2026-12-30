---
type: verification
title: Verificación — ia-varios-agentes, parte 4 (chat de prueba con archivos) — 2026-12-30
description: Controles de T11 sobre feat/ia-agentes-p4.
tags: [sdd, verification]
timestamp: 2026-12-30T00:00:00Z
topic: sdd
slug: ia-varios-agentes
source_state: 4effc38a (dirty, se registra en el commit que incluye este archivo)
---

# Verificación — parte 4

## Controles
- Backend: `pnpm test` 373 archivos / 5676; `pnpm test:e2e test/ia-` 15 archivos / 134; `pnpm build` sin errores.
- Frontend: `tsc --noEmit`, lint 0 errores, `pnpm build`.
- Playwright a 1440 y 390: tanda `ia-*`, `un-solo-nombre`, `version-basica`, `primeros-pasos`, `cabeceras-seguridad` 326 pasan y 12 omitidas; tras las correcciones de la revisión, `ia-agente*` 44 pasan.
- En una pasada unitaria falló una prueba de `import-reader.spec.ts` (difusiones, ajena); sola y en la pasada siguiente, en verde.
- `rsc risk`: nivel 1. Un revisor: sin fallos graves. Corregidos: las pruebas ya no comparten los turnos de subida de los chats reales, y un archivo de más de 14 MB pasa a persona como en un chat real. Sin segunda revisión; cubierto con pruebas.

## Criterios
- AC4 (Pruebas responde solo a números registrados): `ia-agentes-conducta.e2e-spec.ts`.
- AC11 (mensajes y adjuntos sin escribir a clientes ni cambiar fichas): `ia-agentes-conducta.e2e-spec.ts`, `ia-agentes.spec.ts`.

## No ejecutado
- Llamada real a Gemini (audio, foto, PDF, ubicación); suite e2e completa del backend y de Playwright; contraste medido.
- Fallo previo de `resumen.e2e-spec.ts` sin diagnosticar: hay que resolverlo antes de unir.

## Vuelta atrás
`git revert` del commit de la parte 4; sin migraciones.

## Veredicto
PASS para la parte 4 en su rama. La entrega 1 no se une a `desarrollo` hasta la prueba real con plan de pago de Gemini.
