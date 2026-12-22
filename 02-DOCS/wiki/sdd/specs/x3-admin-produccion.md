---
type: spec
title: Spec — X3 · La dirección del administrador en producción
description: Que admin.<dominio> y el interruptor de X3 existan de verdad en el servidor.
tags: [sdd, spec, auth, admin, deploy]
timestamp: 2026-12-22T16:00:00Z
topic: sdd
slug: x3-admin-produccion
status: clarified
branch: fix/x3-admin-produccion
---

# Spec — X3 · La dirección del administrador en producción

> Status: clarified (la persona responsable pidió hacer el paso a paso y aprobó la rama el 2026-12-22)
> Inherits: [constitution v1.3.0](../constitution.md) · Completa [x3-ingreso-admin-aparte](x3-ingreso-admin-aparte.md).

## Problem & why

El código de X3 está en `desarrollo`, pero `docker-compose.prod.yml` solo enruta el dominio principal y no entrega
`ADMIN_AUDIENCE_ENFORCED` a la API. En el servidor no se podía estrenar el ingreso ni encender el interruptor.

## Cost of not building it

El ingreso del administrador de X3 queda sin estrenar y la sesión de operador sigue mezclada con la de clientes.

## The cheapest alternative

Añadir el dominio desde la pestaña Domains de Dokploy. No sirve sola: el interruptor seguiría sin llegar a la API.

## Goals

- Que la dirección del administrador y su interruptor funcionen en el servidor.

## Users & context

Operadores de la plataforma; clientes y agencias no notan nada.

## Behaviour

- Una petición a `admin.<dominio>` llega a la misma web; `/api` y `/socket.io`, al backend.

## What the user can do

- Entrar como operador en `https://admin.<dominio>`.
- Encender y apagar `ADMIN_AUDIENCE_ENFORCED` desde Environment de Dokploy.

## What result they get

- Traefik lleva `admin.<dominio>` a la misma web y API, con certificado propio y redirección de http a https.
- El interruptor llega a la API; sin definir vale `false`.

## What it must respect

- El dominio principal no cambia: sus reglas quedan iguales y las nuevas son routers aparte.
- Con el interruptor apagado los operadores entran como antes (vuelta atrás).
- Autenticación: aprobación humana antes de fusionar. Sin llaves ni valores reales en git.

## How it proves it

- `backend/src/config/compose.admin.spec.ts` (falla sin las líneas, pasa con ellas) y `docker compose config`.
- Tras desplegar: `https://admin.<dominio>` muestra el ingreso del administrador y `/api/health` del dominio principal responde 200.

## Acceptance criteria

1. `admin.<dominio>` enruta web, `/api` y `/socket.io` con `letsencrypt`.
2. `http://admin.<dominio>` redirige a https.
3. La API recibe `ADMIN_AUDIENCE_ENFORCED` (por defecto `false`) y `ADMIN_LOGIN_PER_MINUTE` (por defecto 5).
4. Las reglas del dominio principal no cambian.
5. En `admin.<dominio>` las respuestas no llevan permisos de CORS: la app de clientes no puede leer la sesión del administrador.
6. Los enlaces para clientes (invitación de dueño, conectar WhatsApp) salen con la dirección de clientes aunque se creen desde `admin.`.

## Non-goals / out of scope

- Registro DNS, despliegue y encender el interruptor. Otros cambios de código de la aplicación (los de los enlaces salieron de la revisión).

## Assumptions

- El nombre es `admin.` delante de `DOMAIN`, así la web lo reconoce sin `NEXT_PUBLIC_ADMIN_HOST`.

## Points to clarify

- Ninguno.
