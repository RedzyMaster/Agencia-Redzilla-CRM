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
- [ ] Prueba: «Pagar» con monto proporcional → aviso firmado → cuenta activa hasta el día 6, 00:00 de Colombia.
- [ ] Prueba: un monto distinto queda `MISMATCH`, no activa, no avisa ni manda recibo, y el equipo lo ve con su motivo.
- [ ] Prueba: un segundo aviso del mismo pago (otro identificador) no activa dos veces.
- [ ] El pago se reconoce por referencia propia o por el código `LNK_` del enlace (la documentación de Bold se
      contradice sobre cuál devuelve); sigue exigiendo firma válida y monto exacto.
- [ ] Pantalla a 375 px y 1366 px: «Pagar» visible, vuelta a Redzy y aviso de valor distinto.
- [ ] Guía y sección «Bold en producción», sin secretos.
- [ ] Controles: lint, pruebas y compilación en `backend/` y `frontend/`.
- [ ] Aviso registrado en Bold y llaves en el servidor (persona responsable).
- [ ] Pago real de prueba desde un celular: cuenta activa hasta la fecha correcta, recibo y visible en «Empresas».

## Evidence

## Next
Escribir las pruebas de la API y verlas fallar antes del cambio de la referencia.
