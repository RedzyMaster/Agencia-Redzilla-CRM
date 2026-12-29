---
author: RedzyMaster
branch: feat/a1-resumen
status: done
---
# A1 · Resumen útil del plan Básico

## Intent
El Resumen del Básico debe servir para actuar hoy. Diseño: `../sdd/specs/a1-resumen.md`, aprobado con las poses el 2026-12-29.

## Scope
Dentro: nueva pantalla del Resumen para cuentas Básico, `GET /analytics/resumen`, diez poses nuevas.
Fuera: el Resumen de los planes superiores (queda igual), Informes, la gráfica diaria de Informes (agrupa con la zona horaria al revés: se anota, no se toca).

## Decisiones
- «Tardas en contestar» es la mediana entre que el cliente escribe y la primera respuesta (IA o persona), en cada turno. No es la «1.ª respuesta» de Informes y por eso lleva otro nombre.
- El mapa de horas mira 30 días; las cuatro cifras, 7.
- Franjas: mañana 6–11, mediodía 11–14, tarde 14–19, noche 19–6.
- Preguntas sin responder, última difusión y avisos salen de lo que la interfaz ya pide.

## Checklist
- [x] Servidor: cifras, por responder, compradores, horas y equipo — prueba e2e contra Postgres, con otra cuenta y asesor.
- [x] Pantalla del Básico, bloques 1 a 9 — Playwright a 375 px y 1366 px.
- [x] Planes superiores sin cambios — pruebas existentes.
- [x] Controles de la constitución (lint, test, build) y revisión.

## Evidence
Ver `../sdd/verifications/a1-resumen-2026-12-29.md`.

## Next
La persona responsable fusiona la PR.
