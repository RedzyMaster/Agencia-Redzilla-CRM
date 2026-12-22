---
author: RedzyIAjuanpablo
branch: feat/s6-salida
status: in-progress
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
- [ ] La API envía las cabeceras — Vitest `security-headers.spec.ts` y Playwright `cabeceras-seguridad.spec.ts`.
- [ ] La web envía las cabeceras — Playwright `cabeceras-seguridad.spec.ts`.
- [ ] CSP observada en modo solo reporte antes de activarla.
- [ ] Con la CSP activa las pantallas principales cargan sin bloqueos, en computador y en celular (375 px).
- [ ] `deploy/README.md` dice qué cabeceras hay y por qué.
- [ ] Controles de la constitución.
- [ ] Comprobación en producción con una herramienta de cabeceras (persona responsable).

## Evidencia

## Siguiente
Implementar en la API y en la web.
