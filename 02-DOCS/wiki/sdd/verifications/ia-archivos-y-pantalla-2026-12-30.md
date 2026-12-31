---
type: verification
title: Verification — ia-archivos-y-pantalla (parte A) — 2026-12-30
description: Archivos que el agente sabe y pantalla nueva; controles y revisiones.
tags: [sdd, verification]
timestamp: 2026-12-30T23:30:00Z
topic: sdd
slug: ia-archivos-y-pantalla
---

# Parte A (T001–T004)

## Controles
- Backend: build y lint sin errores; unitarias de IA y bandeja en verde; e2e completo en base limpia: 1027 pasan, 8 omitidas, 1 falla (auditoria-admin «se consulta por cuenta y por persona»: ve un cambio de plan hecho por otra prueba en la cuenta demo). Sola pasa 9 de 9.
- Frontend: tsc sin errores; lint 0 errores (7 avisos); build compila.
- Playwright escritorio 1440 y móvil 390: e2e/ia-*, un-solo-nombre, version-basica y primeros-pasos 310 pasan, 12 omitidas; tras las correcciones, ia-archivos e ia-agentes 34 pasan.
- Las pruebas de tiempos B3 e I2 de difusiones fallaron una vez con el equipo cargado y pasaron solas (110/110). No tocan este cambio.

## Criterios de la spec
- [x] 1 lo leído llega al agente (unitarias y e2e) · [x] 2 el que falla muestra el motivo (Playwright) · [x] 3 quitado deja de usarse (e2e)
- [x] 7 otra cuenta y otros roles no pueden (e2e) · [x] 8 mascota, lo que falta, sin desplazamiento lateral (Playwright)
- 4, 5 y 6 son de la parte B.

## Revisión (nivel 2, tres refutadores, 3 rondas)
- Ronda 1: dos fallos (tope de 5 MB en fotos, sin aviso de lo que no cabe) y huecos de pruebas; corregidos.
- Ronda 2: un archivo muy largo se recortaba sin avisar y faltaban pruebas; corregido.
- Ronda 3: sin fallos de código; dos pruebas que faltaban se añadieron después (solo pruebas, sin volver a revisar).

## Quedan abiertos (menores)
- Volver a leer no comparte turno con las subidas; lo limitan 10 por minuto y el tope de gasto.
- Un texto que termine literalmente en « … (recortado)» se muestra como recortado.

## No probado
- Lectura real de PDF, fotos y audios con Gemini (simulada). Falta probar con la llave.
- El aviso de privacidad dice plan de pago de Google: activarlo antes de abrirlo a otros negocios.

## Vuelta atrás
Revertir el merge de la PR. La migración solo crea la tabla `AiAgentFile`; puede quedarse sin uso.
