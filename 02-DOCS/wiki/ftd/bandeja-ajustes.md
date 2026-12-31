---
type: feature
title: Bandeja — ajustes de lectura, encabezado y barra derecha
description: Tuerca con opciones, encabezado con Redzy, chats sin leer en rojo suave, burbujas en cascada con color a elegir y ficha con resumen y origen claros.
tags: [ftd, bandeja, inbox]
author: RedzyMaster
branch: feat/bandeja-ajustes
status: done
timestamp: 2026-12-31T18:30:00Z
---

# Bandeja — ajustes

**Intención:** que la bandeja se lea mejor y sea más amable, según las capturas de la persona responsable (2026-12-31).
**Alcance:** pantalla de la bandeja y la instrucción con la que Redzy resume. Sin migraciones ni endpoints nuevos.

## Decisiones de la persona
- Encabezado: Redzy con un resumen de lo pendiente.
- Color de los mensajes enviados: verde suave de fábrica; cada persona puede pasar al color de la marca en la tuerca.
- La ficha cambia el bloque «Etiquetas» por «Origen». Las etiquetas siguen en el encabezado del chat y en la fila.

## Lista
- [x] La tuerca abre una lista: «Fondo del chat», «Color de los mensajes» y «Tiempos de respuesta».
- [x] Encabezado con Redzy: sin leer y por responder; «¡Todo al día!» cuando no hay nada.
- [x] Un chat sin leer lleva fondo rojo suave.
- [x] El fondo por defecto deja leer las burbujas blancas.
- [x] Reaccionar, destacar y reenviar se ven sobre los mensajes enviados.
- [x] Burbujas en cascada: solo la primera de cada tanda lleva punta.
- [x] Título de la ficha sobrio; resumen por puntos, sin asteriscos; bloque «Origen».
- [x] Integrar lo último de `desarrollo`, build y batería del servidor antes de la PR.

## Evidencia (2026-12-31)
- Nueva: `frontend/e2e/bandeja-ajustes.spec.ts` (11 pruebas) y `agent.service.resumen.spec.ts`; las pruebas de `agent.service` pasan (104).
- 14 archivos de prueba de la bandeja a 1440 y 390 px: 179 pasan, 24 omitidas, 7 fallos. Uno (a dos anchos) esperaba la tuerca de antes y se actualizó.
- Los otros cinco son tres pruebas que fallan igual en `desarrollo` (e9219522), comprobado a 1440 px: alto de la fila, estrella en la foto y botón de la etapa en «Identidad».
- Causa de los botones invisibles: la burbuja roja pasaba a blanco todo lo gris de adentro, también los íconos de esos botones, que tienen fondo blanco.

- Ajuste pedido: el color del sistema se llama «Por defecto» y RedzyChats lleva ícono propio (`public/redzy/chats.webp`), compuesto con el Redzy oficial `brand/redzy-personaje.webp` sobre un globo de chat.

- Con `desarrollo` (78d5de2d) integrado: servidor 5850 de 5850 pruebas; compilan servidor y web; lint sin errores; pantallas a 1440 y 390 px: 182 pasan, 24 omitidas y 4 fallos, todos de las tres pruebas que ya fallaban en `desarrollo`.
- Riesgo: nivel 1. El cambio lo releyó la misma sesión que lo escribió; no hubo revisor aparte.
- No ejecutado: el resumen con la IA real; pantallas a 375, 1024 y 1366 px; la batería completa de Playwright.
- Para volver atrás: revertir la PR. No trae migraciones.

## Siguiente
- Fusionar la PR (base `desarrollo`) y probar en producción que un resumen nuevo salga por puntos.
