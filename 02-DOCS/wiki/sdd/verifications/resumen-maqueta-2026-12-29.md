---
type: verification
title: Verification — resumen-maqueta — 2026-12-29
description: Resumen del Básico igualado a la maqueta aprobada.
tags: [sdd, verification]
timestamp: 2026-12-29T23:59:00Z
topic: sdd
slug: resumen-maqueta
source_state: d6b822ed (dirty; el commit que lleva este registro contiene esos cambios)
---

# Verificación — resumen-maqueta

## Controles
- Backend: unitarias 5597 pasan; e2e `resumen` 15/15; `tsc` y `nest build` sin errores; `lint` sin errores.
- Frontend: `tsc --noEmit` sin errores, `pnpm lint` 0 errores (6 avisos en archivos no tocados), `next build` correcto.
- Playwright `resumen-basico` y `version-basica`, seis anchos: 165 pasan, 15 omitidas.
- Pantallas que pasan por el inicio (1366 y 375): 197 pasan, 1 falló (`barras-por-defecto` «Compactar»); repetida esa
  spec: 7 pasan.
- Capturas de la maqueta y del CRM con los mismos datos, comparadas a mano.

## Revisión
Revisor independiente: sin fugas; 3 cifras que podían engañar y 2 detalles. Corregidos los 5. El de la línea «Quieren
comprar» tiene prueba; los de difusiones, «de cada 10» y eje no tienen prueba propia.

## Capas no ejecutadas
- **SUSTITUIDA** — Playwright completo y e2e completo del servidor: solo las tandas de arriba. No ven fallos en otras
  pantallas. El e2e completo tiene 19 fallas previas ajenas (ver `resumen-pestanas-2026-12-29.md`).

## Vuelta atrás
- `git revert` de la fusión; sin migraciones.

## Veredicto: parcial — lo del Resumen pasa.
