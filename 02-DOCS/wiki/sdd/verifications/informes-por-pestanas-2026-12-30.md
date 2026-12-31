---
type: verification
title: Verification — informes-por-pestanas — 2026-12-30
description: Controles y revisión del Informes del plan Básico.
tags: [sdd, verification]
timestamp: 2026-12-30T01:00:00Z
topic: sdd
slug: informes-por-pestanas
source_state: 84f896d8 (código limpio)
---

# Verificación — Informes por pestañas

## Controles
- Unitarias del servidor: 367 archivos, 5603 pasan.
- e2e de Informes: 20 pasan. Se comprobó que la prueba del turno falla sin la regla.
- e2e completo del servidor: 951 pasan, 19 fallan, 8 saltadas (antes de los dos últimos commits, que solo tocan Informes). Los 19 son el mismo número que ya fallaba antes de este trabajo (cobros, botones de flujo, IA mientras responde).
- Pantalla (informes-pestanas, informes-basicos, version-basica, seis anchos): 201 pasan, 15 saltadas. Después solo cambió el servidor.
- `nest build`, `next build`, `tsc` del frontend y eslint: sin errores (1 aviso anterior en resumen-basico.tsx).
- PDF: 3 hojas. Maqueta comparada a la vista.

## Revisión (3 revisores, contexto nuevo)
- Errores, seguridad y pruebas sobre 2a8299b7: 0 bloqueantes; se corrigió lo señalado en 602cc2b2, b43ea237 y 84f896d8.
- Errores y seguridad vieron hasta b43ea237; el último commit solo cambia una prueba y lo vio el revisor de pruebas.

## Queda abierto
- Alternar el estado de conexión sigue creando filas (tope de 300 por minuto).
- En zonas UTC+12 o más, una promesa vence un día tarde.
- Sin prueba: corte a 5 personas en el PDF, protección de fórmulas del Excel, parar tras un error de la IA.
- Frente a la maqueta: sin botón «Comparar», sin puntaje de atención, sin «Más antigua», «Fallidas» en vez de «Bajas», sin «los molestos bajaron».

## Cómo deshacer
`git revert -m 1 <merge>`. La migración solo agrega dos tablas y un valor de enum: pueden quedarse sin efecto.

## Veredicto: PASS, con los 19 fallos anteriores anotados.
