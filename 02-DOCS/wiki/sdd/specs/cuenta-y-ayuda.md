---
type: spec
title: Spec — Perfil, Suscripción y Centro de ayuda
description: Rediseño de las tres pantallas de la cuenta según la maqueta aprobada, con historial de pagos y comprobante, cierre de otras sesiones y reporte de problemas
tags: [sdd, spec, perfil, suscripcion, ayuda]
timestamp: 2026-12-30T17:30:00Z
topic: sdd
slug: cuenta-y-ayuda
status: clarified
branch: feat/cuenta-y-ayuda
---

# Spec — Perfil, Suscripción y Centro de ayuda

> Referencia aprobada por la persona responsable el 2026-12-30: [maqueta](../../../raw/maquetas/cuenta/cuenta.html) («Sí, rama nueva» a «¿Construyo la maqueta?»).

## Problem & why

Las tres pantallas son listas planas: no se ve cuánto se ha pagado ni hay comprobante para guardar, no se puede cambiar el propio nombre ni cerrar una sesión olvidada, y Ayuda no responde nada sin escribirle a una persona.

## Cost of not building it

- Cada duda de pago o de uso llega al WhatsApp de soporte.

## The cheapest alternative

Solo cambiar el aspecto. Deja fuera comprobante, sesiones y preguntas frecuentes, que están en la maqueta aprobada.

## Goals

- Que la persona entienda su plan y sus pagos, cuide su acceso y resuelva dudas sola.

## Users & context

Cualquier persona con sesión. El WhatsApp de avisos sigue siendo del propietario; pagar, de propietario y administrador.

## Behaviour

Las reglas de cobro (Bold, del 1 al 5) y de acceso no cambian.

## What the user can do

1. **Perfil:** cambiar su nombre, el del negocio y su WhatsApp; elegir tema y sonido; crear o cambiar contraseña; cerrar las demás sesiones.
2. **Suscripción:** pagar; ver plan, uso e incluido; filtrar el historial de pagos; abrir un comprobante e imprimirlo o guardarlo en PDF.
3. **Centro de ayuda:** buscar en las preguntas frecuentes, filtrar por tema, reportar un problema por WhatsApp, ver videos, escribir al equipo y leer novedades.
4. **Menú de la persona:** «Centro de ayuda» va antes de «Soporte».

## What result they get

Las tres pantallas se ven como la maqueta aprobada, en computador y celular, con los Redzys que ya existen.

## What it must respect

- Ninguna cuenta ve pagos de otra. Con la cuenta bloqueada siguen abiertas Suscripción, Ayuda y lo propio de la persona.
- El comprobante dice que no es factura electrónica.
- En el Básico no se muestra el embudo.
- Las preguntas y novedades solo dicen cosas que el CRM hace.

## How it proves it

- `backend/test/cuenta-y-ayuda.e2e-spec.ts` y las pruebas de pantalla de estas secciones.
- Capturas en computador y celular comparadas con la maqueta.

## Non-goals / out of scope

- Factura electrónica, débito automático, cambiar de plan desde la app, tiquetes de soporte guardados en el CRM, cambiar el correo de ingreso.

## Acceptance criteria

- AC1 «Cerrar las demás sesiones» deja viva solo la de este navegador; que la cerrada intente renovarse no la tumba; sin la llave propia no cierra nada.
- AC2 Cambiar el nombre solo afecta a quien lo pide y exige al menos 2 letras.
- AC3 El historial muestra los pagos de la cuenta, se filtra, y solo un pago aprobado ofrece comprobante.
- AC4 Buscar en ayuda ignora tildes y mayúsculas; el reporte abre WhatsApp con la cuenta y el tema.
- AC5 A 375 de ancho no hay desplazamiento horizontal.

## Points to clarify

Ninguno bloquea.

## Clarifications

- **suposición tomada:** el reporte de problemas va por WhatsApp al soporte, sin guardarse en el CRM.
- **suposición tomada:** las otras sesiones terminan cuando vence su acceso de pocos minutos, no al instante.

## Revisions

- 2026-12-30: primera versión.

## Ajustes aprobados tras ver producción (rama `feat/cuenta-como-maqueta`)

- Mismo ancho que las demás pantallas y la maqueta copiada tal cual.
- «Pagar» va en el bloque de arriba; cuando hay detalle del cobro, se muestra en una ventana antes de ir a Bold (P3).
- Pestañas Perfil · Suscripción · Centro de ayuda, y secciones dentro de Ayuda; «Escribir por WhatsApp» queda siempre a la vista.
- Lista «Tu perfil» con lo que falta y descarga del historial del año en CSV.
