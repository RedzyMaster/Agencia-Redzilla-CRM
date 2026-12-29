---
type: spec
title: Spec — X5 · «Entrar» como sesión de soporte acotada
description: QUÉ y POR QUÉ de que el operador que entra a la cuenta de un cliente quede en solo lectura, con aviso permanente, permiso de escritura explícito y todo auditado.
tags: [sdd, spec, auth, admin, auditoria]
timestamp: 2026-12-22T15:00:00Z
topic: sdd
slug: x5-entrar-soporte-acotado
status: clarified
branch: feat/x5-admin-aparte
---

# Spec — X5 · «Entrar» como sesión de soporte acotada

> Slug: `x5-entrar-soporte-acotado` · Status: clarified (el plan lo aprobó la persona responsable en la conversación del 2026-12-22, antes de programar) · Created: 2026-12-22
> Inherits: [constitution v1.3.0](../constitution.md) · Pieza 5 de «administrador aparte» (X1, X2 y X3 ya están fusionadas).

## Problem & why

El operador que pulsa «Entrar» y anota el motivo queda como dueño de la cuenta del cliente durante 8 horas: puede enviar mensajes, borrar contactos o cambiar ajustes, y nada en pantalla le recuerda que está en la cuenta de otro.

## Cost of not building it

Un toque por descuido del equipo de Redzy cambia o borra datos de un cliente sin que quede dicho qué se tocó.

## The cheapest alternative

Solo poner el aviso en pantalla. No sirve: el servidor seguiría dejando escribir a quien se salte la web.

## Goals

- Entrar deja al operador en solo lectura: ve todo, no cambia nada.
- Escribir pide un permiso explícito con su propio motivo, dura poco y queda anotado.
- Cada escritura hecha con ese permiso queda anotada: quién, en qué cuenta, qué y cuándo.
- Un aviso permanente dice en qué cuenta está y trae el botón para salir.

## Non-goals / out of scope

- Que el cliente apruebe el permiso de escritura desde su cuenta (pieza posterior).
- Segundo factor de los operadores (última pieza del paquete).
- Rediseño de las pantallas de `/admin/*`.
- Mostrar al cliente, en su propia auditoría, las entradas del equipo (hoy solo las ve el equipo en G3).
- Migración: no hay cambio en la base de datos; el permiso y la salida son anotaciones de auditoría, como ya lo es el motivo de entrada.

## Users & context

- **Operador de la plataforma** que no es miembro de la cuenta: entra desde «Empresas» o el selector de cuenta, en celular o computador.
- **Cliente**: nada cambia para él. Un operador que sí es miembro de una cuenta (la suya) sigue igual.

## What the user can do

- Entrar a una cuenta con su motivo (como hoy) y verla completa en solo lectura.
- Pulsar «Permiso para escribir», anotar un motivo y escribir durante 30 minutos.
- Pulsar «Salir» para volver a «Empresas»; la entrada deja de valer en ese momento.

## What result they get

Referencia aprobada por la persona responsable en la conversación del 2026-12-22 (plan en seis puntos):

- Franja fija arriba: «Estás en la cuenta de «Nombre»» · «Solo lectura» (o «Puedes escribir hasta las h:mm»), con los botones «Permiso para escribir» y «Salir».
- Sin permiso, toda acción que cambie datos responde 403 con el código `SOPORTE_SOLO_LECTURA` y el mensaje «Estás en solo lectura. Pide permiso para escribir.».
- Con permiso, la acción pasa y aparece en la auditoría del administrador como «Escribió en la empresa (soporte)» con el método y la ruta.

## What it must respect

- G3: el motivo de entrada sigue siendo obligatorio y lo exige el servidor; la entrada vale `VIGENCIA_DE_ENTRADA_MS` (8 horas), sin cambio.
- Regla 5: toca permisos y auditoría; necesita aprobación humana antes de fusionar.
- Regla 7: quien no es operador ni miembro sigue sin entrar; el permiso de una cuenta no vale para otra ni el de un operador para otro.
- Regla 13 y estándar de celular: 375 px y 1366 px, sin desplazamiento de lado, controles de 44 px, la franja no tapa la barra de escribir ni la barra inferior, la ventana del permiso sube desde abajo.
- X3: vale igual con el token de administrador y con el de cliente de un operador (interruptor apagado).
- La cuenta bloqueada por falta de pago no bloquea al operador (A4), como hoy.

