---
type: verification
title: Verification — p3-pantallas-de-pago — 2026-12-27
description: Segunda verificación de P3 — frase «ya estás al día» para quien no debe nada todavía, sobre la rama al día con desarrollo.
tags: [sdd, verification, billing]
timestamp: 2026-12-27T18:00:00Z
topic: sdd
slug: p3-pantallas-de-pago
source_state: el commit que agrega este registro, hijo de 2df4fca2 (origin/desarrollo integrado); árbol limpio al medir
---

# Verification — p3-pantallas-de-pago — 2026-12-27

Sigue a [la del 2026-12-22](p3-pantallas-de-pago-2026-12-22.md). Cambio de esta ronda: el cálculo entrega `alDia` y el desglose lo muestra primero. Spec: [p3-pantallas-de-pago](../specs/p3-pantallas-de-pago.md).

## Controles (después del último cambio, con `origin/desarrollo` integrado)
- Backend `vitest run` → PASS: 340 archivos, 3839 pruebas, corrida limpia. `cobro-calendario.spec.ts`: 46/46 (5 fallaban antes del cambio).
- Backend `nest build` → PASS. `oxlint --type-aware src/ test/` → PASS (0 errores).
- Frontend `tsc --noEmit` → PASS. `eslint` (features/shell y la prueba) → PASS. `next build` → PASS.
- Playwright a 375 px y 1366 px, contra la web compilada: `cobro-explicado`, `cuenta-bloqueada`, `suscripcion-cobro` → PASS: 96 pasan.

## Criterio nuevo
- [x] Con el mes ya pagado se lee «Ya estás al día…» antes de los renglones; en gracia, en la prueba, sin fecha o cortada no sale — Vitest «quien ya está al día (P3)» (5 pruebas, incluida «nunca hay gracia y al día a la vez») y Playwright «quien ya está al día lo lee primero…» y «quien sí debe no ve…».
- Los demás criterios: sus pruebas siguen pasando en esta corrida (las mismas del registro anterior).

## Rollback plan
- `git revert` del commit de fusión del PR. Sin migración propia ni variables nuevas.

## Capas no ejecutadas
- **SUSTITUIDA** — Playwright en los seis anchos y los archivos `prueba-de-5-dias` y `aviso-no-tapa-la-caja`: esta ronda corrió 3 archivos a 375 y 1366. No puede detectar un daño a 1440, 1024, 390 o 360 ni en esas dos pantallas; el cambio es un párrafo dentro del desglose, que se mide a 375.
- **SUSTITUIDA** — contraste AA: no medido con herramienta; texto en el color normal del contenido y el ícono en el mismo verde de «Pago recibido».
- **HERRAMIENTA-AUSENTE** — auditoría de dependencias: no se corrió; el cambio no agrega paquetes.
- Las pruebas de pantalla nuevas se escribieron junto con el código: no se vieron en rojo.

## Verdict: PASS — criterio nuevo con evidencia; dos capas sustituidas declaradas arriba.
