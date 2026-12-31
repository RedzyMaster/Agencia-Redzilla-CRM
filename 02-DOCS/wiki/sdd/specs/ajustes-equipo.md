---
type: spec
title: Spec — Ajustes como la maqueta, con invitación y roles claros
description: Rediseño de Ajustes (Equipo, Canales, Plantillas, Etiquetas, Auditoría), permisos al invitar, cancelar invitaciones, conteo por etiqueta y descarga de la auditoría
tags: [sdd, spec, ajustes, equipo, roles]
timestamp: 2026-12-30T23:00:00Z
topic: sdd
slug: ajustes-equipo
status: clarified
branch: feat/ajustes-como-maqueta
---

# Spec — Ajustes como la maqueta

> Referencia aprobada por la persona responsable el 2026-12-30: [maqueta](../../../raw/maquetas/ajustes/ajustes.html) («Sí, constrúyela» a «¿Apruebas la maqueta para construirla en una rama nueva?»).

## Problem & why

Ajustes no tiene el mismo estándar que las demás pantallas. Al invitar no se entiende qué puede hacer cada rol, los permisos se dan después y una invitación enviada por error no se puede cancelar.

## Cost of not building it

- Invitaciones con el rol equivocado y enlaces sueltos que siguen sirviendo siete días.

## The cheapest alternative

Solo cambiar el aspecto. Deja fuera permisos al invitar, cancelar y los conteos, que están en la maqueta aprobada.

## Goals

- Invitar sabiendo qué se entrega y ver de un vistazo cómo está el equipo.

## Users & context

Propietario y administrador gestionan el equipo. Los demás roles solo ven lo que ya podían ver.

## Behaviour

Los cinco roles y lo que puede cada uno no cambian.

## What the user can do

1. **Equipo:** ver cupos, resumen y lista con buscador y filtros; invitar uno o varios correos eligiendo rol y permisos de plantillas y difusiones; reenviar o cancelar una invitación; comparar los roles.
2. **Canales, Plantillas, Etiquetas, Auditoría:** lo mismo de hoy, con el encabezado y orden de la maqueta.
3. **Etiquetas:** buscar, filtrar y ver cuántos contactos tiene cada una.
4. **Auditoría:** atajos Hoy, 7 días y 30 días, y descargar lo filtrado en un archivo para Excel.

## What result they get

Ajustes se ve como la maqueta aprobada en computador y celular, con los Redzys que ya existen.

## What it must respect

- Solo propietario y administrador invitan, cambian roles o cancelan invitaciones, y solo de su cuenta.
- Los permisos extra solo valen para gerente y asesor. Nunca se concede propietario por invitación.
- Cancelar o reenviar deja sin efecto el enlace anterior. No se borra la fila: el tope de correos por hora sigue contando.
- En el Básico no aparecen «Cuenta y marca», «Embudo» ni «API y webhooks».
- El archivo descargado no ejecuta fórmulas al abrirlo.

## How it proves it

- `backend/test/ajustes-equipo.e2e-spec.ts` y las pruebas de pantalla de Ajustes.
- Capturas en computador y celular comparadas con la maqueta.

## Non-goals / out of scope

- Crear roles nuevos o editar permisos uno por uno, equipos o departamentos, invitar por enlace sin correo, cambiar el proceso de conectar WhatsApp o de crear plantillas.

## Acceptance criteria

- AC1 Una invitación con permisos los deja puestos al aceptarla, solo si el rol es gerente o asesor.
- AC2 Cancelar una invitación la quita de la lista, libera el cupo y su enlace deja de servir.
- AC3 No se puede cancelar la invitación de otra cuenta, ni siendo gerente, asesor u observador.
- AC4 Volver a invitar un correo deja una sola invitación pendiente; el enlace anterior no sirve.
- AC5 Cada etiqueta muestra sus contactos, sin contar fichas fusionadas; el asesor y el observador no ven la cifra.
- AC7 Una cuenta registrada sola manda como mucho 30 invitaciones en 24 horas, aunque las cancele.
- AC6 La descarga de la auditoría respeta los filtros puestos y avisa si quedó recortada.

## Points to clarify

Ninguna.
