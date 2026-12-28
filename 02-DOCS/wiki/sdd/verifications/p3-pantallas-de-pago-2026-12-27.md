---
type: verification
title: Verification — p3-pantallas-de-pago — 2026-12-27
description: Segunda verificación de P3 — frase «ya estás al día» para quien no debe nada todavía, sobre la rama al día con desarrollo.
tags: [sdd, verification, billing]
timestamp: 2026-12-27T18:00:00Z
topic: sdd
slug: p3-pantallas-de-pago
source_state: hijo de b147f288 (dirty al medir: el arreglo de la revisión estaba sin confirmar; entra en el mismo commit que esta línea). origin/desarrollo integrado en 2df4fca2
---

# Verification — p3-pantallas-de-pago — 2026-12-27

Sigue a [la del 2026-12-22](p3-pantallas-de-pago-2026-12-22.md). Cambio de esta ronda: el cálculo entrega `alDia` y el desglose lo muestra primero. Spec: [p3-pantallas-de-pago](../specs/p3-pantallas-de-pago.md).

## Controles (después del último cambio, con `origin/desarrollo` integrado)
- Backend `vitest run` → PASS: 340 archivos, 3839 pruebas, corrida limpia. `cobro-calendario.spec.ts`: 49/49 (5 fallaban antes de agregar el campo).
- Backend `nest build` → PASS. `oxlint --type-aware src/ test/` → PASS (0 errores).
- Frontend `tsc --noEmit` → PASS. `eslint` (features/shell y la prueba) → PASS. `next build` → PASS.
- Playwright a 375 px y 1366 px, contra la web compilada: `cobro-explicado`, `cuenta-bloqueada`, `suscripcion-cobro` → PASS: 96 pasan.

## Criterio nuevo
- [x] Con el mes ya pagado se lee «Ya estás al día…» antes de los renglones; en gracia, en la prueba, sin fecha o cortada no sale — Vitest «quien ya está al día (P3)» (8 pruebas, incluida «nunca hay gracia y al día a la vez») y Playwright «quien ya está al día lo lee primero…» y «quien sí debe no ve…».
- Revisión (tres revisores sobre b147f288): seguridad sin hallazgos. Corrección, importante: con una fecha puesta a mano desde el panel la frase le decía «ya estás al día» a quien estaba por quedar cortado → corregido: solo se afirma con una fecha de corte del calendario (día 6 a las 00:00). Pruebas, importante: nadie comprobaba a quien ya pagó el mes y entra del 1 al 5 → prueba agregada, más dos meses por adelantado y primer pago de dos meses.
- Los demás criterios no se volvieron a recorrer completos: esta ronda corrió 3 de los 5 archivos de Playwright y 2 de los 6 anchos (ver «Capas no ejecutadas»). El arreglo de la revisión solo toca el servidor: después de él se repitieron Vitest, la compilación y el lint del servidor, no Playwright (la web no cambió y sus pruebas simulan la respuesta del servidor).

## Aceptado sin cambio (menor)
- Con más de un año pagado por adelantado la frase nombra el mes sin el año.

## Rollback plan
- `git revert` del commit de fusión del PR. Sin migración propia ni variables nuevas.

## Capas no ejecutadas
- **SUSTITUIDA** — Playwright en los seis anchos y los archivos `prueba-de-5-dias` y `aviso-no-tapa-la-caja`: esta ronda corrió 3 archivos a 375 y 1366. No puede detectar un daño a 1440, 1024, 390 o 360 ni en esas dos pantallas; el cambio es un párrafo dentro del desglose, que se mide a 375.
- **SUSTITUIDA** — contraste AA: no medido con herramienta; texto en el color normal del contenido y el ícono en el mismo verde de «Pago recibido».
- **HERRAMIENTA-AUSENTE** — auditoría de dependencias: no se corrió; el cambio no agrega paquetes.
- Las pruebas de pantalla nuevas se escribieron junto con el código: no se vieron en rojo.

## Verdict: PASS — criterio nuevo con evidencia; dos capas sustituidas declaradas arriba.
