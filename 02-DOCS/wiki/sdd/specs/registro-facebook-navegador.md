---
type: spec
title: Spec — El registro con Facebook solo en el mismo navegador
description: La llave del registro con Facebook solo sirve en el navegador que hizo la conexión.
tags: [sdd, spec, auth, facebook]
timestamp: 2027-01-02T13:30:00Z
topic: sdd
slug: registro-facebook-navegador
status: clarified
branch: fix/registro-facebook-navegador
---

# Spec — El registro con Facebook solo en el mismo navegador

> Status: clarified (la persona responsable pidió «Proteger el registro con Facebook» y eligió «Fusionado, rama nueva» el 2027-01-02)
> Inherits: [constitution](../constitution.md)

## Problem & why

Al volver de Facebook por primera vez, la pantalla recibe una llave en la dirección. Quien conectó su Facebook podía mandar ese enlace a otra persona; si esa persona escribía su correo y el código, el Facebook ajeno quedaba unido a su cuenta. Reproducido con una prueba antes del arreglo.

## Cost of not building it

Alguien con un enlace puede quedarse con acceso permanente a la cuenta de un cliente.

## The cheapest alternative

Avisar en el correo del código que no se comparta. No cierra nada: la persona engañada cree que es su propio registro.

## Goals

- La llave solo sirve en el navegador que volvió de Facebook.

## Non-goals / out of scope

- Cambiar las pantallas, los correos o los topes de códigos e intentos.

## Users & context

Quien crea o une su cuenta con Facebook, casi siempre desde el celular.

## Behaviour

La vuelta de Facebook anota la llave en una cookie que solo lee el servidor (15 minutos). Ver datos, pedir el código y confirmar exigen que la llave enviada sea la anotada.

## What the user can do

Registrarse con Facebook igual que antes.

## What result they get

En su navegador, la cuenta se crea o se une. Con un enlace ajeno, un aviso para entrar con Facebook otra vez.

## What it must respect

- La pantalla de la invitación sigue preguntando los datos con su propia cookie.
- Sin tablas ni variables nuevas.

## How it proves it

`backend/test/facebook-ingreso.e2e-spec.ts`, bloque «el enlace solo sirve en el navegador que entró con Facebook».

## Acceptance criteria

1. Sin la cookie, o con otra, ver datos, pedir código y confirmar responden 400, sin correo ni unión.
2. Con el código correcto pero sin la cookie, no se une ni se entra.
3. Con la cookie que puso la vuelta, todo funciona y la cookie se borra al entrar.

## Assumptions

- La persona termina el registro en el mismo navegador donde entró con Facebook.
- Con dos intentos abiertos a la vez vale el último.

## Points to clarify

Ninguno.
