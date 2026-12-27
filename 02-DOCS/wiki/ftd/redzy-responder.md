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

## Reintento sin repetir (misma rama, por decisión de la persona)
- [x] Si de varias acciones falla una, «Sí, hazlo» solo intenta lo que faltó y se dice lo ya hecho. La prueba falló antes y pasa después.
- Evidence: `tsc` y `eslint` limpios. `redzy` y `redzy-deshacer` en 1440 y 360: 56 pasan, 2 fallaron en una corrida lenta y pasan al repetirlas. Tras el último ajuste, `redzy` en 1024 y 390: 40 pasan, 2 omitidas. Un revisor: limpio; corregido el refresco de pantallas tras fallo parcial.
- Límite: si el servidor hace la acción pero la respuesta se pierde, el reintento la repite. Evitarlo necesita cambios en el servidor.

## Controles antes de la PR (2026-12-22, sobre `desarrollo` en 6940c932)
- Backend: `oxlint` sin errores, `nest build` bien, `vitest run` 3805 pasan.
- Frontend: `eslint .` sin errores (5 avisos en archivos no tocados), `next build` bien.
- Playwright `redzy`, `redzy-deshacer`, `tour-redzy` en seis anchos sobre la compilación: 276 pasan, 12 omitidas por ancho.
- No ejecutado: la batería completa de Playwright (tarda horas); análisis de seguridad (sin cambios de servidor, datos ni permisos).

## Next
La persona revisa y fusiona la PR a `desarrollo`.
