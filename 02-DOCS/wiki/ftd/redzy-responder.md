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
- La unión ocurre en la pantalla porque el servidor no guarda la conversación. Si no cabe en 600 letras se avisa; no se recorta.

## Checklist
- [x] Prueba de pantalla: Redzy pregunta y se le responde. Falló antes del arreglo (no había caja) y pasa después.
- [x] Panel con caja visible tras la respuesta. Ver Evidence.
- [x] Controles: tipos, eslint, `rsc risk` y revisor.

## Evidence
- `tsc --noEmit` y `eslint src/features/redzy`: sin errores.
- Playwright `redzy`, `redzy-deshacer` y `tour-redzy`, seis anchos: 269 pasan, 12 omitidas por ancho, 1 falló por medir 43,99998 px en una pestaña no tocada; repetida dos veces, pasa.
- `rsc risk`: nivel 1. Un revisor: cuatro detalles (recorte silencioso, arrastre tras bloqueo por rol, error de dictado oculto, «Cancelar» sin parar el dictado), corregidos.
- Sin prueba automática: el aviso de dictado y parar el dictado al cancelar.
- No ejecutado: `next build`, análisis de seguridad, pruebas del servidor (no cambió).

## Next
Guardar el cambio (commit) y abrir la PR a `desarrollo` cuando la persona lo pida.

Aparte, ya existía: si de varias acciones falla la segunda, «Sí, hazlo» vuelve a ejecutar la primera.
