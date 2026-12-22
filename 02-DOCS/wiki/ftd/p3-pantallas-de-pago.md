---
author: RedzyMaster
branch: feat/p3-cobro-calendario
status: in-progress
---
# P3 · Pantallas de pago y cuenta bloqueada explicadas

## Intent
El servidor ya calcula el cobro por calendario (P1), pero las pantallas siguen mostrando «Pagar $80.000» y textos del sistema de
30 días. El cliente tiene que entender cuánto paga, por qué y hasta cuándo antes de ir a Bold; ver un aviso durante la gracia
(del 1 al 5) y, bloqueado, saber qué pagar para volver.

## Scope
- Dentro: el cálculo de P1 entrega además el desglose en renglones, la explicación en palabras sencillas, la fecha «activo hasta»
  y los días de gracia que quedan; pantalla de Suscripción, aviso fijo de gracia y pantalla de cuenta bloqueada los muestran.
- Fuera: la regla de bloqueo (`planVencido`), los montos y fechas de P1, los avisos por WhatsApp (P2), el cobro automático de
  Bold, el ingreso. Sin migración.
- Regla: la pantalla no calcula nada; todo sale de `GET /billing/subscription` → `cobro`.

## Checklist
- [ ] Servidor: `calcularCobro` devuelve `desglose`, `explicacion`, `activoHasta` y `gracia` — prueba de Vitest roja y luego verde.
- [ ] Suscripción: desglose, total y «activo hasta» a la vista antes del botón; el botón dice el total real — Playwright a 375 y 1366.
- [ ] Aviso fijo de gracia del 1 al 5 con los días que quedan — Playwright a 375 y 1366.
- [ ] Cuenta bloqueada: cortada por falta de pago, cuánto paga ahora y que puede desconectar sus canales — Playwright a 375 y 1366.
- [ ] Estándar de celular revisado punto por punto.
- [ ] Controles de la constitución: lint, tipos, pruebas y compilación.

## Evidence

## Next
Escribir la prueba del servidor para `desglose`, `explicacion`, `activoHasta` y `gracia`.
