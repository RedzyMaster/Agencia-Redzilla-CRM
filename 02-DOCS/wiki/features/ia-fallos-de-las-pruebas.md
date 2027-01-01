---
type: feature
title: Redzy no inventa y hace la acción que corresponde
description: Correcciones a partir de las conversaciones de prueba con un modelo real.
tags: [ia]
timestamp: 2026-12-31T00:00:00Z
topic: features
---

# Redzy no inventa y hace la acción que corresponde

## Intención
En las pruebas con un modelo real el agente inventó horario y permanencia, anunció a un asesor y quedó asignado otro,
confundió acciones, no creó un recordatorio, pasó a un asesor por unas gracias y no mandó la ubicación.

## Alcance
- Reglas fijas más precisas (datos no escritos, condición exacta de cada acción, recordatorio sin pasar a un asesor, gracias no es compra, enviar aunque también pueda contestar).
- Si anuncia a un asesor por su nombre, pasa el chat y no pide la asignación, se le asigna a esa persona.
- Fuera: leer archivos con otras IA (cambio aparte).

## Comprobaciones
- [x] Unitarias 5909, build y lint.
- [x] E2E de IA, reparto, bandeja e inbox: 293.
- [x] Conversaciones repetidas con gpt-4o-mini: horario y asesor corregidos; siguen fallando con ese modelo etapa, datos, recordatorio propio, ubicación y pase por unas gracias.
- [x] Un revisor independiente: corregidos motivo y resumen al asignar, lecciones, chat de prueba y nombres de una palabra.
