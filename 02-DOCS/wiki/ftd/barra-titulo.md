---
author: RedzyMaster
branch: feat/barra-titulo
status: in-progress
---
# Título de la barra superior e imágenes guardadas

## Intent
El título de la barra se veía suelto y los Redzys tardan en aparecer.

## Scope
- Marca roja junto al título, que queda más grande (opción B que eligió la persona).
- `/redzy`, `/brand`, `/iconos`, `/fondos`: el navegador los guarda un día y los renueva por detrás (antes preguntaba en cada visita). Un logo cambiado puede tardar un día en verse.
- Fuera: la lentitud del computador y de otras cargas.

## Checklist
- [x] Barra B — captura a 1366 y `encabezados.spec.ts`.
- [x] Cabecera de las imágenes — `curl -I`.

## Evidence
- `encabezados.spec.ts` en 1366: 5 pasan. `eslint src/features/shell next.config.ts` y `next build` limpios.
- `/redzy/resumen/surf.webp` responde `public, max-age=86400, stale-while-revalidate=604800`; `/login` y `/sw.js` sin cambio.
- En vivo, antes: las imágenes respondían `public, max-age=0`.
- No se probó en celular (la barra no sale allí) ni en producción.

## Next
Abrir el PR.
