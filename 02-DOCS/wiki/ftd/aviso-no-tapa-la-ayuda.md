---
author: RedzyIAjuanpablo
branch: fix/aviso-no-tapa-la-ayuda
status: in-progress
---
# Los avisos no tapan los botones de ayuda

## Intent
Con un chat abierto, el aviso y los botones flotantes de ayuda subían por encima de la caja y quedaban en la misma esquina: el aviso tapaba dos botones.

## Scope
Dentro: con los botones a la vista (768 px en adelante), el aviso sale a su izquierda (`globals.css`, `lib/caja-de-escribir.ts`).
Fuera: celular (no hay botones flotantes).

## Checklist
- [x] Prueba nueva en rojo antes del cambio (1366, 1024 y 1440).
- [x] `aviso-no-tapa-la-caja.spec.ts` en los seis anchos: 21 pasan, 3 se saltan (celular).

## Evidence
- Corrido contra la compilación de producción: `next dev` seguía sirviendo la hoja de estilos vieja de su memoria temporal.
- Frontend: lint sin errores, `tsc` limpio y build limpio. Backend sin cambios.
- `compositor`, `nota-de-voz` y `adjuntar-archivo` (1366, 1024 y 390): 101 pasan, 10 se saltan.
- No se corrió la suite completa de Playwright.

## Next
Revisar y mezclar la PR hacia `desarrollo`.
