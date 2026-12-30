---
type: verification
title: Verificación — difusiones-rediseno — 2026-12-30
description: Comprobaciones del rediseño de Difusiones antes de la PR.
tags: [sdd, verification]
timestamp: 2026-12-30T00:00:00Z
topic: sdd
slug: difusiones-rediseno
source_state: e594a4dc + cambios que entran en el commit siguiente
---

# Verificación — Difusiones — 2026-12-30

## Controles
- Servidor: build OK; unitarias 367 archivos / 5603 pruebas OK; lint sin errores.
- Servidor e2e `broadcasts*`: 254/255. Falla `broadcasts-schema` (migración desde la versión 1), que ya fallaba antes de este cambio.
- Web: build OK; tsc OK; eslint 0 errores (6 avisos).
- Pantallas (escritorio 1440): enviar, archivo, lista y plantillas ajustadas y verdes por tandas; 1 falla en `plantillas.spec` A1 («sin números reales»): pantalla no tocada, la base de pruebas tiene canales sobrantes (causa probable, no comprobada en base limpia).
- Maqueta: comparada a mano en 1280 y 375, sin desplazamiento horizontal.
- Revisión independiente (riesgo nivel 1): 7 hallazgos, los 7 corregidos.

## Capas no ejecutadas
- **HERRAMIENTA/TIEMPO** — pasada completa de pantallas sobre el código final, en escritorio y celular: se detuvo porque la persona pidió no alargar las pruebas.
- **NO-APLICA** — migraciones y dependencias nuevas: no hay.

## Vuelta atrás
- `git revert` del merge. Sin migraciones ni variables nuevas.

## Veredicto
Incompleto en la pasada automática de pantallas (ver arriba); la persona decidió seguir a la PR con eso.
