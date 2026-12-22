---
author: RedzyMaster
branch: feat/s5-salida
status: in-progress
---
# S5 · IA de la plataforma: llave, tope y liberación

## Intent
Cerrar el pendiente de la lista de salida de la etapa 01 sobre la IA de arranque: el tope del Básico es 400, la
liberación de la IA es a mano (la decide el dueño) y el PRD lo dice así. Carril: FTD, cambio acotado sin migración.

## Scope
Dentro: respaldo `AI_PLATFORM_DAILY_CAP` a 400 (código y ejemplos), pruebas que fijan 400, textos del PRD (M10) y
bitácora de decisiones, prueba de pantalla que fija «tú decides cuándo» a 375 y 1366 px, pasos para la llave real.

Fuera: soltar la IA sola (decidido que no), migraciones, pantallas nuevas, poner la llave real (la pone la persona
responsable en el panel; nunca se escribe en el repositorio ni en el chat).

## Decisiones (2026-12-21, persona responsable)
- No hay llave real puesta hoy.
- Tope del Básico: 400 al día.
- La IA se suelta a mano; el PRD se corrige.

## Checklist
- [x] El respaldo es 400 y la migración siembra el Básico en 400 — `backend/src/config/env.spec.ts`
- [x] Los ejemplos de configuración y el compose de producción dicen 400 — misma prueba
- [x] PRD y bitácora dicen «a mano» — `etapa-01-prd.md`, `decisions.md`
- [x] La pantalla no promete «sola» y no se desplaza de lado — `frontend/e2e/ia-entrenamiento.spec.ts`
- [x] Controles de la constitución limpios (lint, pruebas, build)
- [ ] Llave real puesta y cuenta nueva probada — la hace la persona responsable

## Evidence
- Backend (2026-12-21): `pnpm lint` sin errores, `pnpm build` limpio, `vitest run` 322 archivos y 3682 pruebas en verde. Las 2 pruebas nuevas del respaldo fallaron antes del cambio (default 300, ejemplos en 300) y pasan después.
- Frontend: `pnpm lint` 0 errores, `pnpm build` limpio. Playwright (Edge instalado, API 4337, web 3337, base `redzy_e2e_s5`) sobre `ia-entrenamiento` e `ia-plataforma` a 1366 y 375 px: 41 pasan, 3 se saltan (son de otro ancho). No cambia ninguna pantalla; no se corrió la suite completa de las 6 medidas.

## Next
Correr los controles, abrir el PR a `desarrollo` y guiar a la persona responsable con la llave.
- Panel de nivel 2 (corrección, seguridad, pruebas): seguridad sin hallazgos. Corrección y pruebas hallaron dos defectos reales, ya corregidos: `docker-compose.prod.yml` inyectaba 300 al contenedor (ahora 400, con prueba que muere si vuelve a 300) y el PRD gráfico (`datos.mjs`, `generar.mjs`, `prd.html`) seguía diciendo «se suelta sola» (fuentes corregidas y página regenerada).
