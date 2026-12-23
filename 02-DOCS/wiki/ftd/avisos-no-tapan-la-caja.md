---
author: RedzyIAjuanpablo
branch: claude/elegant-franklin-b2b2e8
status: in-progress
---
# Los avisos no tapan la caja de escribir

## Intent
El aviso (abajo a la derecha) salía encima de la caja de escribir del chat y tapaba «Enviar» y «Enviar la nota de voz». Con el puntero encima no se cerraba solo.

## Scope
Dentro: con un chat abierto, los avisos se apoyan sobre la caja de escribir y siguen su alto (computador y celular). Sin chat salen donde siempre.
Fuera: los botones flotantes de ayuda (PR 352). La barra «Reenviar» del modo de selección queda como estaba.

## Checklist
- [x] Prueba nueva en rojo antes del cambio (1366 y 1024).
- [x] Aviso y botón no se solapan; el aviso vuelve abajo al salir del chat.

## Evidence
- `e2e/aviso-no-tapa-la-caja.spec.ts`: 6 de 6 fallaban antes; 18 de 18 pasan después (seis anchos). La prueba apaga los botones de ayuda, que todavía tapan en `desarrollo` (PR 352).
- Vecinas (adjuntar, voz, compositor, reenviar, soltar archivos; 1366, 1024 y 390) solo con este cambio: 25 fallas. Con los PR 352 y 354 aplicados encima (sin guardarlos) y quitando el paso que cierra el aviso en `nota-de-voz.spec.ts`: 204 pasan, 11 se saltan, 1 falló por «Response has been disposed» y sola pasa 3 de 3.
- Frontend: lint sin errores y build limpio. Backend (sin cambios): 3771 pruebas pasan.
- No se corrió la suite completa de Playwright.

## Next
Revisar y mezclar la PR hacia `desarrollo`. Con la PR 354 mezclada, el paso que cierra el aviso en `nota-de-voz.spec.ts` se puede quitar.
