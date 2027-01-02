---
type: spec
title: Spec — El registro con Google solo en el mismo navegador
description: La llave del registro con Google solo sirve en el navegador que hizo la conexión.
tags: [sdd, spec, auth, google]
timestamp: 2027-01-02T16:00:00Z
topic: sdd
slug: registro-google-navegador
status: clarified
branch: fix/registro-google-navegador
---

# Spec — El registro con Google solo en el mismo navegador

> Status: clarified (la persona responsable pidió «Proteger el registro con Google» y eligió «Sí, rama nueva» el 2027-01-02)
> Inherits: [constitution](../constitution.md)

## Problem & why

Al volver de Google por primera vez, la pantalla recibe una llave en la dirección. Quien empezaba el registro con su Google podía mandar ese enlace a otra persona; si esta completaba el nombre del negocio y los términos, quedaba trabajando en una cuenta unida al Google ajeno. Reproducido con una prueba antes del arreglo. No alcanzaba cuentas que ya existían.

## Cost of not building it

Alguien con un enlace puede leer lo que un cliente guarde en la cuenta que creyó suya.

## The cheapest alternative

Mostrar en la pantalla a qué correo se crea la cuenta. No cierra nada: depende de que la persona lo lea.

## Goals

- La llave solo sirve en el navegador que volvió de Google.

## Non-goals / out of scope

- Cambiar las pantallas.

## Users & context

Quien crea su cuenta con Google, muchas veces desde el celular.

## Behaviour

La vuelta de Google anota la llave en una cookie que solo lee el servidor (15 minutos). Ver datos y crear la cuenta exigen que la llave enviada sea la anotada.

## What the user can do

Registrarse con Google igual que antes.

## What result they get

En su navegador, la cuenta se crea. Con un enlace ajeno, un aviso para entrar con Google otra vez.

## What it must respect

- La invitación con Google entra directo y no usa esta llave.
- Sin tablas ni variables nuevas.

## How it proves it

`backend/test/google-ingreso.e2e-spec.ts`, bloque «el enlace solo sirve en el navegador que entró con Google».

## Acceptance criteria

1. Sin la cookie, o con otra, ver datos y crear la cuenta responden 400, sin cuenta ni sesión.
2. Con la cookie que puso la vuelta, todo funciona y la cookie se borra al entrar.

## Assumptions

- La persona termina el registro en el mismo navegador donde entró con Google.
- Con dos intentos abiertos a la vez vale el último.

## Points to clarify

Ninguno.
