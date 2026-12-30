---
type: spec
title: Spec — Rediseño de Difusiones
description: QUÉ cambia en Difusiones según la maqueta aprobada — resumen, filtros, detalle por persona, asistente ordenado, costo, prueba y repetir
tags: [sdd, spec, whatsapp, difusiones]
timestamp: 2026-12-30T14:00:00Z
topic: sdd
slug: difusiones-rediseno
status: clarified
branch: feat/difusiones-rediseno
---

# Spec — Rediseño de Difusiones

> Referencia aprobada por la persona responsable el 2026-12-30: [maqueta](../../../raw/maquetas/difusiones/difusiones.html) («Apruebo la maqueta»).
> Parte de [difusiones](difusiones.md) (v2). Lo que aquí no se nombra sigue igual.

## Problem & why

La sección funciona pero es plana: no deja ver quién respondió, buscar, repetir ni probar antes de enviar, no dice cuánto costará y el asistente mezcla todo sin orden.

## Cost of not building it

- Quien envía no sabe cuánto gastará, ni a quién volver a escribir, y arma cada envío repetido desde cero. Sin prueba previa, un error llega a todos los clientes.

## The cheapest alternative

Solo cambiar el aspecto de las pantallas actuales. Es más rápido, pero deja fuera el detalle, la prueba, el costo y repetir, que están en la maqueta aprobada.

## Goals

- Que de un vistazo se sepa cómo van las difusiones y a quién volver a escribir.
- Que crear una difusión sea ordenado: plantilla, contenido, personas, enviar.

## Users & context

Los mismos de la v2: propietario y administrador; gerente o asesor con permiso de difusiones. Asesor sin permiso y observador no ven la sección. Crear plantillas sigue siendo de quien hoy puede.

## Behaviour

Las reglas de envío de la v2 no cambian. Una prueba no es una difusión. Repetir y volver a escribir solo llenan el asistente: nada sale sin confirmar.

## What the user can do

1. **Lista:** ver el resumen de 30 días (personas alcanzadas, % leído, respuestas, costo aproximado) comparado con los 30 anteriores; filtrar por estado; buscar por nombre o texto; ver, repetir o cancelar.
2. **Sugerencia de Redzy:** cuántos clientes tienen un seguimiento pendiente según la IA, con un botón que prepara la difusión para ellos.
3. **Detalle:** ver respondieron, leyeron, llegaron y no llegaron; el mensaje enviado; por qué fallaron; cuándo respondieron; la lista persona por persona con filtro y «abrir chat»; descargarla para Excel.
4. **Volver a escribir** a quienes no leyeron o leyeron sin responder.
5. **Nueva difusión en 4 pasos:**
   - Plantilla: nombre y número; categoría Marketing o Utilidad; tipo solo texto, imagen o video (documento se muestra si hay plantillas de ese tipo); plantillas aprobadas en tarjetas; «Crear plantilla nueva» para quien puede crearlas.
   - Contenido: archivo, texto con las variables resaltadas, una fila por variable y los botones.
   - Personas: filtros, seguimiento pendiente, de otra difusión, archivo o todos; opción apagada de no repetir a quien recibió una hace 3 días.
   - Enviar: ahora o programar, resumen y casilla de permiso.
6. **Antes de enviar:** ver siempre cómo llega el mensaje, el panel con el costo aproximado y enviarse una prueba al número que escriba.
7. **Crear plantilla** (Ajustes → Plantillas): el mismo formulario, ordenado en bloques como la maqueta, con vista previa.

## What result they get

Las pantallas se ven como la maqueta aprobada, en computador y en celular, con los Redzys y el panel «Antes de enviar». Los números salen de los datos de la cuenta; ninguno es inventado.

## What it must respect

- Permisos, aislamiento por empresa, bajas, bloqueados, casilla de responsabilidad y «sin borradores», como en la v2.
- Redzy no frena los envíos: el filtro de repetidos viene apagado (decisión del 2026-12-05).
- Solo plantillas aprobadas; no autenticación, carrusel, botón con enlace variable ni copiar código.
- En el plan Básico no aparece la etapa del embudo.
- El asesor solo ve en el detalle las personas que ya puede ver.
- La descarga no ejecuta fórmulas al abrirse en Excel.
- Los Redzys son los que ya existen; no se generan ni se modifican imágenes.

## How it proves it

- Pruebas del servidor y de pantalla por cada criterio, contra el doble de Meta.
- Capturas lado a lado con la maqueta, a 1280 y 375 de ancho, antes del PR.
- Verificación fechada en `02-DOCS/wiki/sdd/verifications/`.

## Non-goals / out of scope

- Horarios, cupos, tandas, reintentos, pausar y reanudar, borradores.
- Baja automática por palabra.
- Costo real facturado por Meta: solo estimado.
- Instagram, Messenger, carrusel, mensaje libre dentro de 24 horas.

## Acceptance criteria

- AC1 El resumen de 30 días coincide con la suma de las difusiones de la cuenta y compara con los 30 anteriores; sin datos previos no muestra comparación.
- AC2 Filtrar y buscar en la lista devuelve solo lo que coincide.
- AC3 El detalle muestra a cada destinatario con su estado, respeta lo que la persona puede ver y ninguna otra cuenta puede abrirlo.
- AC4 Los fallidos se agrupan por un motivo en español.
- AC5 La descarga trae una fila por destinatario visible y neutraliza celdas que empiezan como fórmula.
- AC6 «Repetir» y «Escribirles» abren el asistente ya lleno; «Escribirles» solo alcanza al grupo elegido.
- AC7 Las plantillas se filtran por categoría y tipo, y solo salen aprobadas y enviables.
- AC8 La prueba llega al número escrito y no crea difusión ni cambia contadores.
- AC9 El costo es personas × tarifa de la categoría para números de Colombia; los demás se cuentan aparte como «sin estimado».
- AC10 Con el filtro de repetidos encendido, quien recibió una difusión en los últimos 3 días queda fuera y se informa cuántos.
- AC11 La audiencia de seguimiento pendiente solo incluye chats que la IA marcó, de la cuenta y visibles.
- AC12 A 375 de ancho no hay desplazamiento horizontal.

## Points to clarify

Ninguno bloquea: las dudas quedan como suposiciones en «Clarifications» y se confirman al aprobar la spec.

## Clarifications

Suposiciones tomadas, pendientes de que la persona responsable las confirme con la spec:

- **suposición tomada:** el costo se muestra en dólares (así publica Meta sus tarifas). Colombia: Marketing US$ 0,0125; Utilidad US$ 0,0008 y desde el 2027-01-01 US$ 0,002. Fuente secundaria: confirmar en la tarifa oficial de Meta antes de fijarlas.
- **suposición tomada:** «Preguntaron precio» de la maqueta pasa a «Seguimiento pendiente», que es lo que la IA guarda hoy.
- **suposición tomada:** el límite de Meta se muestra solo si Meta lo informa para el número; no se inventa cuántos quedan.
- **suposición tomada:** la descarga es un archivo CSV que Excel abre.

## Revisions

- 2026-12-30: primera versión. Sustituye de la v2 los «fuera de alcance» de costo estimado, envío de prueba, lista por destinatario, motivos de fallo y exportación.
