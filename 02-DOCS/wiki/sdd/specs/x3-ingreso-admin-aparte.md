---
type: spec
title: Spec — X3 · Ingreso y sesión propios del administrador
description: QUÉ y POR QUÉ del ingreso, la cookie y el token propios del administrador de la plataforma, separados de la app de clientes.
tags: [sdd, spec, auth, admin]
timestamp: 2026-12-21T13:00:00Z
topic: sdd
slug: x3-ingreso-admin-aparte
status: clarified
branch: feat/x3-admin-aparte
---

# Spec — X3 · Ingreso y sesión propios del administrador

> Slug: `x3-ingreso-admin-aparte` · Status: clarified (el plan y la migración los aprobó la persona responsable en la conversación del 2026-12-21, antes de programar) · Created: 2026-12-21
> Inherits: [constitution v1.2.0](../constitution.md) · Pieza 3 de «administrador aparte» (X1 y X2 ya están fusionadas; X4 a X7 siguen).

## Problem & why

El administrador de la plataforma es hoy un usuario más de la app de clientes: mismo ingreso, misma cookie y mismo token, que solo lleva el id de la persona. Lo único que lo separa de un cliente es que el servidor revisa `isPlatformAdmin` en las rutas `/admin`. Los datos están a salvo, pero la sesión de quien más puede no está separada de la de los clientes.

## Cost of not building it

Una sesión de operador robada en la app de clientes abre todo el administrador, y una sesión de cliente y una de operador no pueden convivir en el mismo navegador sin mezclarse.

## The cheapest alternative

Solo cambiar el nombre de la cookie. No sirve: el token seguiría sin saber para quién se emitió y una llave de renovación del administrador se podría canjear en la app de clientes.

## Goals

- Ingreso solo para operadores, con cookie, token y límite de intentos propios.
- El token dice para quién es (audiencia «admin» o «cliente») y cada llave de renovación solo se renueva donde nació.
- Sesión de cliente y de administrador abiertas a la vez en el mismo navegador, sin mezclarse.
- Pantalla de ingreso del administrador con su propio aspecto, completa en 375 px con el teclado abierto.

## Non-goals / out of scope

- Rediseño de las pantallas internas de `/admin/*` (siguen con su aspecto actual, ahora bajo la sesión nueva).
- Segundo factor para operadores (última pieza del paquete).
- Aviso permanente «estás en la cuenta de otro», solo lectura por defecto y permiso de escritura en la sesión de soporte.
- Llaves, semilla del operador y los ingresos reales de los operadores: los hace la persona responsable.

## Users & context

- **Operador de la plataforma**: ingresa por `admin.<dominio>` desde celular o computador.
- **Cliente y agencia**: nada cambia para ellos; si intentan el ingreso del administrador reciben el mismo rechazo que con una clave mala.

## What the user can do

- El operador ingresa en `admin.<dominio>/login` con correo y contraseña y llega a «Empresas».
- Tener abiertas a la vez, en el mismo navegador, su sesión de administrador y una de cliente.

## What result they get

- Un token de administrador (`aud: "admin"`) y una cookie propia `redzy_art`, solo en `/api/admin-auth`, por 7 días.
- Sin «Crear cuenta», sin Google ni Facebook en esa pantalla.

## What it must respect

- Regla 5: autenticación y migración; aprobación humana antes de fusionar. Vuelta atrás con el interruptor `ADMIN_AUDIENCE_ENFORCED` (apagado por defecto: los operadores de hoy siguen entrando como antes).
- Regla 7: la sesión de soporte entra a una cuenta solo con el motivo anotado, como hasta ahora; el 403 de «no es operador» se mantiene siempre.
- Regla 13: 375 px y 1366 px, sin desplazamiento de lado, controles de al menos 44 px, botón principal visible con el teclado abierto.
- Un cliente con la clave buena en el ingreso del administrador recibe el mismo mensaje que con la mala.
- Migración con valor por defecto: las llaves existentes quedan como «cliente».

## How it proves it

- Vitest: el guard (sin sesión, cliente, operador con token de cliente, token sin audiencia, token de administrador en rutas de operador, de cuenta y de clientes, y con el interruptor apagado), el servicio (ingreso, renovación cruzada, operador degradado) y el límite de intentos.
- Playwright a 375 y 1366 px: la pantalla (sin registro ni redes, 44 px, sin scroll lateral, teclado abierto, teclados correctos), las tres barreras en la API y las dos sesiones a la vez en el mismo navegador.
- Regresión de las pruebas de administrador existentes con el interruptor apagado.

## Behaviour

- `POST /admin-auth/login`, `/refresh`, `/logout` y `GET /admin-auth/me`; la última solo la abre un token de administrador.
- Un token de administrador abre las rutas de operador, la suya propia y las de una cuenta (soporte); no abre las de la app de clientes. Si la persona deja de ser operador, el token deja de valer.
- Con el interruptor encendido, un token de cliente tampoco abre rutas de operador.
- La web decide por dirección (`admin.…`): `/login` muestra el ingreso del administrador, el registro y las invitaciones de clientes redirigen a él, y `/ingreso-admin` no existe en la dirección de clientes.

## Acceptance criteria

1. Un operador ingresa por su ingreso propio y queda con la cookie `redzy_art` y sin `redzy_rt`.
2. Un cliente no puede ingresar ahí (401, mismo mensaje, sin cookie).
3. El token de administrador no abre `/auth/me` ni se renueva en `/auth/refresh`; la llave de cliente tampoco se renueva en `/admin-auth/refresh`.
4. Sin sesión, las rutas de operador responden 401.
5. Con ambas sesiones abiertas en el mismo navegador no se mezclan, y cerrar una no cierra la otra.
6. El ingreso del administrador tiene su límite de intentos propio.
7. La pantalla cumple el estándar de celular a 375 px y a 1366 px.
8. Lint, build y pruebas pasan limpios.

## Assumptions

- Producción tendrá `admin.<dominio>` en DNS y Traefik antes de encender el interruptor.

## Points to clarify

- Cuándo se enciende `ADMIN_AUDIENCE_ENFORCED` en producción: lo decide la persona responsable.
