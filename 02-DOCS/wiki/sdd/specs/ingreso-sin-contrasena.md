---
type: spec
title: Spec — Ingreso sin contraseña (paso 2)
description: La app de clientes deja de usar contraseña; queda el código al correo, Google y Facebook.
tags: [sdd, spec, ingreso, seguridad]
timestamp: 2027-01-01T23:00:00Z
topic: sdd
slug: ingreso-sin-contrasena
status: approved
branch: feat/ingreso-sin-contrasena
---

# Spec — Ingreso sin contraseña

> Decidido por la persona responsable el 2027-01-01: probó el código en producción y llegó; su cuenta de administrador entra al CRM solo con Google.

## Problem & why
La contraseña sigue en la pantalla de ingreso y en Perfil, y no hace falta.

## Cost of not building it
Dos formas de entrar con el correo, y contraseñas que cuidar sin uso.

## The cheapest alternative
Solo esconder el enlace de la pantalla: el servidor seguiría aceptando contraseñas.

## Goals
La app de clientes no pide, no crea ni acepta contraseñas.

## Non-goals / out of scope
- El panel del administrador: sigue con contraseña y código de la app, y sus operadores pueden recuperarla.
- Borrar las contraseñas guardadas (así se puede volver atrás).
- Cambiar los textos legales.

## Users & context
Personas de las cuentas, en computador o celular.

## What the user can do
Entrar con un código al correo, con Google o con Facebook.

## What result they get
La misma sesión que hoy.

## What it must respect
- El diseño del ingreso se conserva; solo se quita el enlace y la recuperación.
- Sin correo en el servidor, o con `PASSWORD_LOGIN=true`, la contraseña vuelve sin cambiar código (vuelta atrás).
- Quien pide códigos con el correo de otra persona no le anula el suyo, no le gasta intentos y desde una sola conexión no le agota el cupo.

## How it proves it
Vitest de punta a punta, Playwright en celular y computador, tres revisores.

## Behaviour
Ingreso: correo → «Enviarme el código» → 6 números. Perfil sin tarjeta de contraseña. Crear empresa sin «Contraseña inicial». Los códigos de ingreso quedan atados al navegador que los pidió. Topes por correo: desde una conexión 3 cada 15 minutos y 20 al día; en total 10 y 60.

## Acceptance criteria
1. Con correo configurado, `POST /auth/login` se rechaza aunque la contraseña sea buena, también para un operador.
2. El panel del administrador sigue entrando con contraseña, y un operador puede pedir el enlace para cambiarla.
3. Nadie más recibe enlace de contraseña ni puede usarlo.
4. La pantalla de ingreso, Perfil y crear empresa no muestran contraseña.
5. Un código pedido por otra conexión no anula el propio ni sus intentos; una conexión no pasa de 3 cada 15 minutos.
6. Un código de ingreso solo sirve junto con la llave que se entregó al pedirlo.
7. Con `PASSWORD_LOGIN=true`, o sin correo en el servidor, se vuelve a entrar con contraseña. El campo «Contraseña inicial» de crear empresa no vuelve.

## Assumptions
- Las cuentas de operador tienen Google.

## Rollback
`PASSWORD_LOGIN=true` en Dokploy, o revertir el merge. No hay migración.

## Points to clarify
Ninguno.

## Riesgo aceptado
Con tres o más conexiones distintas todavía se puede agotar el cupo diario de un correo (60); queda Google o Facebook.
