---
author: RedzyIAjuanpablo
branch: feat/s6-salida
status: ready-for-pr
---

# S6 · Cabeceras de seguridad de la web

## Intención
La web y la API envían las cabeceras de seguridad sin romper registro, bandeja, pago con Bold ni administrador.

## Alcance
- Dentro: HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy y CSP en web (Next.js) y API (NestJS); prueba que lo vigila; `deploy/README.md`.
- Fuera: CSP con nonce (obligaría a generar cada página en cada visita), `preload` de HSTS, cambios en Traefik o Dokploy.

## Decisiones (2026-12-22, persona responsable)
- Las cabeceras se ponen en la aplicación, no en Traefik: se prueban en local y viven junto al código que usa videos, mapas y el asistente de Meta.

## Lista
- [x] La API envía las cabeceras — Vitest `security-headers.spec.ts` y Playwright `cabeceras-seguridad.spec.ts`.
- [x] La web envía las cabeceras — Playwright `cabeceras-seguridad.spec.ts`.
- [x] CSP observada en modo solo reporte antes de activarla.
- [x] Con la CSP activa las pantallas principales cargan sin bloqueos, en computador y en celular (375 px).
- [x] `deploy/README.md` dice qué cabeceras hay y por qué.
- [ ] Controles de la constitución.
- [ ] Comprobación en producción con una herramienta de cabeceras (persona responsable).

## Evidencia
- Detalle en `02-DOCS/wiki/sdd/verifications/s6-cabeceras-seguridad-2026-12-22.md`.
- Cabeceras: Vitest `security-headers.spec.ts` y Playwright `cabeceras-seguridad.spec.ts` (60 de 60 en los 6 anchos).
- Modo solo reporte: el único bloqueo fue `eval` de zod en ingreso y registro; se apagó su compilación (`zod-sin-eval.ts`).
- Capturas a 375 y 1366 px en `s6-capturas/`.
- Controles de la constitución: incompletos (no se corrió la tanda completa de pantalla; ver verificación).

## Siguiente
Aprobación humana y fusión del PR; Redeploy y comprobación en producción.
