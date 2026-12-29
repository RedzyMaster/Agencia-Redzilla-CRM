# 2026-12-29 · J5 · Cambiar de cuenta para quien administra varias

- Hecho: cambio de cuenta también en el celular («Más»), nombre de la cuenta siempre visible, sin datos de la anterior, y avisos de todas las cuentas diciendo de cuál son.
- Aprendido: en `app-shell.tsx` dos hermanos no pueden usar la misma `key` por cuenta; el error de Next tapa «Más» y las pruebas de celular se agotan.
- Aprendido: la prueba de Facebook levanta su falso en el puerto 4404 por defecto; si la API usa ese puerto hay que dar `E2E_FACEBOOK_PORT`.
- Aprendido: las pruebas del segundo factor y del administrador ejecutan un script del backend y necesitan `DATABASE_URL` en la terminal de Playwright.
- Detalle: verificación en `wiki/sdd/verifications/j5-cambiar-de-cuenta-2026-12-29.md`; decisiones en `wiki/sdd/decisions.md`.
