---
type: spec
title: Spec — P1 Cobro por calendario: fechas y montos
description: QUÉ y POR QUÉ de cobrar la suscripción por mes calendario (monto proporcional del primer pago, gracia del 1 al 5, corte el día 6 a las 00:00 de Colombia).
tags: [sdd, spec, billing, cobro]
timestamp: 2026-12-21T14:00:00Z
topic: sdd
slug: p1-cobro-calendario
status: approved
branch: feat/p1-cobro-calendario
---

# Spec — P1 Cobro por calendario: fechas y montos

> Slug: `p1-cobro-calendario` · Status: approved (la persona responsable aprobó el plan en el chat el 2026-12-21) · Created: 2026-12-21
> Inherits: [constitution](../constitution.md) · Pieza 2 de 20 del paquete de cobro (ola 1). La pantalla es P3; los avisos por WhatsApp, otras piezas.

## Problem & why
Hoy la cuenta paga un mes de 30 días desde el día del pago, sin gracia ni avisos, y el cliente nunca sabe cuándo cae el siguiente cobro. Se pasa a cobro por mes calendario, con hora de Colombia, para que todos los clientes paguen el mismo día y el cálculo se pueda explicar en una frase.

## Cost of not building it
Sin esto el cliente no sabe cuándo paga, no hay gracia ni corte parejo, y el equipo no puede explicar por qué se cobró un valor.

## The cheapest alternative
Seguir con 30 días desde el pago y solo agregar avisos. No sirve: cada cliente vence un día distinto y no hay gracia.

## Goals
- Una sola función pura que, dada la fecha de hoy y la `planVenceEl` de la cuenta, devuelve monto, período, nueva `planVenceEl` y un texto que explica el cálculo.
- El enlace de Bold sale con ese monto y, al confirmarse el pago, se guarda esa fecha.

## Non-goals / out of scope
- Pantalla (P3), avisos por WhatsApp, cobro automático de Bold, cambios a la regla de bloqueo (`planVencido`), migraciones.

## Users & context
Dueños y administradores de una cuenta que pagan desde «Suscripción», en celular y computador. Esta pieza no tiene pantalla.

## What the user can do
Pagar desde «Suscripción» y ver, antes, cuánto paga y por qué.

## What result they get
Primer pago = 80.000 × días que faltan (contando hoy) ÷ días del mes, redondeado hacia arriba al peso; si faltan 7 días o menos, ese pedazo más el mes siguiente completo. Pago entre el 1 y el 5 cubre el mes que empezó; pago con el mes ya pagado cobra el siguiente; pago desde el día 6 con la cuenta cortada se trata como primer pago. `planVenceEl` queda siempre el día 6 a las 00:00 de Colombia del mes siguiente al último mes pagado.

## What it must respect
El precio sale del catálogo de planes. Toda hora se calcula en `America/Bogota`. El redondeo vive en un solo lugar. `planVencido` no cambia. El monto y la fecha se fijan al crear el enlace, así el valor que avisa Bold coincide aunque la persona pague más tarde. Al confirmar solo se activa lo que el enlace vendió (su fecha guardada): si esa fecha ya pasó, o la cuenta ya está igual o más adelante porque se pagó otro enlace, no se regala tiempo; el pago queda en «MISMATCH» a la vista del equipo para revisarlo. Las cuentas de la regla vieja (fecha a 30 días) se leen como pagadas hasta el mes en que cae su fecha.

## How it proves it
Tabla de fechas en Vitest (días 1, 5, 6, 15, 24, 25, 28, 29, 30, 31; febrero normal y bisiesto; cambio de año; pago antes del día 1; pago doble; cerca de medianoche UTC-5) y pruebas de «Pagar» y de la confirmación.

## Behaviour
Ver «What result they get». Sin migración: el pago pendiente guarda `amountCop`, `months`, `periodStart` y `periodEnd`.

## Acceptance criteria
- Para cualquier fecha de pago, el monto y la nueva fecha de corte son los de las reglas.
- El enlace de Bold sale con el monto correcto.
- Al confirmar se guarda la fecha del día 6 a las 00:00 de Colombia.
- `planVencido` no cambió.

## Points to clarify
- Un pago confirmado con un enlace que ya no sirve queda para revisión manual del equipo (devolución o ajuste); no hay pantalla ni aviso para eso todavía.
- «Días que faltan» cuenta el día de hoy (el último día del mes se cobra 1 día).
- `DIAS_MINIMOS_PRIMER_PAGO = 7` es una constante fácil de cambiar.
