---
author: RedzyIAjuanpablo
branch: feat/s1-salida
status: ready-for-pr
---

# S1 · Rama de despliegue, variables y salud del servidor

## Intención
Cerrar un pendiente de la lista de salida de la etapa 01: una sola explicación de qué rama es producción, una lista de variables (cuáles exigen recompilar) y un `/api/health` que de verdad diga si el servidor está sano.

## Alcance
- Dentro: `CLAUDE.md`, `README.md`, `docs/plan-desarrollo.md`, regla 5 de la constitución (v1.3.0), `decisions.md`, `deploy/README.md`, `/api/health` (base y Redis).
- Fuera: tocar variables reales del servidor (las pone la persona responsable en Dokploy), pantallas (no hay), migraciones (no hay).

## Decisiones (persona responsable, 2026-12-21)
- `desarrollo` es producción: Dokploy despliega esa rama. `main` no se despliega.
- `NEXT_PUBLIC_SOPORTE_WHATSAPP` y `NEXT_PUBLIC_LLAMADA_URL` ya están puestas en Dokploy.

## Lista
- [x] Una sola explicación de la rama de producción, en `deploy/README.md`; el resto apunta ahí — revisión de los 6 archivos.
- [x] Lista de variables de compilación y de ejecución en `deploy/README.md`.
- [x] `/api/health` revisa la base y Redis, responde 503 con el estado de cada parte y no filtra el motivo — Vitest `health.controller.spec.ts` (5).
- [x] Controles de la constitución — ver Evidencia.
- [ ] Persona responsable: tras el despliegue, abrir `/api/health` en producción y confirmar `db: ok` y `redis: ok`.

## Evidencia
- Backend con secretos de prueba: `pnpm lint` sin errores (solo avisos que ya existían), `pnpm test` 323 archivos / 3683 pruebas, `pnpm build`. Sin secretos de prueba fallan 44 pruebas por «Configuración inválida»: es el entorno, no el código.
- Frontend: `pnpm lint` 0 errores (5 avisos de `<img>` ya existentes) y `pnpm build` correcto. No se tocó.
- `tsc --noEmit` suelto muestra 77 errores, todos en archivos `*.spec.ts` y `test/` ajenos; ninguno en archivos de producción ni en los míos. No es un control de la constitución.
- Cliente de Redis probado a mano: 29 ms con Redis vivo; falla en 3 ms con el puerto cerrado.
- Celular: no hay pantalla en esta tarea; el estándar de 375/1366 px no aplica.

## Próximo paso
PR a `desarrollo`. Al fusionarlo, Redeploy y abrir `/api/health`.
