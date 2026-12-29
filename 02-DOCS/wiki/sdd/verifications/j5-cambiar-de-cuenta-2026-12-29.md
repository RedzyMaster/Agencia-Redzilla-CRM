---
type: verification
title: Verification — j5-cambiar-de-cuenta — 2026-12-29
description: Evidencia de J5, cambiar de cuenta para quien administra varias.
tags: [sdd, verification]
timestamp: 2026-12-29T23:00:00Z
topic: sdd
slug: j5-cambiar-de-cuenta
source_state: ceb30964 (clean; después solo cambia documentación)
---

# Verification — j5-cambiar-de-cuenta — 2026-12-29

Con `origin/desarrollo` integrado hasta el PR 380.

## Controles
- Web: `tsc --noEmit` sin errores; `eslint` 0 errores y 5 avisos que ya estaban; `next build` correcto.
- Servidor: `nest build` correcto; `oxlint` sin errores; Vitest 5589 de 5590. La que falla es `import-reader.spec.ts`, que mide tiempos.
- Servidor e2e de avisos (antes de la última integración): 29 de 29.
- Playwright, specs afectadas a 1366 y 375 px: 701 pasan, 16 fallan, 47 omitidas, 20 no corrieron.
- Las 16 fallan igual con el código de `desarrollo` sin J5 (comparadas en base de datos nueva). Las 6 de ingreso, contra el PR 380; las otras 10, contra la integración anterior (PR 377 y 375).

## Criterios
- [x] Cambiar en computador y celular — `cambiar-de-cuenta.spec.ts`.
- [x] Se sabe siempre en cuál se está (también en chat y bloqueada) — misma spec.
- [x] Nunca se ven datos mezclados (peticiones, Redzy, chat y contacto ajenos) — misma spec.
- [x] Cuenta bloqueada: se puede salir a la otra — misma spec.
- [x] Un aviso de otra cuenta la abre o lo dice claro — misma spec.
- [x] Avisos de todas las cuentas con su nombre — `push.service.spec.ts`.
- [ ] Aviso real en un teléfono — SIN COMPROBAR: no hay teléfono ni llaves de avisos en las pruebas.

## Plan de vuelta atrás
`git revert -m 1 <commit de fusión del PR>`. Sin migración ni variables nuevas.

## Capas no ejecutadas
- **SUSTITUIDA** — anchos: solo 1366 y 375 px de los seis de `pnpm test:e2e`; no detecta fallos en los otros cuatro.
- **SUSTITUIDA** — suite completa: corrió entera antes de integrar R1, Redzy y J1; después, solo las specs afectadas. No detecta fallos nuevos en las demás.
- **SUSTITUIDA** — revisión: revisión propia, sin revisor independiente, aunque toca `session.store.ts` (ingreso).
- **NO-APLICA** — auditoría de dependencias: J5 no cambia ninguna.

## Hallazgos descartados
- «Con `?cuenta=` se puede entrar a una cuenta ajena»: descartado; `session.store.ts` solo acepta cuentas propias de la lista del usuario y la API valida la membresía.

## Verdict: FAIL estricto — criterios de J5 cumplidos, pero la batería no sale limpia por 16 fallas que ya están en `desarrollo`.
