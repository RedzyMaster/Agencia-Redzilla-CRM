---
type: spec
title: Spec — P3 Pantallas de pago y cuenta bloqueada explicadas
description: QUÉ y POR QUÉ de mostrar al cliente cuánto paga, por qué y hasta cuándo antes de ir a Bold, el aviso fijo de los días de gracia y la cuenta cortada que dice qué pagar para volver.
tags: [sdd, spec, billing, cobro, pantallas]
timestamp: 2026-12-22T17:00:00Z
topic: sdd
slug: p3-pantallas-de-pago
status: approved
branch: feat/p3-cobro-calendario
---

# Spec — P3 Pantallas de pago y cuenta bloqueada explicadas

> Slug: `p3-pantallas-de-pago` · Status: approved (la persona responsable aprobó el plan en el chat el 2026-12-22, incluido el agregado pequeño en el servidor) · Created: 2026-12-22
> Inherits: [constitution](../constitution.md) · Pieza 15 de 20 del paquete de cobro (ola 2). Depende de [P1](p1-cobro-calendario.md), ya fusionada. Ficha de trabajo y evidencia: [ftd/p3-pantallas-de-pago](../../ftd/p3-pantallas-de-pago.md).

## Problem & why
El servidor ya cobra por mes calendario (P1), pero las pantallas siguen diciendo «Pagar $80.000» aunque Bold cobre otro valor, y hablan de «un mes» y de que «Bold vuelve a cobrar». El cliente llega a Bold sin saber cuánto paga ni por qué, no ve ningún aviso durante los días de gracia y, cortado, no sabe cuánto debe para volver.

## Cost of not building it
El cliente ve en Bold un valor distinto al del botón y desconfía o no paga; se le corta el servicio el día 6 sin haber visto un aviso dentro de la app; y el equipo de asistencia tiene que explicar cada cobro a mano.

## The cheapest alternative
Mostrar tal cual la frase `texto` que ya entrega P1. No sirve: trae la cuenta con signos («$80.000 × 7 ÷ 31»), no separa los renglones y no dice si la cuenta está en gracia ni cuántos días le quedan, así que la pantalla tendría que calcularlos.

## Goals
- Antes de ir a Bold el cliente ve el desglose renglón por renglón, el total y hasta qué día queda activo, y el botón dice el total real.
- Del 1 al 5, con el mes sin pagar, hay un aviso fijo en la app con los días que quedan.
- La cuenta cortada dice que fue por falta de pago, cuánto paga ahora y que puede desconectar sus canales.
- La pantalla no calcula nada: todo sale de lo que devuelve el servidor.

## Non-goals / out of scope
- Montos, fechas y regla de bloqueo de P1 (`planVencido` no cambia). Avisos por WhatsApp (P2). Cobro automático de Bold. Diseño del ingreso. Migraciones.

## Users & context
Dueños, administradores y asesores de una cuenta, en celular (375 px) y computador (1366 px). Pagan solo dueños y administradores; el aviso de gracia lo ve todo el equipo.

## What the user can do
Leer cuánto paga, por qué y hasta cuándo; pagar desde «Suscripción», desde el aviso de gracia o desde la pantalla de cuenta bloqueada; y, bloqueado, desconectar sus canales.

## What result they get
- «Suscripción» muestra «Lo que pagas hoy»: un renglón por cada parte («7 días de diciembre», «Enero completo»), el total, la razón cuando el pago lleva el mes siguiente y «Tu plan queda activo hasta el 5 de febrero». El botón dice «Pagar» con el total.
- Del 1 al 5, con el mes sin pagar, toda la app (menos dentro de un chat) muestra arriba: «Ya empezó tu mes. Paga antes del 5 para no perder el servicio.» y los días que quedan. No se puede cerrar; se va al pagar.
- Quien ya tiene su mes pagado lee primero «Ya estás al día: tienes pagado hasta enero. Si pagas ahora, adelantas febrero.» y el desglose se titula «Si pagas ahora» (decidido por la persona responsable el 2026-12-27).
- La cuenta cortada muestra «Tu servicio se cortó el … por falta de pago», el desglose de lo que paga hoy, el botón con el total y el recordatorio de que puede desconectar sus canales.

## What it must respect
- El cálculo vive en una sola copia (`cobro-calendario.ts`); P3 solo le agrega datos de lectura (`desglose`, `explicacion`, `motivo`, `activoHasta`, `gracia`, `alDia`) sin tocar montos ni fechas.
- La pantalla no suma, no cuenta días ni arma fechas.
- Palabras sencillas: nunca «prorrateo» ni la cuenta con signos; se dice «los días que faltan del mes».
- Estándar de celular del proyecto (nada se desplaza de lado, toques de 44 px, textos que no se cortan, nada tapa la barra de abajo ni la de escribir del chat) y reglas 13 y 14 de la constitución.
- El diseño del ingreso no cambia.

## How it proves it
Vitest sobre `calcularCobro` (renglones que suman el total, frases exactas, gracia día por día y con la hora de Colombia) y Playwright de cada pantalla a 375 px y 1366 px, incluida una prueba donde el servidor manda un total que no coincide con la suma y la pantalla lo muestra tal cual.

## Behaviour
`GET /billing/subscription` → `cobro` trae, además de lo de P1: `desglose` (concepto y monto de cada renglón), `explicacion` (una frase), `motivo` (por qué lleva el mes siguiente, o nada), `activoHasta` («5 de febrero») y `gracia` (días que quedan, texto y frase de los días; nada fuera del 1 al 5 o con el mes pagado). Sin migración ni cambios en «Pagar».

## Acceptance criteria
- En «Suscripción» se ven los renglones, el total y «activo hasta» antes del botón, y el botón dice el mismo total que cobra Bold.
- Del 1 al 5 con el mes sin pagar sale el aviso con los días que quedan; con el mes pagado, en la prueba o desde el día 6 no sale.
- La cuenta cortada dice que fue por falta de pago, muestra cuánto paga ahora y recuerda que puede desconectar sus canales; todo cabe en una vista.
- La pantalla muestra el total que manda el servidor aunque no coincida con la suma de los renglones.
- Con el mes ya pagado se lee «Ya estás al día…» antes de los renglones; en gracia, en la prueba, sin fecha, con la cuenta cortada o con una fecha que no es de corte del calendario (puesta a mano o de 30 días) no sale.
- A 375 px y a 1366 px nada se desplaza de lado, nada se corta y los botones miden 44 px o más.
- `planVencido`, los montos y las fechas de P1 no cambiaron (sus pruebas siguen pasando sin tocarlas).

## Points to clarify
- El ejemplo del encargo decía «$18.067»; con la regla de P1 (80.000 × 7 ÷ 31, hacia arriba) son $18.065. Se muestra lo que calcula P1.
- El aviso de gracia lo ve todo el equipo, aunque solo dueños y administradores pueden pagar (igual que el aviso de la prueba).
- La fecha de «Suscripción» pasa a llamarse «Fecha de corte si no pagas» y muestra el día 6; el desglose dice «activo hasta el 5».
