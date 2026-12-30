---
type: spec
title: Spec — Informes por pestañas con filtros y seguimiento con IA
description: QUÉ y POR QUÉ del Informes del plan Básico, con filtros, seguimiento que arma la IA y PDF.
tags: [sdd, spec, informes, ia]
timestamp: 2026-12-29T23:30:00Z
topic: sdd
slug: informes-por-pestanas
status: clarified
branch: feat/informes
---

# Spec — Informes por pestañas

> La persona responsable aprobó la maqueta el 2026-12-29 («Sí, construye»). Maqueta: `.rsc-tmp/informes/informes.html`.

## Problem & why
Informes muestra pocas cifras, sin filtros. No dice claro quién del equipo respondió más, a quién hacer seguimiento
ni qué problemas se repiten. El producto es un ARM: la IA tiene que decir qué hacer.

## Cost of not building it
El dueño no puede mostrar resultados ni actuar sobre ellos, y el plan Básico se ve igual que un WhatsApp.

## The cheapest alternative
Dejar Informes como está y descargar el CSV del equipo. No filtra, no sigue clientes y no se puede presentar.

## Goals
- Pestañas General, Respuestas, Clientes, Mensajes, Equipo, IA y Redzy, Seguimiento.
- Filtros de fechas, asesor, canal, etiqueta, origen, país, tipo de cliente y estado, que aplican a todo y al PDF. Excepción: la tabla de difusiones solo cambia con las fechas y el canal (una difusión no es de un asesor ni de un cliente), y la pantalla lo dice.
- Seguimiento que arma la IA: a quién escribir, problemas frecuentes, ánimo del cliente y promesas del equipo.
- Exportar PDF con diseño y CSV. Ocho o más poses nuevas de Redzy, cada una ligada a su bloque.
- Pie del menú: «Plan Básico · Activo» con Redzy y el tema claro/oscuro abajo.

## Non-goals / out of scope
- Embudo, pipelines y ventas. Los planes distintos del Básico siguen con su Informes actual.
- Responder solo al cliente desde Seguimiento: la IA sugiere y una persona escribe.

## Users & context
Dueño, administrador y gerente ven todo. El observador ve sin escribir. El asesor ve solo lo asignado a él.

## What the user can do
Elegir fechas y filtros, cambiar de pestaña, comparar con el periodo anterior, abrir un chat de seguimiento y exportar.

## What result they get
Cifras de su cuenta que cambian con los filtros, una lista de clientes a quien escribir y un informe que puede enviar.

## What it must respect
Cada cuenta ve solo sus datos y gasta su propia IA. El análisis corre de noche, solo sobre chats con mensajes nuevos,
con un máximo de 100 llamadas por cuenta y día, y nunca deja sin IA a la atención. No se inventan datos: lo que no se
ha empezado a registrar se dice.

## How it proves it
Vitest unidad y e2e contra base propia (aislamiento entre cuentas, rol asesor, filtros, tope de IA) y Playwright a
375 px y 1366 px. Comparación lado a lado con la maqueta.

## Behaviour
- Sin fechas: los últimos 30 días. Máximo un año. Se compara con los mismos días justo antes.
- Los filtros se combinan (y); varios valores de un mismo filtro suman (o). «Limpiar filtros» los quita.
- El país sale del indicativo del teléfono; sin teléfono es «Sin país».
- El tiempo conectado se cuenta desde que se publique, a partir de los cambios de disponibilidad.
- Un chat ya analizado sin mensajes nuevos no vuelve a gastar IA. Si la IA falla, queda lo anterior.

## Acceptance criteria
- [ ] Cambiar fechas o cualquier filtro cambia las cifras de todas las pestañas y del PDF.
- [ ] Equipo muestra quién respondió más, con podio y tabla.
- [ ] Una cuenta nunca ve cifras, chats ni análisis de otra; el asesor solo lo suyo.
- [ ] Seguimiento lista clientes con motivo y sugerencia, y cada uno abre su chat.
- [ ] El análisis no pasa de 100 llamadas por cuenta y día y no repite chats sin cambios.
- [ ] El PDF sale en hojas A4 con logo, Redzy y los filtros usados; el CSV abre en Excel.
- [ ] A 375 px no hay desplazamiento horizontal.

## Points to clarify
Ninguno.
