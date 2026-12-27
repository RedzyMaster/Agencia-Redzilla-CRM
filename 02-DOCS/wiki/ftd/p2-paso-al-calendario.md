---
author: RedzyMaster
branch: feat/p2-cobro-calendario
status: ready-for-pr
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
- [x] Regla de la fecha nueva por cuenta — Vitest `paso-al-calendario.spec.ts`.
- [x] Mostrar, aplicar con código y revertir contra una base real de pruebas — Vitest e2e `paso-al-calendario.e2e-spec.ts` en `redzy_e2e_p2`.
- [x] El cambio se ve en la auditoría del equipo con su etiqueta — Vitest `admin-audit.service.spec.ts`.
- [x] Comando `pnpm cobro:calendario` corrido de punta a punta en `redzy_e2e_p2`.
- [x] Guía para correrlo y para volver atrás — `deploy/README.md`, sección «Pasar las cuentas existentes al cobro por calendario (P2)».
- [x] Controles de la constitución del backend: lint y compilación limpios; pruebas con una intermitencia ajena (ver Evidencia). Los del frontend no se ejecutaron: el cambio no toca el frontend.
- [ ] La persona responsable corre el paso 1 en producción, aprueba la tabla y corre el paso 2 (no lo hace el agente).

## Evidencia
- Regla: `paso-al-calendario.spec.ts` y `cobro-calendario.spec.ts`, 48 pruebas pasan. Incluye un barrido de fechas cada 7 horas durante 14 meses (de pago, en prueba e internas): ninguna queda con menos plazo ni bloqueada.
- Etiqueta de auditoría: la prueba falló primero (`etiqueta: "account.plan_due_calendar"`, `detalle: null`) y pasa con el cambio.
- Ciclo contra `redzy_e2e_p2` (Postgres local, puerto 5433; Redis `localhost:6380/5`): 8 pruebas pasan.
- Comando en `redzy_e2e_p2` con 10 cuentas de ejemplo: la tabla mostró 3 que se alargan (14 ene 15:30 → 6 feb 00:00; 20 nov 2027 → 6 dic 2027; 28 dic → 6 ene) y 7 que no cambian; código equivocado y sin código salen con error y sin escribir; aplicar dejó 3 anotaciones `account.plan_due_calendar` (PLATFORM) con fecha anterior y nueva; revertir devolvió 2 y no tocó la que «pagó» después; revertir otra vez devolvió 0.
- `rsc risk`: nivel 1. Un revisor con contexto fresco (lente de corrección): sin bloqueantes. Atendido: la transacción tiene 10 minutos (con 1000 cuentas revertir fallaba a los 5 s por defecto); pruebas nuevas de «nada a medias» que matan dos mutantes (no comprobar la escritura; dar por devuelta sin comprobar), vistos fallar y restaurados; revertir avisa «quedaría bloqueada»; la prueba e2e solo corre en una base de pruebas.
- Conocido, a la vista de la persona responsable en el PR: un enlace de pago creado con la cuenta bloqueada, seguido de una activación a mano y luego del paso, puede quedar «a revisar» al pagarse (la fecha final es la misma). Caso estrecho; el equipo lo ve en los pagos de la cuenta.
- La lectura «pagada hasta el mes en que cae la fecha» (una fecha del 2 de enero pasa al 6 de febrero) es la de P1 y se explicó en el plan que la persona responsable aprobó el 2026-12-22.
- Controles (2026-12-22, ya con `origin/desarrollo` integrado): `oxlint` sin errores; `nest build` limpio; `vitest run` 3797 de 3801. Las 4 que fallaron son de `video-converter.spec.ts` y `web-push.client.node.spec.ts`, archivos que este cambio no toca, por tiempo agotado (5 s) con la máquina cargada: solas pasaron (video 20 de 20 tres veces seguidas; push 1 de 1).
- No ejecutado: `pnpm lint`, `pnpm build` y `pnpm test:e2e` del frontend (sin cambios de frontend ni pantalla); la batería e2e completa del backend (solo se corrió la de este cambio).

## Siguiente
Pasar los controles, abrir el PR con base `desarrollo` y esperar a que la persona responsable lo fusione y corra el comando.
