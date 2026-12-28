---
type: spec
title: Spec — X6 · El administrador solo en su dirección
description: Con el interruptor encendido, admin.<dominio> es la única puerta del administrador y la dirección de clientes deja de mostrarlo y de atenderlo.
tags: [sdd, spec, auth, admin, deploy]
timestamp: 2026-12-28T15:00:00Z
topic: sdd
slug: x6-admin-solo-en-su-direccion
status: clarified
branch: feat/x6-admin-aparte
---

# Spec — X6 · El administrador solo en su dirección

> Slug: `x6-admin-solo-en-su-direccion` · Status: clarified (la persona responsable aprobó el plan y eligió «con el interruptor» en la conversación del 2026-12-28, antes de programar) · Created: 2026-12-28
> Inherits: [constitution v1.3.0](../constitution.md) · Pieza 8 de «administrador aparte». Se apoya en [x3-admin-produccion](x3-admin-produccion.md) (la dirección ya enruta), X4 (entorno visual), [x5-entrar-soporte-acotado](x5-entrar-soporte-acotado.md) y X7 (segundo factor).

## Problem & why

`admin.<dominio>` ya existe y tiene su cookie, pero no es la única puerta: la dirección de clientes todavía muestra las pantallas `/admin/*`, su API todavía atiende el ingreso del administrador (`/api/admin-auth`) y acepta su sesión, y en `admin.<dominio>` la API todavía atiende el ingreso de clientes, el registro, los avisos de Meta y Bold y la API pública. El administrador no es todavía «otra plataforma».

## Cost of not building it

La cookie y la sesión del administrador se pueden crear y usar en la dirección de clientes: un fallo en la app de clientes alcanzaría la sesión del equipo. Y no se puede poner una protección de red solo a la dirección del administrador, porque la otra también lo sirve.

## The cheapest alternative

Reglas de Traefik que nieguen `/admin` y `/api/admin*` en el dominio principal. No basta: la web reenvía `/api/*` por dentro, no cubre una sesión de administrador usada en rutas de una cuenta y no se puede probar en local.

## Goals

- Con el interruptor encendido, el administrador (pantallas, ingreso, sesión y tiempo real) vive solo en `admin.<dominio>`.
- La dirección de clientes ni lo muestra ni lo atiende.
- `admin.<dominio>` no atiende lo que es solo de clientes.
- Un único interruptor, el que ya existe, y apagarlo devuelve todo a como estaba.

## Non-goals / out of scope

- Registro DNS, desplegar y encender el interruptor: los hace la persona responsable.
- Interruptor nuevo, variable nueva en Dokploy o migración: no hay.
- Restringir por red (lista de IP) la dirección del administrador.
- Cambiar el nombre o los atributos de la cookie `redzy_art`, o el CORS de la dirección de clientes.
- Las páginas legales públicas (`/privacidad`, `/terminos`): se ven igual en las dos direcciones.
- Rediseño del ingreso o de las pantallas del administrador.
- Una dirección de administrador que no empiece por `admin.` (la API solo reconoce ese nombre).

## Users & context

- **Operador de la plataforma**: entra por `admin.<dominio>` desde celular o computador.
- **Cliente y agencia**: nada cambia para ellos.

## What the user can do

- Entrar en `https://admin.<dominio>`: la portada lleva al administrador (al ingreso si no hay sesión).
- Encender `ADMIN_AUDIENCE_ENFORCED=true` en Dokploy para que el administrador viva solo ahí; apagarlo para volver atrás.
- Entrar a la cuenta de un cliente (sesión de soporte) desde `admin.<dominio>`, como hoy.

## What result they get

Referencia aprobada por la persona responsable en la conversación del 2026-12-28 (plan en cinco puntos, «con el interruptor»). Con el interruptor encendido:

| Petición | Dirección de clientes | `admin.<dominio>` |
|---|---|---|
| Pantallas `/admin` y `/admin/*` | 404 «Esta página no existe» | el administrador |
| Portada `/` | como hoy | va a `/admin/empresas` |
| `/api/admin-auth/*` y `/api/admin/*` | 404 | atiende |
| `/api/auth/*`, `/api/webhooks/*`, `/api/webchat/*`, `/api/v1/*`, `/api/dev/*` | atiende | 404 |
| Sesión del administrador (token `aud: admin`) en cualquier ruta | 403 | vale |
| Sesión de cliente en cualquier ruta | vale | 403 |
| Tiempo real con sesión del administrador | se rechaza | vale |

Con el interruptor apagado, todo responde como antes de este cambio.

Siempre, encendido o apagado: en `admin.<dominio>` la API no da permisos de CORS a ninguna otra dirección, y el tiempo real del administrador se conecta a su propia dirección.

## What it must respect

- X3: `ADMIN_AUDIENCE_ENFORCED` apagado es la vuelta atrás; la cookie `redzy_art` sigue con su nombre, su ruta `/api/admin-auth`, `httpOnly`, `sameSite` estricta y sin `Domain` (vale solo en la dirección que la entregó).
- X3 (producción): las reglas de Traefik del dominio principal y de `admin.<dominio>` no cambian.
- X5: la sesión de soporte sigue funcionando desde `admin.<dominio>` (pantallas de la cuenta, franja, solo lectura, tiempo real).
- X7: el segundo factor no cambia.
- Regla 3: textos en español. Regla 5: toca autenticación; aprobación humana antes de fusionar. Regla 10: sin valores reales en git.
- Reglas 13 y 14 y estándar de celular: 375 px y 1366 px, sin desplazamiento de lado, controles de 44 px.
- Decisión del 2026-12-21 (X3): una llave solo se renueva donde nació.

