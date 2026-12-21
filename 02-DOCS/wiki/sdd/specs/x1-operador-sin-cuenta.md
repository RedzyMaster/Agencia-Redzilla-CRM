---
type: spec
title: Spec — X1 · Operador sin cuenta propia
description: QUÉ y POR QUÉ del arreglo por el que el operador de la plataforma sin cuenta propia entra directo al administrador.
tags: [sdd, spec, auth, admin]
timestamp: 2026-12-19T16:00:00Z
topic: sdd
slug: x1-operador-sin-cuenta
status: clarified
branch: feat/x1-admin-aparte
---

# Spec — X1 · Operador sin cuenta propia

> Slug: `x1-operador-sin-cuenta` · Status: clarified (el plan lo aprobó la persona responsable en la conversación, antes de programar) · Created: 2026-12-19
> Inherits: [constitution v1.2.0](../constitution.md) · Es la pieza 1 de 7 de «administrador aparte» (X1 a X7); la separación completa la hacen X3 a X7.

## Problem & why

El operador (administrador de la plataforma) es hoy un usuario más de la app de clientes. Si no es miembro de ninguna cuenta, la app le deja como cuenta activa la primera cuenta de un cliente. El servidor responde 403 `ENTRADA_SIN_MOTIVO` porque no anotó ningún motivo, y la app lo devuelve a «Empresas». Además cae primero en la Bandeja, que no es su lugar. Resultado: rebotes y errores en el primer ingreso del operador.

## Cost of not building it

El primer ingreso del equipo de Redzy a la plataforma pasa por una pantalla de error y un rebote. Y las cuentas de clientes quedan como «activas» por defecto para el operador, contra la regla de que ver a un cliente exige motivo anotado.

## The cheapest alternative

Dejar el rebote como está y pedir al operador que ignore el error. No sirve: no es una experiencia de plataforma y deja una cuenta ajena activa sin motivo.

## Goals

- El operador sin cuenta propia entra y aterriza en el administrador, sin errores ni rebotes y sin pasar por la Bandeja.
- El operador con cuenta propia sigue entrando a su Bandeja.
- Una cuenta ajena nunca es la activa por defecto.

## Non-goals / out of scope

- Dirección, cookie, sesión y aspecto propios del administrador, y el segundo factor: son X3 a X7.
- La sesión de soporte acotada (aviso permanente, solo lectura, permiso de escritura): otra pieza.
- Cambios en el servidor (`me()` sigue devolviendo las cuentas ajenas marcadas `porOperador`; «Empresas» las usa). Sin migración.

## Users & context

- **Operador de la plataforma** (`isPlatformAdmin`), con o sin cuenta propia; ingresa desde celular o computador.
- **Cliente, agencia**: no cambia nada para ellos.

## What the user can do

- El operador sin cuenta propia ingresa con su correo y contraseña y llega a «Empresas». Desde ahí entra a una cuenta de cliente con «Entrar», anotando el motivo.
- El operador con cuenta propia ingresa y llega a su Bandeja.

## What result they get

- Sin cuenta propia: `/admin/empresas`, sin respuestas 403 y sin visitar `/bandeja`.
- Con cuenta propia: `/bandeja`.

## What it must respect

- Regla 7: el servidor sigue exigiendo el motivo para ver una cuenta ajena; este cambio no lo relaja.
- Una cuenta ajena solo queda activa si el operador la abrió con «Entrar» y motivo en esa sesión; una guardada de otra visita no se reactiva sola.
- Regla 13: funciona en celular (375 px) y computador (1366 px), sin desplazamiento de lado.

## How it proves it

- Pruebas sin navegador de la regla de destino y de la elección de cuenta activa (`operador-sin-cuenta.spec.ts`).
- Playwright con ingreso real a 375 y 1366 px: operador sin cuenta propia (administrador, sin 403, sin Bandeja) y usuario con cuenta propia (Bandeja).
- La prueba existente del selector de cuenta (`auditoria-admin.spec.ts`) se ajusta al nuevo comportamiento.

## Behaviour

- Al guardar la sesión, la cuenta activa se elige así: la que ya estaba activa en esta sesión (si sigue en la lista); si no, la guardada de otra visita solo si es propia; si no, la primera propia; si no hay propia, ninguna.
- Destino de entrada: Bandeja con al menos una cuenta propia; si no, administrador para el operador o la agencia; sin ninguna, no hay destino y se explica.
- Sin cuenta activa la app no manda cabecera de cuenta, así que el servidor no responde 403 por falta de motivo.

## Acceptance criteria

1. Un operador sin cuenta propia que ingresa termina en `/admin/empresas`, sin ninguna respuesta 403 de la API y sin pasar por `/bandeja` (375 y 1366 px).
2. Un usuario con cuenta propia termina en `/bandeja` (375 y 1366 px).
3. Con solo cuentas ajenas, la cuenta activa queda vacía; con una propia y una ajena, queda la propia.
4. Una cuenta ajena elegida con «Entrar» se conserva al renovar la sesión.
5. Lint, build y pruebas pasan limpios.

## Assumptions

- Los operadores sin cuenta propia son la mayoría del equipo; los que tienen cuenta propia son la excepción.
- Sin cuenta activa, la barra lateral no muestra el selector de cuentas: el operador entra por «Empresas → Entrar».

## Points to clarify

- Que el selector de cuentas de la barra lateral no aparezca sin cuenta activa: la persona responsable lo revisa al aprobar el PR.
