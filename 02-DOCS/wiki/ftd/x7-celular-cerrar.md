---
type: feature
title: X7 en celular — la X de cerrar mide 44 px
description: Arreglo del área táctil de cerrar en ventanas y paneles, y medición de contraste y tiempo de las pantallas de X7.
tags: [ftd, movil, accesibilidad]
timestamp: 2026-12-23T19:30:00Z
---

# X7 en celular — la X de cerrar mide 44 px

**Intención:** cumplir el estándar de celular que quedó pendiente en X7.
**Alcance:** ventana compartida (normal y con encabezado rojo) y panel lateral, solo por debajo de 768 px. Contraste y tiempo: solo medir.

## Lista
- [x] La X mide 44 px en celular — `segundo-factor.spec.ts` falló con 24 px y ahora pasa.
- [x] Lint (0 errores) y build de la web.
- [x] Pruebas relacionadas a 375 px: 106 pasan, 9 omitidas, 3 fallan. Dos (etiquetas) fallan igual sin el arreglo; la de Soporte pasó 5/5 al repetirla.
- [x] Contraste (axe, `color-contrast`) en las 8 pantallas de X7: a 375 px sin fallos (4 elementos de la ventana sin decidir). A 1366 px falla uno.
- [x] Tiempo hasta la pantalla siguiente, en esta máquina: entre 34 y 299 ms (meta: menos de 400).

## Pendiente
- El rótulo «Operadores» del encabezado oscuro del administrador (rojo sobre #141414, 13 px) tiene contraste 4,02; se pide 4,5. Es del encabezado común.
- Batería completa de Playwright no corrida. Sin prueba con un teléfono real.
