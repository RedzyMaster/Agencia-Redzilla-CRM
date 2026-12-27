---
author: RedzyIAjuanpablo
branch: fix/pruebas-e2e-perfil-auditoria
status: ready-for-pr
---

# Pruebas de «Auditoría» en el menú y «contraseña desde el perfil»

## Intención
Que las dos pruebas vuelvan a pasar a 375 y 1366 px sin comprobar menos. La app estaba bien: las pruebas quedaron viejas.

## Alcance
- Dentro: `frontend/e2e/auditoria-admin.spec.ts`, `ingreso-google.spec.ts` y `fixtures.ts`.
- Fuera: cambios en la app.

## Causas
- El botón del celular se llama «Más secciones y perfil» (se renombró); la prueba usaba el nombre anterior.
- Al dueño sin WhatsApp se le pide al entrar (P4, posterior a la prueba): ahora la prueba toca «Ahora no».
- El cambio de términos (S8) añadió a la prueba un clic en una casilla que el Perfil no tiene.
- `fixtures.ts` limpiaba borradores del operador en una empresa a la que solo entra dando motivo (403) si la base estaba recién sembrada.

## Lista
- [x] Las dos pruebas pasan a 375 y 1366 px (prueba: 4 de 4).
- [x] Los archivos completos y `admin-celular` siguen pasando (45 pasan, 5 omitidas por ancho).
- [x] `pnpm lint` (0 errores, 5 avisos) y `pnpm build` en `frontend/`.

## Evidencia
Corrida del 2026-12-23 con base, Redis y puertos propios. No se corrió la suite Playwright completa ni los controles de `backend/` (no se tocó).

## Siguiente
Revisar y fusionar la PR en `desarrollo`.