## How it proves it

- Vitest: la sesión de soporte (vigente, caducada, salida, permiso vigente, permiso caducado, permiso anterior a una entrada nueva, otra cuenta, otro operador); el guardia (lectura pasa, escritura sin permiso da 403 con el código, escritura con permiso pasa y se anota, ruta marcada como lectura pasa, miembro no cambia); el tiempo real (el operador recibe y no publica presencia; se corta al salir o caducar).
- e2e de la API contra la base de pruebas: entrar → leer 200 → escribir 403 → pedir permiso → escribir pasa y queda anotada → salir → leer 403; otro operador y otra cuenta no heredan nada.
- Playwright a 375 y 1366 px: la franja se ve en todas las pantallas de la cuenta, botones de 44 px, sin desplazamiento de lado, no tapa la barra de escribir; la ventana del permiso; «Salir» vuelve a «Empresas». Capturas en `frontend/e2e/capturas/soporte/`.

## Behaviour

- Operador no miembro con entrada vigente: `GET`/`HEAD` pasan; el resto se rechaza salvo las rutas marcadas como lectura (`@LecturaDeSoporte()`), o si hay permiso de escritura vigente.
- `POST /admin/accounts/:id/permiso-escritura` `{ motivo }`: exige entrada vigente; anota `account.write_granted`; vale 30 minutos o hasta que caduque la entrada, lo que pase primero. Una entrada nueva empieza otra vez en solo lectura.
- `POST /admin/accounts/:id/salir`: anota `account.left`; desde ahí la entrada no vale.
- `GET /admin/accounts/:id/soporte`: `{ vigente, venceEl, escribeHasta }` para la franja.
- Cada escritura permitida anota `account.support_write` con método y ruta antes de ejecutarse; si no se puede anotar, no se ejecuta.
- Puerta de agencia: quien es del equipo de la plataforma nunca entra a una cuenta por ser miembro de una agencia, lleve o no poderes de operador su sesión; entra desde el administrador, con motivo y en solo lectura. Si es miembro directo de una cuenta (la suya), entra normal. Un administrador de agencia que no es del equipo sigue como siempre.
- Una membresía desactivada no abre el tiempo real de la cuenta, igual que no abre sus rutas.
- Tiempo real: el socket del operador en soporte recibe los eventos de la cuenta y nunca publica «viendo», «escribiendo» ni «desconectado»; al pulsar «Salir» se corta en el acto y al caducar, en la siguiente revisión (cada 5 minutos).

## Acceptance criteria

1. El operador que entra ve siempre la franja con el nombre de la cuenta y el botón «Salir».
2. Sin permiso no puede escribir: el servidor responde 403 `SOPORTE_SOLO_LECTURA`.
3. Con permiso (motivo obligatorio) escribe durante 30 minutos; después vuelve a solo lectura.
4. Cada entrada, cada permiso, cada escritura y cada salida quedan en la auditoría del administrador.
5. La entrada caduca a las 8 horas y al pulsar «Salir».
6. El tiempo real respeta lo mismo: sin entrada vigente no llega nada; en soporte no se publica presencia.
7. Otra cuenta y otro operador no heredan entrada ni permiso.
8. La franja y la ventana cumplen el estándar de celular a 375 px y a 1366 px.
9. Lint, build y pruebas pasan limpios.
10. La sesión de soporte no se puede saltar por la membresía de agencia: quien es del equipo no entra por esa puerta.
11. Una membresía desactivada no recibe el tiempo real de la cuenta.

## Assumptions

- El permiso de escritura lo pide el propio operador con un segundo motivo (decidido el 2026-12-22).
- El permiso dura 30 minutos (decidido el 2026-12-22).
- Quien es del equipo de la plataforma no usa la puerta de agencia (decidido el 2026-12-27).
- Solo dos rutas que no son GET pasan sin permiso: la vista previa de una difusión y quitar el propio dispositivo de los avisos (al cerrar sesión). Exportar contactos pide permiso.

## Points to clarify

- Ninguno abierto.
