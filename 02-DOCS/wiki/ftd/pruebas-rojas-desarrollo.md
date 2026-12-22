---
author: RedzyMaster
branch: claude/zealous-blackwell-86b7d6
status: in-progress
---
# Pruebas que ya fallaban en `desarrollo`

## Intent
Dejar en verde las pruebas que fallaban en `desarrollo` sin ningún cambio encima (vistas el 2026-12-22).

## Scope
Dentro: las 7 de la API, `redzy.spec.ts:39`, `recorrido-celular.spec.ts:121` y las zonas de toque del chat
en celular (autorizado por la persona responsable, sin cambio visual y sin fusionar).

Fuera: otras pruebas de pantalla que fallan y no estaban en la lista; el diseño del encabezado del chat.

## Causas
- Cobro Bold: la prueba esperaba «un mes»; el cobro es por calendario desde P1.
- M22: fecha fija del 7 de diciembre de 2026; pasada esa fecha el ritmo de envío esperaba la diferencia.
- Cambio de cargo y B21: topes del plan Básico (A5), posteriores a las pruebas.
- Cuenta bloqueada: entrar como operador pide motivo (G3); pasaba o fallaba según lo que dejaran otras pruebas.
- Redzy: se medía el panel mientras subía.
- Chat en celular: la prueba podía medir la lista antes de abrir el chat, y el chat tenía botones de menos de 44 px.

## Checklist
- [x] API: las 7 pasan y el resto sigue igual — prueba: `pnpm test:e2e`
- [x] `redzy.spec.ts:39` estable — prueba: repetida en 375 y 390
- [x] Botones del chat con zona de toque de 44 px sin cambio visual — prueba: `recorrido-celular` y capturas
- [x] Nombre a 44 px y teléfono como texto en celular — prueba: `encabezado-del-chat` y `recorrido-celular`
- [ ] Lint, pruebas y build limpios en `backend/` y `frontend/`

## Evidence
Detalle en `../sdd/verifications/pruebas-rojas-desarrollo-2026-12-22.md`. Además se corrigió una prueba de `identity-lists`
que escogía al azar un chat abierto o resuelto. Capturas a 375 px en `pruebas-rojas-capturas/`.

## Next step
La persona responsable aprueba la spec `../sdd/specs/pruebas-rojas-desarrollo.md`; con eso se sube la rama y se abre la PR en borrador.
