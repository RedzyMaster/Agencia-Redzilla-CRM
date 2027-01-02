---
author: RedzyMaster
branch: feat/encabezado-bloque
status: in-progress
---
# Encabezado en bloque oscuro

## Intent
El encabezado se veía soso. La persona eligió el bloque oscuro con Redzy, sin perder las frases de cada página.

## Scope
- Barra de arriba: fuera el número, el plan y el nombre de la cuenta; queda «Sección» (en Ajustes, «Configuración › Pestaña»).
- Todas las páginas menos la Bandeja: el título va dentro del bloque oscuro. Donde ya había un bloque, se unen (`EnEncabezado`).
- La Bandeja solo cambia en la barra. El celular conserva su franja con el nombre de la cuenta.

## Checklist
- [x] Barra sin número ni cuenta — `encabezados.spec.ts`.
- [x] Un solo bloque por página, con Redzy — `encabezados.spec.ts` en 1366 y 375.
- [x] Sin desplazamiento lateral y textos legibles — capturas revisadas.
- [x] Revisión de un revisor (tier 1): cinco hallazgos, corregidos.

## Evidence
- `tsc --noEmit` limpio; `eslint src` sin errores.
- `encabezados embudo inicio-cuenta-vacia cambiar-de-cuenta ajustes-equipo` en 1366 y 375: 190 pasan, 40 omitidas.
- `difusiones-lista plantillas-gestion filtros-canales-asesores listas-etiquetas menu-del-encabezado`: las 27 fallas son idénticas en `desarrollo` sin este cambio.
- Resto de la tanda de páginas tocadas: pasaron en la primera corrida. No se corrió la batería completa ni en los anchos 1440, 1024, 390 y 360.

## Next
Fusionar el PR y mirar las páginas en producción.
