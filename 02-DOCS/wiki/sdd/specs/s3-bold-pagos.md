---
type: spec
title: Spec — S3 · Bold y pagos de punta a punta
description: Que un pago real de Bold active la cuenta hasta la fecha correcta, que un monto distinto quede anotado sin activar y que el aviso se reconozca venga con la referencia que venga.
tags: [sdd, spec, billing, bold, deploy]
timestamp: 2026-12-22T22:00:00Z
topic: sdd
slug: s3-bold-pagos
status: clarified
branch: feat/s3-salida
---

# Spec — S3 · Bold y pagos de punta a punta

> Status: clarified (la persona responsable aprobó los tres puntos y la rama el 2026-12-22)
> Inherits: [constitution v1.3.0](../constitution.md) · Se apoya en [p1-cobro-calendario](p1-cobro-calendario.md).

## Problem & why

El cobro con Bold está programado y probado con avisos simulados, pero nunca se ha hecho un pago real. La documentación
de Bold se contradice sobre qué referencia trae el aviso de un pago hecho por enlace: en una página dice que es la que
mandó el comercio y en otra que es el código del enlace (`LNK_…`). Redzy solo buscaba el pago por la suya.

## Cost of not building it

Si Bold manda el código del enlace, el cliente paga, Redzy responde «recibido» y la cuenta no se activa: plata cobrada
sin servicio y un caso de soporte en cada venta.

## The cheapest alternative

No tocar el código y descubrirlo con el primer pago real. Se descartó: el pago de prueba se cobra de la tarjeta de la
persona responsable y, si falla, hay que corregir, desplegar y pagar otra vez.

## Goals

- Que un pago real active la cuenta hasta el día 6 a las 00:00 de Colombia que le corresponde.
- Que un monto distinto quede anotado, a la vista del equipo, sin activar.
- Que haya una guía para registrar el aviso, poner las llaves y hacer el pago de prueba, sin secretos.

## Users & context

El dueño de una cuenta que paga desde su celular o computador; el equipo de Redzy que revisa pagos en «Empresas»; la
persona responsable, que registra el aviso en Bold y pone las llaves en el servidor.

## Behaviour

- El aviso de Bold se busca primero por la referencia que mandó Redzy. Si no existe y la referencia tiene forma de
  código de enlace (`LNK_` seguido solo de letras y números), se busca el pago cuya dirección de pago termina en ese código.
- Un pago ya aprobado no pasa a «valor distinto» por un aviso posterior con otro valor (decidido por la persona responsable el 2026-12-22).
- Todo lo demás no cambia: firma obligatoria, monto exacto, un pago se aprueba una sola vez.

## What the user can do

- Tocar «Pagar», completar el pago en Bold y volver a Redzy.
- El equipo: ver en «Empresas» cada pago con su estado, incluido «Valor distinto» con su motivo.

## What result they get

- La cuenta queda activa hasta la fecha fijada al crear el enlace, llega el recibo y el comprobante se ve en «Suscripción».
- Un pago por otro valor queda como `MISMATCH`: la cuenta no cambia, no sale recibo ni aviso de pago confirmado.

## What it must respect

- Regla 9: sin firma válida no se procesa nada, venga la referencia que venga.
- Regla 11: un aviso repetido, o un segundo aviso del mismo pago, no activa dos veces.
- Regla 7: el historial de pagos del equipo no lo ve el dueño ni otra cuenta.
- Regla 10: ninguna llave en git, en registros ni en la guía.
- Sin migraciones. Pagos: aprobación humana antes de fusionar.

## How it proves it

- `backend/src/modules/billing/billing.service.spec.ts`: búsqueda por código de enlace, y que nunca se busca con texto libre.
- `backend/test/billing-bold.e2e-spec.ts`: «Pagar» proporcional → aviso firmado → día 6 a las 05:00 UTC; monto distinto
  visible para el equipo y no para otros; segundo aviso sin efecto; código de enlace con firma mala, monto distinto y código parecido.
- `frontend/e2e/suscripcion-cobro.spec.ts` en 375 px y 1366 px.
- Un pago real de prueba hecho por la persona responsable desde un celular.

## Acceptance criteria

1. «Pagar» con una cuenta en prueba crea el pago por el monto proporcional y su aviso firmado deja la cuenta en Básico hasta el día 6 a las 00:00 de Colombia.
2. Un aviso con un peso de diferencia deja el pago en `MISMATCH`, no activa, no manda recibo, y un aviso posterior con el valor correcto tampoco lo activa solo.
3. El pago `MISMATCH` aparece en el historial del equipo con su motivo y el identificador de Bold; el dueño y otra cuenta reciben 403.
4. Un segundo aviso del mismo pago con otro identificador no cambia la fecha ni el pago.
5. Un aviso con el código `LNK_` del enlace activa el mismo pago que activaría la referencia propia; con firma mala (401), monto distinto o un código parecido, no.
6. Una referencia que no tiene forma de código de enlace nunca dispara la búsqueda por dirección.
7. En 375 px y 1366 px «Pagar» mide 44 px o más, nada se desplaza de lado y la vuelta de Bold muestra el resultado.
8. Un pago ya aprobado no cambia de estado por un aviso posterior con otro valor.
9. `deploy/README.md` tiene la sección «Bold en producción» y la guía, sin secretos.

## Non-goals / out of scope

- Cobro recurrente con tarjeta guardada. Lo que muestra «Suscripción» antes de pagar (P2). Avisos por WhatsApp (P4, P5).
- Registrar el aviso en Bold, las llaves en el servidor y el pago real: los hace la persona responsable.

## Assumptions

- La dirección de pago que devuelve Bold termina en el código del enlace (`https://checkout.bold.co/LNK_…`), como en su documentación.
- El total del aviso de Bold viene en pesos, sin decimales, igual que el monto con que se crea el enlace.

## Points to clarify

- Ninguno. Qué referencia manda Bold de verdad se confirma con el pago real y se anota en la guía.
