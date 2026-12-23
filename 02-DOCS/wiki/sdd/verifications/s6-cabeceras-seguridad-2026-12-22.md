---
type: verification
title: Verification — s6-cabeceras-seguridad — 2026-12-22
description: Evidencia de S6, cabeceras de seguridad en la web y la API.
tags: [sdd, verification]
timestamp: 2026-12-22T17:00:00Z
topic: sdd
slug: s6-cabeceras-seguridad
source_state: 55c3721f (clean)
---

# Verification — S6 cabeceras de seguridad — 2026-12-22

## Controles sobre el código con desarrollo integrado (55c3721f)
- Backend: lint 0 errores; build limpio; Vitest 3766 de 3767 (la que falló es una prueba de tiempos de import-reader bajo carga; sola: 110 de 110).
- Frontend: build limpio; lint 0 errores (5 avisos que ya existían).
- Playwright cabeceras-seguridad, 6 anchos: 60 pasan.
- Playwright registro, suscripcion-cobro, notas-y-registro, ingreso-admin a 1366 y 375: 55 pasan y 3 se omiten; las 2 restantes chocaron con el tope de 5 ingresos de administrador por minuto. ingreso-admin repetido con el tope subido en el entorno de pruebas: 28 pasan, 2 se omiten.

## Antes de integrar lo último de desarrollo
- 672 pruebas de pantalla de las zonas que la CSP puede afectar. Fallos propios, ya corregidos: llamadas (Permissions-Policy de la API apagaba el micrófono). Fallos de entorno, ya corregidos: ingreso con Google y Facebook (faltaban los proveedores falsos).
- Fallan igual sin las cabeceras (ya estaban): adjuntar-archivo (en 1366 el botón flotante de ayuda tapa «Quitar el archivo»), aviso-sin-envio:5, ingreso-google:220, auditoria-admin:183 (375).
- Backend test:e2e: 788 de 805. Los 17 fallos están en 7 archivos que no cargan main.ts ni las cabeceras; no se comparó contra desarrollo.

## Capas no ejecutadas
- **SUSTITUIDA** — pnpm test:e2e completo del frontend: se corrieron las zonas afectadas. No detecta fallos en las pantallas que no se corrieron. La tanda completa son unas 3000 pruebas.
- **HERRAMIENTA-AUSENTE** — backend test:e2e tras la última integración de desarrollo: no se repitió.
- **HERRAMIENTA-AUSENTE** — asistente real de Meta y videos reales: en local se comprueba que la CSP permite sus dominios, sin salir a internet.
- **HERRAMIENTA-AUSENTE** — revisión independiente: no se pidió; el cambio necesita aprobación humana.

## Rollback
`git revert -m 1 <commit de la fusión>` y Redeploy. Sin migraciones ni variables nuevas.

## Hallazgos descartados
- ninguno

## Verdict: FAIL (incompleto) — lo del cambio pasa; quedan sin cumplir las capas de arriba. Decide la persona responsable.
