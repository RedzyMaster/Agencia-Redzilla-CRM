---
author: RedzyMaster
branch: fix/p3-pendientes
status: in-progress
---
# P3 · Pendientes menores de las pantallas de cobro

## Intent
Cerrar los detalles menores que quedaron anotados al fusionar P3 (PR 360), para que no queden cabos sueltos en las pantallas de cobro.
Especificación: [sdd/specs/p3-pendientes](../sdd/specs/p3-pendientes.md).

## Scope
Dentro: refresco del cobro al cambiar el día en Colombia; texto del recordatorio de la cuenta cortada; año en «ya estás al día»;
pruebas que faltaban (minuto exacto de la fecha de corte, comprobante «En revisión»); corrección del conteo en el registro de verificación del 2026-12-27.
Fuera: montos, fechas de corte, regla de bloqueo, fechas puestas a mano desde el panel (regla de P1), migraciones, ingreso.

## Checklist
- [x] El cobro se vuelve a pedir al cambiar el día en Colombia — prueba: Playwright «se actualiza solo al cambiar el día en Colombia…».
- [x] El recordatorio dice «tu WhatsApp» — prueba: Playwright «dice que se cortó por falta de pago… desconectar su WhatsApp».
- [x] «Ya estás al día» lleva el año a un año o más — prueba: Vitest «a un año o más de hoy el mes lleva su año…».
- [x] El minuto exacto de la fecha de corte queda con prueba — Vitest «solo cuenta como fecha de corte el día 6 a las 00:00 en punto…».
- [x] El comprobante «En revisión» no dice «activo hasta» — Playwright «un pago que Bold rechazó o que quedó en revisión…».
- [x] El registro de verificación del 2026-12-27 dice el número real de pruebas del grupo.

## Evidence
- Vitest `cobro-calendario.spec.ts`: 51/51 (2026-12-28).
- Web: `tsc --noEmit` y eslint sin errores.
- Playwright a 375 px y 1366 px, `cobro-explicado`, `cuenta-bloqueada`, `suscripcion-cobro`: 98 pasan (2026-12-28), contra la API 4345 y la base `redzy_e2e_p3`.
- Registro completo: [verificación 2026-12-28](../sdd/verifications/p3-pendientes-2026-12-28.md).

## Next
Abrir el PR con base `desarrollo`; lo fusiona la persona responsable.
