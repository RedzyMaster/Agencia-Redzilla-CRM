---
author: RedzyIAjuanpablo
branch: feat/s9-salida
status: in-progress
---
# S9 · Informes de Redzy y «Conocer a Redzy»

## Intent
Cerrar un pendiente de la salida a vender de la etapa 01: «Tareas hechas por Redzy» salía sin cifra y «Conocer a Redzy»
se marcaba con solo abrir la pantalla de IA.

## Scope
Entra (decidido por la persona responsable el 2026-12-22):
- Se cuentan las acciones de `RedzyAction` de la cuenta, creadas dentro del periodo, sin las deshechas. Una orden = una tarea.
- «Conocer a Redzy» solo se marca si el tour se termina («Terminar»); saltarlo no cuenta. Basta con que lo termine un
  propietario o administrador activo de la cuenta. El botón «Conocer» abre el tour.

No entra: cambiar el diseño de Informes, migraciones. Quien ya había saltado el tour antes de este cambio sigue
contando como visto (antes no se guardaba la diferencia).

## Checklist
- [x] Informes cuenta las acciones por cuenta y periodo, también con cero. Prueba: Vitest y e2e de API.
- [x] El paso se marca solo al terminar el tour. Prueba: Vitest, e2e de API y Playwright.
- [x] «Conocer» abre el tour. Prueba: Playwright.
- [x] Se ve completo a 375 px y 1366 px. Prueba: Playwright y capturas.
- [ ] Controles de la constitución limpios: hay fallos que ya estaban en `desarrollo` (ver Evidence) y la suite completa de pantalla no se corrió.

## Evidence
- Pruebas nuevas vistas fallar antes del arreglo (3 de 14 en la API) y pasar después.
- Backend: `lint` sin errores, `build` limpio. `test`: 3716 de 3717; la que falló (`import-reader`, mide velocidad) pasa sola (110 de 110).
- API e2e: 7 fallos en cobro, difusiones, plantillas y cuenta bloqueada; los mismos 7 salen en `desarrollo` sin este cambio.
- Web: `lint` sin errores, `build` y tipos limpios.
- Pantalla, 375 y 1366 px: `tour-redzy`, `primeros-pasos`, `informes-basicos`: 70 pruebas sin fallos.
- Pantalla, seis anchos (tour, pasos, informes, inicio, barras, bienvenida, recorrido, ayuda, redzy): 970 pasan, 5 fallan,
  159 saltadas. Tres pasan al repetir (dos entradas por correo y un redondeo de 43,99999 px). El chat de la Bandeja a 375 px
  falla igual en `desarrollo`. El panel de Redzy es inestable (mide mientras sube): 7 de 10 fallos en `desarrollo`.
- La suite completa (8928 pruebas) no se corrió.
- `rsc risk`: nivel 1. Repaso del diff hecho por el mismo agente, sin revisor aparte.

## Next
Revisar y fusionar el pull request (lo hace la persona responsable).