## How it proves it

- Vitest: reconocer la dirección (producción usa `Host`; fuera de producción vale `X-Forwarded-Host`, que es como llega desde `next dev`); el rodeo por la web en producción (`Host` interno y `X-Forwarded-Host` del administrador) no abre nada de clientes ni del administrador; la puerta por dirección sobre una app Express real (interruptor apagado y encendido, mayúsculas, barra final, ruta parecida); el CORS por dirección; el guardia (sesión y dirección cruzadas, apagado y encendido); el tiempo real; `docker-compose.prod.yml` entrega el interruptor a la web.
- Playwright a 375 y 1366 px con la API y la web con el interruptor encendido (`E2E_ADMIN_ENFORCED=true`): la tabla de arriba, la cookie solo en `admin.localhost`, el ingreso completo desde el celular, y la página «no existe». Capturas en `frontend/e2e/capturas/admin-direccion/`.
- Con el interruptor apagado: las pruebas del administrador que ya existían siguen pasando.
- `next build` + `next start` con la variable en `true` y en `false`, sin recompilar entre una y otra.

## Behaviour

- **Dirección del administrador:** el nombre (sin puerto, en minúsculas) empieza por `admin.`. La API lo lee de `Host`; fuera de producción acepta antes `X-Forwarded-Host`. La web lo lee de `Host`, como hoy.
- **Abrir y cerrar no se deciden igual.** Para *abrir* lo del administrador (su ingreso, sus rutas, su sesión) la petición tiene que haber llegado por su dirección según la regla de arriba. Para *cerrar* lo de clientes basta con que `Host` **o** `X-Forwarded-Host` nombren al administrador: en producción una petición puede dar un rodeo por la web (Traefik solo manda a la API lo que empieza exactamente por `/api`; `/API/...` va a la web, que la reenvía con otro `Host` y deja el original en `X-Forwarded-Host`).
- **Puerta por dirección (API, antes de cualquier ruta):** con el interruptor encendido responde 404 `{ statusCode: 404, message: "No existe", error: "Not Found" }` según la tabla. Los prefijos se comparan como lo hace Express (sin distinguir mayúsculas, por segmento).
- **Sesión y dirección (guardia):** con el interruptor encendido, un token `aud: admin` fuera de la dirección del administrador responde 403 «La sesión del administrador solo vale en su dirección»; un token de cliente en ella, 403 «Esta dirección es solo del administrador de la plataforma».
- **Tiempo real:** la misma regla al conectar. La web, en la dirección del administrador, conecta el socket a esa misma dirección (`admin.` delante del nombre de `NEXT_PUBLIC_SOCKET_URL`).
- **CORS:** en la dirección del administrador la API no añade cabeceras de CORS; en la de clientes, las de hoy.
- **Web:** `proxy.ts` lee `ADMIN_AUDIENCE_ENFORCED` al atender cada petición. Encendido: en clientes `/admin` y `/admin/*` se reescriben a una ruta que no existe; en el administrador `/` redirige a `/admin/empresas`. Apagado: decide como hoy.
- **Página «no existe»:** en español, con un botón «Ir al inicio». No nombra al administrador ni su dirección.
- **Despliegue:** `docker-compose.prod.yml` entrega `ADMIN_AUDIENCE_ENFORCED` también al contenedor de la web, con `false` por defecto.

## Acceptance criteria

1. Encendido, la dirección de clientes responde 404 en `/admin`, `/admin/*`, `/api/admin-auth/*` y `/api/admin/*`.
2. Encendido, `admin.<dominio>` responde 404 en `/api/auth/*`, `/api/webhooks/*`, `/api/webchat/*`, `/api/v1/*` y `/api/dev/*`.
3. Encendido, la sesión del administrador no vale en la dirección de clientes ni la de cliente en la del administrador (rutas y tiempo real).
4. La cookie `redzy_art` solo queda en la dirección del administrador, sin `Domain`.
5. En `admin.<dominio>` la API no da permisos de CORS; en la de clientes no cambia.
6. Encendido, `admin.<dominio>/` lleva al administrador y el ingreso completo funciona a 375 px y a 1366 px.
7. La sesión de soporte funciona desde `admin.<dominio>` con el tiempo real conectado a esa dirección.
8. Apagado, todo responde como antes; cambiar el interruptor no exige recompilar la web.
9. La página «no existe» cumple el estándar de celular a 375 px y a 1366 px.
10. `deploy/README.md` explica los pasos, la variable y la vuelta atrás.
11. Lint, build y pruebas pasan limpios.

## Assumptions

- El interruptor es `ADMIN_AUDIENCE_ENFORCED` (decidido el 2026-12-28).
- La dirección del administrador es siempre `admin.` delante del dominio (X3).
- Traefik entrega a la API el `Host` original; el navegador no puede falsificarlo.
- `/api/health` responde en las dos direcciones (lo usa el contenedor y la comprobación tras desplegar).

## Points to clarify

- Ninguno abierto.
