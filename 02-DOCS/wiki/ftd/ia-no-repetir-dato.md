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
- [ ] Prueba que falla: el correo quitado a mano y la ciudad deshecha vuelven a aparecer.
- [ ] No repetir un dato que ya tiene nota de Redzy en ese contacto.
- [ ] Pruebas, lint y compilación desde cero en verde.
- [ ] Revisión según `rsc risk`.

## Evidencia

## Siguiente paso
Escribir la prueba.
