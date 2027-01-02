---
author: RedzyMaster
branch: fix/filtros-bandeja
status: in-progress
---

# Filtros de la bandeja: una sola marca

## Intención
En la columna de filtros, «Favoritos», «Archivadas», «Bloqueados» y las de «Asignación» deben quedar en rojo al elegirlas.

## Alcance
«Todas», las vistas, «Favoritos», «Archivadas» y «Bloqueados» son una sola elección (como ya lo son las píldoras de arriba).
Asesores, equipos, etiquetas, etapas y canales siguen pudiéndose combinar. Solo pantalla; el servidor no cambia.

## Lista
- [ ] La prueba `frontend/e2e/filtros-una-sola-marca.spec.ts` falla antes del arreglo y pasa después.
- [ ] Tipos y lint del frontend limpios.
- [ ] Las pruebas de filtros que ya existían siguen igual o mejor que en `desarrollo`.
- [ ] Comprobado en pantalla.

## Evidencia

## Siguiente
Ver fallar la prueba y arreglar.
