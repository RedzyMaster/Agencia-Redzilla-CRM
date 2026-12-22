---
author: RedzyMaster
branch: fix/redzy-responder
status: in-progress
---
# Responderle a Redzy

## Intent
Cuando Redzy contesta o pregunta algo, el panel quita la caja de escribir y solo deja «Cancelar». No hay cómo responderle.

## Scope
- Dentro: la caja y el micrófono siguen a la vista tras la respuesta; lo contestado se une a la frase anterior.
- Fuera: cambios en el servidor o en la IA, un chat con historial de mensajes. «Sí, hazlo» no cambia.

## Checklist
- [ ] Prueba de pantalla: Redzy pregunta y se le responde. Comprobado al verla fallar antes y pasar después.
- [ ] Panel con caja visible tras la respuesta. Comprobado con las pruebas de `redzy.spec.ts`.
- [ ] Controles: tipos, eslint, `rsc risk` y revisor si el nivel lo pide.

## Evidence

## Next
Escribir la prueba y verla fallar.
