---
author: RedzyIAjuanpablo
branch: fix/ayuda-flotante-adjunto
status: in-progress
---
# Los botones de ayuda no tapan la caja de escribir

## Intent
En computador, los tres botones flotantes (Soporte, Redzy, Tour) quedaban encima de «Enviar» y de «Quitar el archivo»: el clic no llegaba.

## Scope
Dentro: subir los botones por encima de la caja de escribir del chat, siguiendo su alto; aislar el borrador en `e2e/adjuntar-archivo.spec.ts`.
Fuera: cambiar el tamaño de los botones o su comportamiento en celular (allí no salen). Los botones siguen flotando sobre el lado derecho de los mensajes.

## Checklist
- [x] Reproducir a 1366 px: la prueba de adjuntar falla porque los botones interceptan el clic.
- [x] Botones encima de la caja, también con archivo pendiente y varias líneas: prueba nueva en rojo antes y en verde después.
- [x] `adjuntar-archivo.spec.ts` pasa en los seis anchos.
- [x] `x-caption`: es la prueba, no la app.

## Evidence
- Antes: en `escritorio-1366`, `<div data-testid="ayuda-flotante"> subtree intercepts pointer events`. La prueba nueva medía 114,5 px de invasión.
- Después: `adjuntar-archivo.spec.ts` en los seis anchos: 69 pasan, 3 se saltan (celular).
- `x-caption`: con un borrador «Mira esto» guardado en el servidor la prueba fallaba con `Mira%20esto`; sin él pasaba. La app muestra el borrador en la caja y lo envía como texto del archivo, que es lo previsto. La prueba ahora no lee ni guarda borradores.

## Next
Revisar y mezclar la PR hacia `desarrollo`.
