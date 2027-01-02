---
author: RedzyMaster
branch: fix/pruebas-de-pantalla
status: in-progress
---
# Pruebas de pantalla que fallaban

## Intent
27 pruebas fallaban en `desarrollo` y tapaban los errores de verdad.

## Scope
Solo pruebas (`frontend/e2e`). La app no cambia: ninguna falla era un error de la app.

## Causas
- Difusiones: filas con fechas fijas que salieron de «últimos 30 días»; se fija el reloj del navegador.
- Permisos de plantillas y difusiones: los interruptores pasaron a la ficha de cada persona.
- Menú del chat: «Archivar» se movió al ⋮ y las notas arrancan ocultas (cambio del 2026-12-30).
- Etiquetas: la sección de filtros arranca compactada.
- Celular: hay fichas rápidas «Todas» arriba; la casilla se medía a mitad de su animación.
- Otras fallas de la primera corrida venían de una base de pruebas ya usada: correr sobre una base recién sembrada.

## Checklist
- [x] Las cinco suites en 1366 y 375.

## Evidence
`difusiones-lista filtros-canales-asesores listas-etiquetas menu-del-encabezado plantillas-gestion`: 1366, 69 pasan y 2 omitidas; 375, 67 pasan y 4 omitidas; 0 fallan. `tsc` limpio. No se corrió la batería completa.

## Next
Fusionar el PR.
