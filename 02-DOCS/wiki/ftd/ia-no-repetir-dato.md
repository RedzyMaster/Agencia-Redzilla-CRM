---
type: feature
title: Redzy no repite un dato que ya anotó
topic: ftd
slug: ia-no-repetir-dato
branch: fix/ia-no-repetir-dato
timestamp: 2026-12-31T18:30:00Z
---

# Redzy no repite un dato que ya anotó

**Intención.** Si una persona quita de la ficha un correo, nombre o ciudad que anotó Redzy (a mano o con «Deshacer»), Redzy no lo vuelve a poner solo porque siga escrito en el chat.

**Alcance.** Solo la acción «anotar datos del cliente». Un valor distinto sí se anota. No cambia lo que una persona puede escribir en la ficha.

## Tareas
- [x] Prueba que falla: el correo quitado a mano y la ciudad deshecha vuelven a aparecer.
- [x] No repetir un dato que ya tiene nota de Redzy en ese contacto.
- [x] Pruebas, lint y compilación desde cero en verde.
- [x] Revisión según `rsc risk`.

## Evidencia
- Antes del arreglo la prueba nueva fallaba (la ciudad volvía a aparecer).
- Después: `test/ia-` 184 de 184, unitarias 5842 de 5842, lint y compilación correctos.
- `rsc risk`: 1 revisor; sin bloqueos.
- Límite: si se borra el chat que tiene la nota, Redzy olvida que ya lo anotó.

## Siguiente paso
PR hacia `desarrollo` y unión por la persona responsable.
