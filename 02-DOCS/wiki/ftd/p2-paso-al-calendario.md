---
author: RedzyMaster
branch: feat/p2-cobro-calendario
status: in-progress
---

# P2 · Pasar las cuentas existentes al calendario

## Intención
Las cuentas que ya existen tienen fechas de corte del sistema anterior (30 días desde el pago). Se les escribe la fecha de corte por calendario (día 6 a las 00:00 de Colombia) sin acortarle el plazo a nadie, con una tabla previa que aprueba la persona responsable, registro de cada cambio y forma de volver atrás.

## Alcance
- Dentro: la regla que decide la fecha nueva de cada cuenta, un comando con tres pasos (mostrar, aplicar, revertir), la anotación en la auditoría del equipo y la guía para correrlo.
- Fuera: pantallas, avisos por WhatsApp, cambios a `planVencido`, cambios a la estructura de la base (no hay migración de Prisma: las fechas anteriores quedan en la auditoría, que ya existe).
- No se corre contra la base `redzy` de la persona ni en producción: la aplicación real la hace la persona responsable.

## Decisiones
- La fecha nueva es la mayor entre la actual y la del calendario. La del calendario se lee igual que P1 al cobrar: una fecha del sistema anterior cuenta como pagada hasta el mes en que cae, así que el corte pasa al día 6 del mes siguiente.
- Cuentas sin fecha: no se tocan (ponerles fecha sería acortarles el plazo); salen marcadas en la tabla. Aprobado por la persona responsable el 2026-12-22.
- Cuentas internas del equipo: no se tocan y salen marcadas. Aprobado el 2026-12-22.
- Cuentas en prueba: conservan sus 5 días. Cuentas ya vencidas: no se tocan (ya estaban bloqueadas; al pagar entran como primer pago).
- «Aplicar» pide el código que da «mostrar»: si una cuenta cambió entre los dos pasos, se niega. Todo se escribe en una sola transacción.
- «Revertir» solo devuelve la fecha a la cuenta que sigue con la fecha que este cambio le puso: si pagó después, no se le quita lo pagado.

## Lista
- [ ] Regla de la fecha nueva por cuenta — Vitest `paso-al-calendario.spec.ts`.
- [ ] Mostrar, aplicar con código y revertir contra una base real de pruebas — Vitest e2e `paso-al-calendario.e2e-spec.ts` en `redzy_e2e_p2`.
- [ ] El cambio se ve en la auditoría del equipo con su etiqueta — Vitest.
- [ ] Comando `pnpm cobro:calendario` corrido de punta a punta en `redzy_e2e_p2`.
- [ ] Guía para correrlo y para volver atrás — `deploy/README.md`.
- [ ] Controles de la constitución: lint, pruebas y compilación del backend.

## Evidencia

## Siguiente
Escribir las pruebas de la regla y verlas fallar.
