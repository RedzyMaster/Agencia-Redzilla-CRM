---
type: verification
title: Verificación — ia-varios-agentes, parte 3 (pantalla) — 2026-12-30
description: Controles de la pantalla de agentes (T9 y T10) sobre feat/ia-agentes-p3.
tags: [sdd, verification]
timestamp: 2026-12-30T00:00:00Z
topic: sdd
slug: ia-varios-agentes
source_state: 6bcc2ca3 (dirty, se registra en el commit que incluye este archivo)
---

# Verificación — parte 3

## Controles
- Backend: `pnpm test` 372 archivos / 5675 pruebas; `pnpm test:e2e test/ia-` 15 archivos / 131; `pnpm build` y lint sin errores.
- Frontend: `tsc --noEmit`, lint 0 errores (7 avisos, ninguno en archivos de esta parte), `pnpm build`.
- Playwright a 1440 y 390 (`ia-*`, `un-solo-nombre`, `version-basica`, `primeros-pasos`, `cabeceras-seguridad`): 322 pasan, 12 omitidas, sin fallos.
- `rsc risk --base 6bcc2ca3`: nivel 1. Un revisor: sin fallos graves; corregidos los hallazgos 1, 2, 3, 4 y el recorte del historial del 6, con prueba que antes fallaba para 1, 2 y 3-4.

## Criterios
- AC3 (canal ocupado avisa y queda en uno): `ia-agentes.spec.ts`, `ia-agentes.e2e-spec.ts`.
- AC10 (tres pasos, qué falta, lo técnico plegado): `ia-agentes.spec.ts`.
- AC12 (gerente y asesor no cambian nada): `ia-agentes.spec.ts`, `ia-agentes-conducta.e2e-spec.ts`.

## Pendiente, no tapado
- Hallazgo 5 del revisor: el botón «atrás» o el menú lateral descartan cambios sin guardar sin preguntar; lo escrito mientras se guarda se pierde.
- Las correcciones del revisor no tuvieron segunda revisión; las cubren las pruebas.
- **No ejecutado:** toda la suite e2e del backend y toda la de Playwright (solo lo que toca esta parte); llamada real a Gemini; contraste medido.
- Antes de unir: fallo previo de `resumen.e2e-spec.ts` sin diagnosticar (visto en la parte 2).

## Vuelta atrás
`git revert` del commit de la parte 3; no lleva migraciones.

## Veredicto
PASS para la parte 3 en su rama. No se une a `desarrollo` antes que las partes 1 y 2 (plan de pago de Gemini).
