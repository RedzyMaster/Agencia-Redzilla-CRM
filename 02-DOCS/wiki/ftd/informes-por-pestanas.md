---
author: RedzyMaster
branch: feat/informes
status: in-progress
---
# Informes por pestañas, con filtros, seguimiento con IA y PDF

## Intent
Informes del Básico claro y específico: quién del equipo respondió más, filtros, y la IA operativa (ARM) diciendo a
quién seguir y qué problemas se repiten.

## Scope
Pestañas General, Respuestas, Clientes, Mensajes, Equipo, IA y Redzy, Seguimiento. Filtros (fechas, asesor, canal,
etiqueta, origen, país, tipo de cliente, estado) que aplican a todo y al PDF. Exportar PDF con diseño y CSV.
Pie del menú: «Plan Básico · Activo» con Redzy y el tema claro/oscuro abajo. Ocho poses nuevas en
`frontend/public/redzy/informes/`, una por bloque, sin repetir las del Resumen.
Referencias miradas sin cambiar nada: WhatChimp y Lucid Bot. Fuera: pipelines y ventas (no están en el Básico).
Probable tier 2 (migración e IA): pasar por `asdd` si `rsc risk` lo dice.

## Checklist
- [ ] Maqueta aprobada — `.rsc-tmp/informes/informes.html` (datos de ejemplo)
- [ ] Servidor: cifras y filtros
- [ ] Servidor: análisis de la IA por cuenta
- [ ] Pantalla y PDF iguales a la maqueta, lado a lado
- [ ] PR a `desarrollo`

## Next
La persona responsable aprueba la maqueta y decide cuándo analiza la IA los chats (gasta IA de cada cuenta).
