---
author: RedzyIAjuanpablo
branch: feat/j5-basico
status: in-progress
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
- [ ] Avisos de todas las cuentas, con su nombre y enlace propio — Vitest `push.service.spec.ts`.
- [ ] Cambio de cuenta en celular y computador — Playwright `cambiar-de-cuenta.spec.ts`.
- [ ] Nombre de la cuenta siempre visible en celular (también en chat y bloqueada) — Playwright.
- [ ] Al cambiar no queda nada de la anterior (panel de Redzy, listas) — Playwright.
- [ ] Aviso o enlace de otra cuenta: la abre o lo dice claro — Playwright.
- [ ] Controles de la constitución y capturas a 375 y 1366 px.

## Evidencia

## Siguiente
Programar la parte de la web.
