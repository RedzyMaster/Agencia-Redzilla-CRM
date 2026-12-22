---
author: RedzyMaster
branch: feat/s4-salida
status: ready-for-pr
---

# S4 · Correo que llegue y recibo por correo

## Intención
Los correos de Redzy salen del dominio de la empresa (Google Workspace con SPF, DKIM y DMARC) y llegan a la bandeja. Cuando Bold confirma un pago, el propietario de la cuenta recibe su recibo por correo, y se lee bien en el celular.

## Alcance
- Dentro: enviador del recibo (`ReceiptMailer`) conectado a `RECEIPT_SENDER`; `UsersService.propietarioDe`; `MailService.enviar` (espera al proveedor) y bloque «detalle»; plantilla de correo adaptada al celular; guía `deploy/correo.md` (SPF, DKIM, DMARC, pruebas); prueba de pantalla del correo.
- Fuera: poner los registros DNS y las variables del SMTP (los hace la persona responsable con la guía); cambiar de proveedor de correo; avisos de cobro por WhatsApp (P2 a P5). Sin migración: `receiptSentAt` ya existía.

## Decisiones
- Proveedor: Google Workspace por SMTP (decidido por la persona responsable el 2026-12-21).
- El recibo sale por correo además de verse en la app (decidido el 2026-12-21). Va al propietario activo de la cuenta.
- Si el correo falla (sin propietario, sin SMTP, proveedor caído), el pago sigue confirmado, el recibo no se marca como enviado y el comprobante queda en la pantalla «Suscripción».

## Lista
- [x] El recibo se envía solo al confirmar el pago, al propietario de esa cuenta — Vitest `receipt-mailer.spec.ts`, `users.service.propietario.spec.ts`; y a mano con un aviso firmado de Bold (API 4336): pago `APPROVED`, `receiptSentAt` lleno, correo escrito al propietario de prueba.
- [x] Trae valor en pesos, hasta cuándo cubre (día de Colombia), referencia y botón «Ver mis pagos» — `receipt-mailer.spec.ts`.
- [x] Si no sale, no se marca como enviado y no rompe la confirmación — `receipt-mailer.spec.ts` + `billing.service.spec.ts` (ya existente).
- [x] El correo se lee en celular: una columna, sin desplazamiento, botón ≥ 44 px (52 px) — `mail.service.spec.ts` y Playwright `correo-celular.spec.ts` (375 px y 1366 px).
- [x] Contraste AA: botón blanco sobre `#c81d23` (≈ 5,6:1), etiquetas `#5b5b66` sobre gris claro.
- [x] Guía de SPF, DKIM y DMARC y de comprobación de spam — `deploy/correo.md`.
- [ ] (La persona responsable) DNS y variables del SMTP puestos; correos de recuperación y recibo llegan a la bandeja y no a spam.

## Evidencia
- Backend: 325 archivos y 3698 pruebas pasan; lint y build limpios. La API arrancó con el módulo nuevo (la conexión de RECEIPT_SENDER y UsersModule funciona) y el aviso firmado de Bold produjo el recibo.
- Frontend: lint y build limpios; `correo-celular.spec.ts` pasa en 375 px y 1366 px.
- Capturas del recibo a 375 px y 1366 px: `02-DOCS/wiki/ftd/s4-capturas/`.

## Revisión del panel (correctitud, seguridad, pruebas)
Sin bloqueantes. Corregido tras el panel: el registro del fallo ya no copia el mensaje del proveedor (puede traer el correo); enviar y anotar `receiptSentAt` se separaron para no mentir en el registro; pruebas más estrictas (zona horaria con una fecha que distingue Colombia de UTC, anotación o no de `receiptSentAt`, 44 px en todo enlace, color y ajuste de línea).
Abierto para la persona responsable: el recibo dice «Cubre hasta 6 de enero» (igual que la pantalla «Suscripción»), mientras el aviso antes de pagar dice «hasta el 5». El corte es el día 6 a las 00:00; decidir qué día se muestra en ambos sitios.

## Siguiente
Abrir el PR hacia `desarrollo`. La persona responsable sigue `deploy/correo.md` en el servidor y confirma que llegan a la bandeja.
