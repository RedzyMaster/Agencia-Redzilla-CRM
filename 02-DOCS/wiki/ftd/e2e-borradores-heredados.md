---
author: RedzyIAjuanpablo
branch: fix/e2e-borradores-heredados
status: in-progress
---
# Las pruebas no heredan borradores

## Intent
`nota-de-voz.spec.ts` fallaba según qué prueba hubiera corrido antes: un borrador guardado en el servidor dejaba texto en la caja y el micrófono se ocultaba.

## Scope
Dentro: borrar los borradores antes de cada prueba (`e2e/fixtures.ts`); la prueba del envío rechazado cierra el aviso antes de reintentar.
Fuera: el lugar del aviso de error en la app y los botones de ayuda flotantes (PR 352).

## Checklist
- [x] Encontrar quién deja «borrador de respuesta»: es `compositor.spec.ts` (vacía la caja al final, pero la página se cierra antes de guardar), no `borrador.spec.ts`.
- [x] `borrador`, `compositor` y `nota-de-voz` seguidas pasan en 1366 y 1024 **con los cambios de la PR 352**.
- [x] Aviso tapando «Enviar la nota de voz»: es la app. La prueba lo cierra, como haría una persona.
- [ ] Mover el aviso para que no tape la caja de escribir (decisión de la persona responsable).

## Evidence
- Antes: tras `compositor.spec.ts` quedaba en la base el borrador «borrador de respuesta» y fallaban las de voz en los dos anchos.
- Con la PR 352 aplicada solo para probar: `borrador`, `compositor` y `nota-de-voz` en 1366 y 1024, 54 pasan.
- Sin la PR 352, a 1366 fallan 7 de voz porque `ayuda-flotante` intercepta el clic del micrófono; `ia-sugerir.spec.ts` falla 7 a 1024 por lo mismo, con y sin este cambio, y con la PR 352 pasan las 8.
- A 1024, sin cerrar el aviso, «si el servidor rechaza el envío…» falló 1 de 8; cerrándolo, 16 de 16 (1024 y 390).
- No se corrió la suite completa de Playwright. Backend sin cambios: lint sin errores y 3768 pruebas pasan. Frontend: lint sin errores y build limpio.

## Next
Mezclar la PR 352 y después esta.
