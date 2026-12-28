---
type: plan
title: Plan — X6 · El administrador solo en su dirección
description: Cómo se construye la puerta por dirección del administrador, en la API, la web y el despliegue.
tags: [sdd, plan, auth, admin, deploy]
timestamp: 2026-12-28T15:30:00Z
topic: sdd
slug: x6-admin-solo-en-su-direccion
status: approved
branch: feat/x6-admin-aparte
---

# Plan — X6 · El administrador solo en su dirección

> Spec: [x6-admin-solo-en-su-direccion](../specs/x6-admin-solo-en-su-direccion.md) · Aprobado en la conversación del 2026-12-28.

## Arquitectura

Una sola pregunta, «¿esta petición llegó por la dirección del administrador?», respondida en un único lugar por lado, y un único interruptor (`ADMIN_AUDIENCE_ENFORCED`) que la hace valer.

```text
navegador ─► Traefik ─┬─ Host(admin.<dominio>) ─┬─ /api, /socket.io ─► API  ─► puerta por dirección ─► guardia (sesión↔dirección) ─► ruta
                      │                         └─ resto ───────────► web  ─► proxy.ts (decidirRuta)
                      └─ Host(<dominio>) ───────┬─ /api, /socket.io ─► API  ─► (lo mismo)
                                                └─ resto ───────────► web  ─► proxy.ts
```

- **API** · `common/direccion-admin.ts`: `esHostAdmin`, `hostDeLaPeticion` (producción: `Host`; fuera: `X-Forwarded-Host` primero), `llegoPorElAdmin`, la puerta (`applyPuertaPorDireccion`, montada con `app.use(prefijos, …)` para que Express compare las rutas igual que al enrutar) y el CORS (`corsPorDireccion`).
- **Guardia** · `JwtAuthGuard` cruza audiencia y dirección tras verificar el token. `RealtimeGateway` hace lo mismo al conectar.
- **Web** · `lib/modo-admin.ts`: `decidirRuta(host, ruta, exclusivo)` y `origenAdmin`. `proxy.ts` lee el interruptor en cada petición. `lib/realtime/socket.ts` elige la dirección del socket. `app/not-found.tsx` en español.
- **Despliegue** · `docker-compose.prod.yml` entrega el interruptor a la web. Traefik no cambia.

## Contratos

- 404 de la puerta: `{ "statusCode": 404, "message": "No existe", "error": "Not Found" }`.
- 403 del guardia: «La sesión del administrador solo vale en su dirección» · «Esta dirección es solo del administrador de la plataforma».
- Solo del administrador: `/api/admin-auth`, `/api/admin`. Nunca en el administrador: `/api/auth`, `/api/webhooks`, `/api/webchat`, `/api/v1`, `/api/dev`.

## Estrategia de pruebas

Primero la prueba, y verla fallar. Vitest para la API (funciones puras y una app Express real con supertest). Playwright a 375 y 1366 px con el interruptor encendido en una pila propia (web 3338, API 4338, base `redzy_e2e_x6`, Redis `/3`), y las pruebas existentes del administrador con el interruptor apagado.

## Riesgos

| Riesgo | Cómo se cubre |
|---|---|
| Encender el interruptor sin que `admin.<dominio>` funcione deja a los operadores sin entrada | La guía pone el orden (primero comprobar la dirección) y la vuelta atrás es apagar |
| Saltarse la puerta con mayúsculas o rutas parecidas | Los prefijos los compara Express, no código propio; pruebas con variantes |
| Falsificar la dirección con `X-Forwarded-Host` | En producción solo se lee `Host` |
| El tiempo real del administrador pasa a su dirección | Traefik ya enruta `/socket.io` allí (X3); la guía pide comprobarlo |
| La web no lee el interruptor sin recompilar | Se comprueba con `next build` + `next start` en los dos valores |

## Vuelta atrás

`ADMIN_AUDIENCE_ENFORCED=false` (o quitarla) y volver a desplegar. Sin migración.

## Tareas

| # | Tarea | Criterio | Riesgo previsto | Comprobación | Depende |
|---|---|---|---|---|---|
| T1 | API: reconocer la dirección, puerta por dirección y CORS | 1, 2, 5 | 2 | `vitest run src/common/direccion-admin.spec.ts` | — |
| T2 | API: el guardia cruza sesión y dirección | 3 | 2 | `vitest run src/common/guards/jwt-auth.guard.direccion.spec.ts` | T1 |
| T3 | API: el tiempo real cruza sesión y dirección | 3, 7 | 2 | `vitest run src/infrastructure/realtime` | T1 |
| T4 | Web: `decidirRuta` con el interruptor, `proxy.ts`, página «no existe» | 1, 6, 8, 9 | 1 | Playwright `admin-direccion.spec.ts` | — |
| T5 | Web: el socket del administrador en su dirección | 7 | 1 | Playwright `admin-direccion.spec.ts` | T3 |
| T6 | Despliegue: compose, ejemplo de variables y guía | 8, 10 | 1 | `vitest run src/config/compose.admin.spec.ts` | — |
| T7 | Pruebas de pantalla a 375 y 1366 px, encendido y apagado; capturas | 1–9 | 1 | Playwright en la pila propia | T1–T6 |
| T8 | Controles, verificación y decisión anotada | 11 | 0 | lint, pruebas y build de `backend/` y `frontend/` | T1–T7 |
