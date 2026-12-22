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
- [ ] Informes cuenta las acciones por cuenta y periodo, también con cero. Prueba: Vitest y e2e de API.
- [ ] El paso se marca solo al terminar el tour. Prueba: Vitest, e2e de API y Playwright.
- [ ] «Conocer» abre el tour. Prueba: Playwright.
- [ ] Se ve completo a 375 px y 1366 px. Prueba: Playwright y capturas.
- [ ] Controles de la constitución limpios.

## Evidence

## Next
Escribir las pruebas que fallen.
