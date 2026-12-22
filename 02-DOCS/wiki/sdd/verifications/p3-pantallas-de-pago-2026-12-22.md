---
type: verification
title: Verification — p3-pantallas-de-pago — 2026-12-22
description: Veredicto con evidencia de P3 (pantallas de pago, aviso de gracia y cuenta bloqueada explicadas) — controles, criterios de aceptación y plan de vuelta atrás.
tags: [sdd, verification, billing]
timestamp: 2026-12-22T23:30:00Z
topic: sdd
slug: p3-pantallas-de-pago
source_state: 4f3995e8 (clean, con origin/desarrollo integrado; después solo se agregan documentos y capturas)
---

# Verification — p3-pantallas-de-pago — 2026-12-22

Spec: [p3-pantallas-de-pago](../specs/p3-pantallas-de-pago.md). Todo corrió sobre `4f3995e8`, con API (4345), web (3345), base `redzy_e2e_p3` y Redis `/6` propios.

## Controles (una sola corrida después del último cambio)
- Backend `vitest run` → PASS: 338 archivos, 3795 pruebas.
- Backend `nest build` → PASS. `oxlint --type-aware src/ test/` → PASS (0 errores; avisos que ya existían).
- Frontend `tsc --noEmit` → PASS. `eslint` → PASS (0 errores, 5 avisos que ya existían). `next build` → PASS.
- Playwright, 6 anchos (1440, 1366, 1024, 390, 375, 360), contra la web compilada: `cobro-explicado`, `cuenta-bloqueada`, `suscripcion-cobro`, `prueba-de-5-dias`, `aviso-no-tapa-la-caja` → PASS: 336 pasan, 18 saltadas por diseño (`test.skip` de «solo celular» / «solo computador» que ya traían esos archivos; ninguna de P3).
- Rojo antes de verde: la prueba del servidor falló 12 de 39 sin el cambio; la de «se actualiza al volver a la pestaña» falló hasta poner el refresco. Las demás pruebas de pantalla se escribieron después del código: no se vieron en rojo.
- `rsc spec gate` → PASS. `rsc risk` → nivel 2 (cobro): tres revisores de contexto nuevo (corrección, seguridad, pruebas).

## Criterios de aceptación
- [x] Desglose, total y «activo hasta» antes del botón, y el botón con el mismo total — `cobro-explicado` «Suscripción muestra el desglose…» y «mientras el cobro no ha llegado el botón dice Pagar sin valor».
- [x] Aviso del 1 al 5 con los días; no sale con el mes pagado, en la prueba ni desde el día 6 — Vitest «gracia del 1 al 5» (días 1, 3, 4, 5, 5 a las 23:59, 6 a las 00:00, hora de Colombia) y Playwright «con el mes sin pagar…», «no sale», «lo ve todo el equipo», «dentro de un chat no sale», «se actualiza solo…».
- [x] Cuenta cortada: falta de pago, cuánto paga ahora, puede desconectar; cabe en una vista — «Cuenta bloqueada explicada» (4 pruebas), en los 6 anchos.
- [x] La pantalla muestra el total del servidor aunque no coincida con la suma — «la pantalla no calcula…» (Suscripción) y «el botón lee el total del servidor…» (bloqueada).
- [x] A 375 y 1366 nada se desplaza de lado, nada se corta, botones de 44 px — medidas en las pruebas anteriores.
- [x] `planVencido`, montos y fechas de P1 sin cambio — sus pruebas pasan sin tocarlas (`cobro-calendario.spec.ts`, `cuenta-bloqueada.spec.ts`, `billing/*`).

## Revisión (nivel 2)
- Seguridad: nada importante. Menor: total viejo en el botón → corregido (refresco al volver a la pestaña y cada 10 min; sin valor de respaldo).
- Corrección: importante, el aviso y los montos no se refrescaban con la app abierta → corregido y con prueba. Menores: valor de respaldo de $80.000 → corregido; rótulo de la cuenta ya cortada → «Se cortó el».
- Pruebas: 5 huecos y 3 menores → 8 pruebas nuevas (espera de la respuesta antes de afirmar ausencia, asesor, chat, aviso «vence» sin gracia, 44 px en computador, motivo con 1 día, recordatorio tras desconectar, total del servidor en bloqueada, textos nuevos).

## Rollback plan
- `git revert` del commit de fusión del PR. Sin migración, sin variables nuevas y sin interruptor. Los campos nuevos de `cobro` son de solo lectura: volver atrás no deja datos que limpiar.

## Capas no ejecutadas
- **NO-APLICA** — migraciones: el cambio no toca la base.
- **SUSTITUIDA** — batería completa de Playwright (unas 4.800 pruebas): se corrieron los 5 archivos que tocan pago, bloqueo, prueba gratis y avisos de la franja. No puede detectar un daño en pantallas ajenas; el cambio en el armazón es una franja nueva que solo se pinta en gracia.
- **SUSTITUIDA** — contraste AA: no se midió con herramienta; los componentes nuevos reutilizan los mismos colores del aviso de la prueba y de las tarjetas. No puede detectar un contraste que ya estuviera mal en esos colores.
- **SUSTITUIDA** — respuesta en menos de 400 ms: se midió solo el botón «Pagar» (se desactiva antes de 400 ms). No mide el pintado del desglose.
- **HERRAMIENTA-AUSENTE** — auditoría de dependencias: no se corrió; el cambio no agrega ni actualiza paquetes.

## Hallazgos descartados
- «Un asesor ve Pagar ahora y no puede pagar» — no se cambia: la spec dice que el aviso lo ve todo el equipo y el aviso de la prueba hace lo mismo (`aviso-de-prueba.tsx`); el servidor sigue limitando el pago (`billing.controller.ts`, `@AccountScoped('OWNER', 'ADMIN')`).

## Pendiente de decisión (no bloquea, es de P1)
- Una fecha puesta a mano desde el panel se guarda a las 12:00 UTC del día, no a las 00:00 de Colombia. P1 la lee como «mes ya pagado»: esa cuenta no ve el aviso de gracia y se le cobraría el mes siguiente (`tenancy.service.ts` + `cobro-calendario.ts` `ultimoMesPagado`). Queda para la persona responsable.

## Verdict: PASS — todos los criterios con evidencia; tres capas sustituidas declaradas arriba.
