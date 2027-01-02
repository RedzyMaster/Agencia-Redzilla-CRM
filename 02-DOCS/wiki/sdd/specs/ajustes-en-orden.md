---
type: spec
title: Spec — Ajustes en orden (Equipo, Canales, Plantillas, Etiquetas, Auditoría)
description: Las pantallas de Configuración ordenadas según la maqueta aprobada, imagen del equipo y etiquetas del sistema desde la pantalla
tags: [sdd, spec, ajustes, equipo]
timestamp: 2027-01-02T20:00:00Z
topic: sdd
slug: ajustes-en-orden
status: clarified
branch: feat/ajustes-en-orden
---

# Spec — Ajustes en orden

> Aprobada el 2027-01-02: «Sí, constrúyela», sobre la [maqueta](../../../raw/maquetas/ajustes-orden/ajustes.html). «Sí usar una rama nueva».

## Problem & why

Las pantallas de Configuración se ven desordenadas en computador y celular. Un equipo no tiene imagen, y desde la pantalla no se puede crear una etiqueta del sistema.

## Cost of not building it

- Cuesta armar equipos y entender el reparto sin ayuda.

## The cheapest alternative

Retocar espacios. No resuelve el orden, la imagen del equipo ni las etiquetas del sistema.

## Goals

- Cada pantalla como en la maqueta, sin tocar encabezado, Redzys, cupos ni pestañas.

## Users & context

Propietario y administrador gestionan; gerente y asesor usan lo que su permiso deja.

## Behaviour

Lo que sigue.

## What the user can do

Crear un equipo en 3 pasos (Identidad con imagen, Usuarios, Canales); configurar el reparto en 3 pasos con un resumen de a quién le cae el próximo chat; comparar los permisos de todos los roles; ver plantillas y auditoría en tablas con páginas, y las etiquetas en tabla; crear una etiqueta «Del sistema».

## What result they get

Las pantallas de la maqueta aprobada. En estas pantallas se dice «usuarios», no «personas».

## What it must respect

Las reglas de reparto y sus permisos no cambian; las de un equipo siguen ocultas a quien no las gestiona; Básico sigue sin ventas; solo propietario y administrador cambian equipos.

## How it proves it

Pruebas del servidor (`equipos`, `etiquetas`) y de pantalla (`equipos`, `equipo-reparto`, `rol-personalizado`, `plantillas-gestion`, `etiquetas-del-sistema`, `auditoria`, `canales-ux`), más capturas en computador y 375 px comparadas con la maqueta.

### La imagen del equipo

JPEG pequeño recortado en el navegador, como la foto de perfil (`fotoSchema`). No se aceptan enlaces ni otros archivos. Columna `Team.image`, opcional. Editar sin mandarla la conserva; mandarla en `null` la quita.

## Non-goals / out of scope

- Miembros: no cambia.
- Reglas nuevas de reparto, permisos nuevos o datos nuevos en auditoría.
- La bandeja y el resto de Configuración.

## Acceptance criteria

- [ ] AC1 Se crea un equipo en 3 pasos, con imagen, y se ve en su lista y su ficha.
- [ ] AC2 La imagen solo admite un JPEG pequeño; sin mandarla se conserva y con null se quita.
- [ ] AC3 Reparto muestra el resumen, permite probar, guardar y descartar, y sus reglas no cambian.
- [ ] AC4 Permisos se personaliza por usuario y deja comparar todos los roles.
- [ ] AC5 Plantillas, etiquetas y auditoría salen en tablas; auditoría por páginas de 25.
- [ ] AC6 Desde la pantalla se crea una etiqueta «Del sistema».
- [ ] AC7 Canales muestra «Editar», «Llamadas» y el equipo de cada número.
- [ ] AC8 En computador y en 375 px no hay desplazamiento horizontal.

## Points to clarify

Ninguno abierto.

## Rollback

Revertir el PR. La columna `Team.image` es opcional y puede quedarse sin uso.
