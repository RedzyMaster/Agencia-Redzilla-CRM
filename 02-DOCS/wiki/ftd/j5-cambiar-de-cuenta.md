---
author: RedzyIAjuanpablo
branch: feat/j5-basico
status: in-review
---

# J5 · Cambiar de cuenta para quien administra varias

## Intención
Quien tiene dos o más cuentas cambia entre ellas en computador y en celular, sabe siempre en cuál está y nunca ve datos mezclados.

## Alcance
Decidido el 2026-12-29 por la persona responsable:
- Solo cambiar entre cuentas que ya existen; sin «Agregar otro negocio».
- En celular el cambio va arriba, dentro de «Más».
- Cada cuenta paga su propio plan, sin descuentos.
- Los avisos al celular llegan de todas las cuentas y dicen muy claro de cuál son.

Fuera: cobro, registro, entrada del equipo de Redzy (sigue pidiendo motivo).

## Lista
- [x] Avisos de todas las cuentas, con su nombre y enlace propio — Vitest `push.service.spec.ts`.
- [x] Cambio de cuenta en celular y computador — Playwright `cambiar-de-cuenta.spec.ts`.
- [x] Nombre de la cuenta siempre visible en celular (también en chat y bloqueada) — Playwright.
- [x] Al cambiar no queda nada de la anterior (panel de Redzy, listas) — Playwright.
- [x] Aviso o enlace de otra cuenta: la abre o lo dice claro — Playwright.
- [x] Controles de la constitución y capturas a 375 y 1366 px.

## Evidencia
Ver `wiki/sdd/verifications/j5-cambiar-de-cuenta-2026-12-29.md`. Capturas en `j5-capturas/`. Los controles corrieron; quedan 16 fallas que ya están en `desarrollo`.

## Siguiente
Revisar y fusionar el PR. Falta probar un aviso real en un teléfono.
