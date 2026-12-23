---
type: feature
title: X7 — la activación del segundo factor se entiende desde el computador
description: Se oculta el botón del teléfono en computador y se explica cómo escanear desde la aplicación de códigos.
tags: [ftd, auth, movil]
timestamp: 2026-12-23T20:00:00Z
---

# X7 — guía de activación más clara

**Intención:** un operador en computador no entendía «Abrir mi aplicación en este teléfono» ni dónde escribir la clave.
**Alcance:** solo textos y visibilidad en el paso 1. No cambia el ingreso ni la API.

## Lista
- [x] El botón del teléfono no aparece con puntero fino (computador) — la prueba falló antes y ahora pasa.
- [x] Se explica cómo escanear y dónde escribir la clave.
- [x] Lint y build de la web; segundo factor e ingreso de administrador a 375 y 1366 px: 38 pasan, 2 omitidas.

## Pendiente
- Batería completa de Playwright no corrida. Los nombres de los botones son los de Google Authenticator.
