---
author: RedzyMaster
branch: feat/s3-salida
status: in-progress
---
# S3 · Bold y pagos de punta a punta

## Intent
Dejar el cobro con Bold listo para vender: el aviso de pago registrado y probado, un pago real que activa la cuenta
hasta el día 6 a las 00:00 de Colombia, un monto distinto que queda anotado sin activar, y una guía sin secretos.

## Scope
- Dentro: pruebas del recorrido completo con monto proporcional, del monto distinto a la vista del equipo y del aviso
  repetido; reconocer el pago por nuestra referencia o por el código del enlace de Bold (`LNK_`); guía paso a paso y
  sección «Bold en producción» en `deploy/README.md`.
- Fuera: registrar el aviso en Bold, poner las llaves en el servidor y el pago real (los hace la persona responsable,
  guiada). Cobro recurrente con tarjeta guardada. Lo que muestra la pantalla «Suscripción» antes de pagar (P2).
  Sin migraciones.

## Checklist
- [x] Prueba: «Pagar» con monto proporcional → aviso firmado → cuenta activa hasta el día 6, 00:00 de Colombia.
- [x] Prueba: un monto distinto queda `MISMATCH`, no activa, no avisa ni manda recibo, y el equipo lo ve con su motivo.
- [x] Prueba: un segundo aviso del mismo pago (otro identificador) no activa dos veces.
- [x] El pago se reconoce por referencia propia o por el código `LNK_` del enlace (la documentación de Bold se
      contradice sobre cuál devuelve); sigue exigiendo firma válida y monto exacto.
- [x] Pantalla a 375 px y 1366 px: «Pagar» visible, vuelta a Redzy y aviso de valor distinto.
- [x] Guía y sección «Bold en producción», sin secretos.
- [x] Un pago ya aprobado no pasa a «valor distinto» por un aviso posterior (hallazgo de la revisión; aprobado por la persona responsable).
- [x] Controles: lint, pruebas y compilación en `backend/` y `frontend/`.
- [ ] Aviso registrado en Bold y llaves en el servidor (persona responsable).
- [ ] Pago real de prueba desde un celular: cuenta activa hasta la fecha correcta, recibo y visible en «Empresas».

## Evidence
- Rojo primero: sin el cambio, 2 pruebas de unidad y la de punta a punta del código `LNK_` fallan (`expected 'PENDING' to be 'APPROVED'`); con el cambio pasan.
- Backend tras integrar `desarrollo`: `oxlint` sin errores; `nest build` correcto; `vitest run` 3787 de 3788 (la que falló, `web-push.client.node.spec.ts`, es ajena y pasa sola); cobros de punta a punta (`billing-bold` y `cuenta-bloqueada`) 21 de 21 contra la base `redzy_e2e_s3`.
- Pantalla (Playwright, 375 px y 1366 px, API 4346 y web 3346): `suscripcion-cobro` y `control-de-cuentas` 44 de 46; las 8 pruebas nuevas pasan. Fallan 2 ajenas en 1366 px («precio y límites de cada plan»), intermitentes: sin cambios en archivos de pantalla.
- Web: `eslint` 0 errores; `tsc --noEmit` y `next build` correctos. Tras integrar `desarrollo`, las 8 pruebas nuevas de pantalla pasan otra vez; sigue fallando 1 ajena en 1366 px.
- Riesgo: `rsc risk` nivel 2 (cobros). Spec `specs/s3-bold-pagos.md` pasa `rsc spec gate`.
- Revisión (3 lentes: corrección, seguridad, pruebas): sin bloqueos. Aplicado: casos negativos del código de enlace (comodines, final de texto, largo), aceptados (minúsculas, 6 y 60), y el rechazo que llega con código de enlace.
- Hallazgo de la revisión corregido con aprobación de la persona responsable: un pago ya aprobado no pasa a «Valor distinto» por un aviso posterior. Rojo primero (2 de unidad y 1 de punta a punta fallan); después cobros 56 de 56 en unidad y 21 de 21 de punta a punta, lint y compilación correctos.
- Capturas: `s3-capturas/` (pagar, pago recibido, valor distinto y Empresas, a 375 px y 1366 px).
- Batería completa de Playwright: no ejecutada (tarda horas); solo las dos pantallas de cobro.
- Aviso en Bold, llaves y pago real: pendientes de la persona responsable.

## Next
Guiar a la persona responsable: llaves en Dokploy, aviso en Bold y pago real desde un celular. Después, PR a `desarrollo`.
