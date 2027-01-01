---
type: spec
title: Spec — Equipo, ficha de la persona e historial
description: Eliminar a alguien del equipo, calendario al tocar, cifras claras por canal y número, historial por páginas y detallado.
tags: [sdd, spec, equipo, auditoria]
timestamp: 2027-01-01T18:00:00Z
topic: sdd
slug: equipo-ficha-historial
status: clarified
branch: feat/equipo-ficha-historial
---

# Spec — Equipo, ficha de la persona e historial

## Problem & why

La persona responsable probó la ficha (2027-01-01): sobra «Contraseña», no se puede eliminar a nadie, las fechas obligan a tocar el icono,
las cifras no se entienden ni se filtran, el historial usa «Ver más» y tiene líneas vagas («Hizo un cambio», «un contacto»).

## Goals

- Quitar la fila «Contraseña» de la ficha. El ingreso no cambia (entrar con código al correo es otro trabajo).
- Propietario y administrador eliminan a una persona del equipo.
- Tocar cualquier parte de un campo de fecha abre el calendario.
- Cifras con nombres claros y filtro por tipo de canal o número.
- Historial de la persona en páginas de 20, sin «Ver más», y cada línea dice sobre quién o qué.

## Out of scope

- Ingreso por código al correo. Copiar el enlace de invitación en cuentas que se registran solas (decidido: solo correo).
- Recuperar nombres de contactos borrados antes de este cambio.

## What the user can do, and what result they get

Eliminar: la persona deja de aparecer en el equipo y de entrar a esta cuenta; sus chats sin resolver se reparten como al desactivar; su usuario y su historial se conservan.

## What it must respect

Nadie se elimina a sí mismo ni al propietario; nada cruza de cuenta; quien no ve todos los contactos no recibe nombres fuera de su alcance.

## How it proves it (acceptance criteria)

- AC1 La ficha no muestra «Contraseña» ni «Enviar cambio».
- AC2 `DELETE /members/:id`: propietario/administrador 204; propietario como objetivo o uno mismo 400; otra cuenta 404; gerente 403. La persona deja de entrar y sus chats se sueltan; queda «eliminó a «Nombre» del equipo».
- AC3 Un toque en un campo de fecha abre el selector.
- AC4 Las cifras responden al filtro de canal y de número, sin contar otra cuenta.
- AC5 El historial muestra 20 por página con total y navegación.
- AC6 Eliminar contactos deja sus nombres; las acciones sobre un contacto o persona del equipo la nombran; ninguna acción del código cae en «hizo un cambio».

## Rollback

Revertir el merge. No hay migración. Las personas ya eliminadas se vuelven a invitar.
