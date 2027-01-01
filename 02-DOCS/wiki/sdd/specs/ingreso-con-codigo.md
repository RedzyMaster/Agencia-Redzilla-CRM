---
type: spec
title: Spec — Ingreso con código al correo
description: Entrar con un código de 6 números enviado al correo, sin contraseña. Paso 1 de 2.
tags: [sdd, spec, ingreso, seguridad]
timestamp: 2027-01-01T20:00:00Z
topic: sdd
slug: ingreso-con-codigo
status: approved
branch: feat/ingreso-con-codigo
---

# Spec — Ingreso con código al correo

> Decidido con la persona responsable el 2027-01-01: el correo de producción llega; la contraseña se quita en dos pasos; el panel del administrador no cambia.

## Problem & why

Los usuarios deben entrar con Google, Facebook o un código que les llega al correo. Hoy el correo exige una contraseña, que se olvida y hay que crear en cada invitación y registro.

## Cost of not building it

Cada persona invitada inventa y recuerda otra contraseña; quien la olvida se queda fuera hasta recuperarla.

## The cheapest alternative

Enviar un enlace en vez de un código. Obliga a abrir el correo en el mismo aparato donde se quiere entrar.

## Goals

Entrar, aceptar una invitación y crear una cuenta sin escribir ninguna contraseña.

## Non-goals / out of scope

- Quitar del todo la contraseña (paso 2, cuando el código esté probado en producción).
- El panel del administrador de la plataforma: sigue con contraseña y código de la app.
- Google y Facebook: no cambian.
- Códigos por WhatsApp o mensaje de texto.

## Users & context

Personas de las cuentas (propietario, administrador, gerente, asesor, observador), en computador o celular.

## What the user can do

- Escribir su correo, pedir un código y entrar al escribirlo.
- Aceptar una invitación o crear una cuenta confirmando el correo con un código, sin crear contraseña.
- Si el correo no llega, tocar «Entrar con contraseña» (solo sirve a quien ya tiene una).

## What result they get

La misma sesión que hoy, con los mismos permisos.

## What it must respect

- El diseño del ingreso se conserva: misma tarjeta, mismo estilo, sumando lo mínimo (capturas antes y después).
- La respuesta al pedir un código es igual exista o no el correo.
- El código es de 6 números, vence en 10 minutos, sirve una vez y se anula a los 5 intentos fallidos. Se guarda solo su huella.
- Topes: 3 códigos por correo cada 15 minutos y 20 al día (contados aparte para entrar, invitación y registro), y tope por conexión en pedir y en escribir.
- El código nunca abre una sesión del panel del administrador; mientras las audiencias no estén exigidas, el equipo de la plataforma no entra con código.
- Un código nunca se escribe en los registros.

## How it proves it

Vitest, pruebas de punta a punta contra base de pruebas (los correos se leen de la carpeta de pruebas) y Playwright en celular y computador. Revisión de tres revisores por ser el ingreso.

## Behaviour

Pantalla de ingreso: correo → «Enviarme el código» → una casilla para los 6 números → entra. Debajo, pequeño: «Entrar con contraseña», que muestra el formulario de hoy. «Usar otro correo» y «Reenviar código» disponibles.

Invitación: abrir el enlace → nombre y foto opcional → código al correo invitado → entra. El enlace solo ya no basta: hace falta el buzón.

Registro: nombre del negocio, correo y términos → código → cuenta creada.

Quien quedó sin contraseña puede crear una con «¿Olvidaste tu contraseña?» hasta el paso 2.

## Acceptance criteria

1. Pedir un código para un correo con usuario envía un correo con 6 números; para uno sin usuario responde igual y no envía nada.
2. El código correcto abre sesión una sola vez; vencido, usado o tras 5 fallos se rechaza, y pedir uno nuevo anula el anterior.
3. El cuarto pedido en 15 minutos para el mismo correo no envía.
4. Una cuenta que entraba solo con Google puede entrar con código a su mismo correo.
5. Un usuario sin ninguna cuenta activa recibe en la pantalla el mismo aviso que hoy (la pantalla cierra la sesión, como con contraseña).
6. Una invitación se acepta con código, sin contraseña; sin el código del correo invitado no se acepta.
7. Un registro nuevo se completa con código, sin contraseña.
8. El ingreso con contraseña, el de Google, el de Facebook y el del panel del administrador siguen igual.
9. Sin correo configurado en el servidor, la pantalla muestra el formulario de contraseña y no ofrece código.

## Assumptions

- Entrar con el código confirma el buzón; no se pide nada más.
- La sesión dura lo mismo que hoy.

## Rollback

Revertir el merge. Quien se creó sin contraseña la crea con «¿Olvidaste tu contraseña?».

## Points to clarify

Ninguno que bloquee.

## Riesgo aceptado

Quien conozca un correo puede gastar sus códigos de ingreso del día; esa persona entra con Google, Facebook o contraseña. El paso 2 debe resolverlo antes de quitar la contraseña.
