---
type: spec
title: Spec — S4 · Correo que llegue y recibo por correo
description: QUÉ y POR QUÉ de que los correos de Redzy salgan del dominio y lleguen a la bandeja, y de que el recibo del pago llegue por correo al propietario.
tags: [sdd, spec, correo, cobro]
timestamp: 2026-12-21T19:00:00Z
topic: sdd
slug: s4-correo-y-recibo
status: clarified
branch: feat/s4-salida
---

# Spec — S4 · Correo que llegue y recibo por correo

> Slug: `s4-correo-y-recibo` · Status: clarified (el proveedor y que el recibo salga por correo los decidió la persona responsable en el chat, 2026-12-21) · Inherits: [constitution](../constitution.md)

## Problem & why

Los correos de Redzy (crear cuenta, recuperar contraseña) salen por SMTP, pero no hay guía para dejar SPF, DKIM y DMARC bien puestos, y sin ellos Gmail y Outlook los mandan a spam. Además, al confirmar un pago el recibo solo se ve en la app: el punto de enganche (`RECEIPT_SENDER`) existe en Cobro pero nadie lo implementa.

## Cost of not building it

Un cliente que no recibe el correo de recuperación no puede entrar; uno que paga 80.000 pesos y no recibe constancia duda del cobro y escribe a soporte. Es un pendiente de la lista de salida a vender de la etapa 01.

## The cheapest alternative

Dejar el recibo solo en la app. Se descartó: la persona responsable pidió que llegue también por correo, que es lo que un cliente espera al pagar.

## Goals

- Los correos salen del dominio con SPF, DKIM y DMARC y llegan a la bandeja.
- El recibo se envía solo, al confirmarse el pago, al propietario de la cuenta.
- El correo se lee bien en un celular.

## Non-goals / out of scope

- Poner los registros DNS y las variables del SMTP (los hace la persona responsable con la guía).
- Cambiar de proveedor de correo, avisos de cobro por WhatsApp, migraciones.

## Users & context

- **Propietario de la cuenta:** paga la suscripción y suele leer el correo en el celular.
- **Persona responsable de la plataforma:** configura el dominio y el servidor.

## What the user can do

Recibir en su correo el recibo cuando su pago se confirma, y recuperar su contraseña con un correo que llega a la bandeja.

## What result they get

Un correo «Recibo de tu pago en Redzy» con valor pagado, hasta cuándo cubre (día de Colombia), referencia y botón «Ver mis pagos»; el correo de recuperación llega a la bandeja, no a spam.

## What it must respect

- Regla 4: Cobro no lee la tabla de usuarios; pide el propietario a `UsersService`.
- Regla 7: el recibo va solo al propietario de la cuenta que pagó.
- Regla 10: ningún dato del SMTP en el repositorio ni en el chat; se ponen en el servidor.
- Un fallo del correo no rompe la confirmación del pago ni se marca como enviado.
- Celular a 375 px: una columna, sin desplazamiento, botón de al menos 44 px, textos que bajan de línea, contraste AA.
- Sin migración.

## How it proves it

Vitest del enviador, del propietario y de la plantilla; Playwright que abre el correo real escrito por la API a 375 y 1366 px; prueba a mano con un aviso firmado de Bold; la persona responsable comprueba SPF, DKIM y DMARC en «Mostrar original» de Gmail.

## Behaviour

Cuando un pago queda `APPROVED` y la cuenta se activa, Cobro llama al enviador de recibos. Este exige que el correo esté habilitado, busca el propietario activo de la cuenta y envía el correo esperando al proveedor. Si todo sale bien, Cobro anota `receiptSentAt`; si algo falla, lo registra sin datos de la persona y el pago sigue confirmado.

## Decisions (aprobadas por la persona responsable)

- Proveedor: Google Workspace por SMTP.
- El recibo llega por correo además de verse en la app.

## Acceptance criteria

1. Un pago confirmado envía un correo al propietario activo de esa cuenta y a nadie más.
2. El correo trae el valor en pesos, la fecha hasta la que cubre (día de Colombia) y la referencia, y un botón a la pantalla de suscripción.
3. Si no hay propietario, el correo está deshabilitado o el proveedor falla, el recibo no se marca como enviado y el pago sigue confirmado.
4. A 375 y 1366 px el correo no se desplaza de lado y su botón mide al menos 44 px.
5. Existe una guía para dejar SPF, DKIM y DMARC y comprobar que no cae en spam.

## Points to clarify

Ninguno abierto. Pendiente de la persona responsable: DNS y variables del SMTP en el servidor, y confirmar que llegan a la bandeja.
