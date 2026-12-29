---
type: spec
title: Spec — P3 Pendientes menores de las pantallas de cobro
description: QUÉ y POR QUÉ de cerrar los detalles menores que quedaron anotados al fusionar P3 — el total que se actualiza al cambiar el día, el recordatorio que nombra lo que el botón hace, el año en «ya estás al día» y las pruebas que faltaban.
tags: [sdd, spec, billing, cobro, pantallas]
timestamp: 2026-12-28T13:00:00Z
topic: sdd
slug: p3-pendientes
status: approved
branch: fix/p3-pendientes
---

# Spec — P3 Pendientes menores de las pantallas de cobro

> Slug: `p3-pendientes` · Status: approved (la persona responsable pidió en el chat el 2026-12-28 «arregla lo que falte y si falta otra rama pues hacerlo») · Created: 2026-12-28
> Inherits: [constitution](../constitution.md) · Continúa [P3](p3-pantallas-de-pago.md), ya fusionada. Ficha de trabajo y evidencia: [ftd/p3-pendientes](../../ftd/p3-pendientes.md).

## Problem & why
Al fusionar P3 quedaron anotados cuatro detalles menores: con la app abierta, el total y los días de gracia podían tardar hasta 10 minutos en cambiar después de la medianoche; la pantalla de cuenta cortada decía «desconectar tus canales» y el botón solo desconecta el WhatsApp; la frase «ya estás al día» nombraba el mes sin el año aunque fuera de otro año; y dos comportamientos no tenían prueba (el minuto exacto de la fecha de corte y el comprobante «En revisión»).

## Cost of not building it
Un cliente que mira la app justo después de la medianoche del día 5 lee «Te quedan 2 días» cuando ya es el último; lee «canales» y busca un botón que no existe; y quien pagó más de un año por adelantado lee un mes que parece el de este año.

## The cheapest alternative
Dejarlos anotados como menores aceptados. No sirve: la persona responsable pidió cerrarlos.

## Goals
- El cobro se vuelve a pedir solo al cambiar el día en Colombia, sin esperar los 10 minutos.
- El recordatorio de la cuenta cortada dice «tu WhatsApp», igual que el botón.
- «Ya estás al día» lleva el año cuando el mes queda a un año o más de hoy.
- Quedan con prueba el minuto exacto de la fecha de corte y el comprobante «En revisión».

## Non-goals / out of scope
- No cambia ningún monto, ninguna fecha de corte ni la regla de bloqueo (`planVencido`).
- No cambia cómo se leen las fechas puestas a mano desde el panel (regla de P1): esas cuentas siguen viendo el aviso «Tu plan vence en N días» en lugar del aviso de gracia.
- No hay migración ni cambio en el ingreso.

## Users & context
El dueño o administrador de una cuenta que paga su plan desde la app, en celular o computador.

## What the user can do
Lo mismo que en P3: ver cuánto paga, pagar, y desde la cuenta cortada desconectar su WhatsApp. Nada nuevo que tocar.

## What result they get
- A las 00:00 de Colombia (con 5 segundos de margen) la app abierta pide otra vez el cobro: el aviso de gracia y el total muestran el día nuevo.
- En la cuenta cortada lee «Si no vas a pagar ahora, puedes desconectar tu WhatsApp para usar tu número en otra parte.»
- Con el plan pagado hasta marzo de 2028, en diciembre de 2026 lee «tienes pagado hasta marzo de 2028. Si pagas ahora, adelantas abril de 2028.»; a menos de un año, el mes va sin año como hasta ahora.

## What it must respect
- La pantalla no calcula el cobro: el reloj nuevo solo decide cuándo volver a preguntar al servidor.
- Textos en español sencillo; nada de «prorrateo».
- Estándar móvil: 375 px y 1366 px, sin desplazamiento horizontal, toques de 44 px.

## How it proves it
Vitest en `cobro-calendario.spec.ts` (año y minuto exacto) y Playwright en `cobro-explicado.spec.ts` (cambio de día con reloj simulado, texto del recordatorio, comprobante «En revisión»), a 375 px y 1366 px.

## Behaviour
- El reloj se reprograma solo cada medianoche mientras la app siga abierta y se apaga al cerrar la sesión o cambiar de cuenta.
- El año aparece cuando el mes nombrado está a 12 meses o más del mes de hoy.

## Acceptance criteria
- AC1 · Dos minutos antes de la medianoche de Colombia, con la app abierta: un minuto después no hay pedido nuevo; pasada la medianoche el aviso cambia de «Te quedan 2 días» a «Hoy es el último día» sin recargar.
- AC2 · El recordatorio de la cuenta cortada dice «puedes desconectar tu WhatsApp para usar tu número en otra parte».
- AC3 · «Ya estás al día» lleva el año a 12 meses o más y no lo lleva a 11 meses o menos.
- AC4 · Una fecha a un minuto (o un milisegundo) del día 6 a las 00:00 de Colombia no cuenta como fecha de corte: no se afirma «ya estás al día».
- AC5 · Un comprobante «En revisión» con fecha de período no dice «activo hasta».
- AC6 · Montos, fechas de corte y regla de bloqueo iguales: las pruebas existentes de `cobro-calendario.spec.ts` siguen pasando sin tocarlas.

## Points to clarify
Ninguno.
