---
type: spec
title: Spec — S7 · Copias de seguridad programadas y restauración probada
description: Copia automática, cifrada y fuera del VPS de la base y de los archivos, con aviso de fallo y restauración probada.
tags: [sdd, spec, despliegue, copias]
timestamp: 2026-12-22T15:00:00Z
topic: sdd
slug: s7-salida
status: approved
branch: feat/s7-salida
---

# Spec — S7 · Copias de seguridad programadas y restauración probada

> Status: approved (aprobada por la persona responsable el 2026-12-22) · Inherits: [constitution](../constitution.md)

## Problem & why
La base de datos solo tenía un comando manual de copia, los archivos de los chats no tenían ninguna y nada avisaba de un fallo. Antes de vender la etapa 01 hay que poder recuperar los datos de los clientes.

## Cost of not building it
Un disco dañado o un borrado por error en el VPS perdería para siempre clientes, conversaciones y archivos.

## The cheapest alternative
Ejecutar a mano el `pg_dump` de la guía: depende de acordarse, deja fuera los archivos, se queda en el mismo servidor y nunca se ha probado restaurar.

## Goals
- Copia programada de la base y del volumen de archivos, cifrada y fuera del VPS.
- Aviso cuando una copia falla o no llega a correr.
- Restauración probada de punta a punta sobre destinos de pruebas, y guía escrita.

## Non-goals / out of scope
- Copiar las tareas en cola de Redis o las variables de Environment de Dokploy.
- Restaurar sobre producción de forma automática.
- Pantallas, cambios de backend, de frontend o migraciones.

## Users & context
La persona responsable (no técnica), que instala en el VPS guiada y es la única que restaura.

## What the user can do
Instalar las copias siguiendo la guía, comprobar que corren, listar copias, restaurar una en una base y un volumen de pruebas y, ante un desastre, recuperar la producción con los pasos escritos.

## What result they get
Base copiada cada 6 horas y archivos cada día en Cloudflare R2. Se conservan todas las copias de 7 días, una diaria 30 días y una mensual 6 meses; los archivos borrados, 30 días. Un correo de Healthchecks.io si algo falla.

## What it must respect
- Nunca restaurar sobre la base `redzy` ni sobre el volumen real: solo destinos terminados en `_prueba` que no existan.
- Ninguna llave en git, en la línea de comandos ni en registros (constitución 10).
- Las copias llevan datos de todas las empresas: cifradas antes de salir del servidor (constitución 7).
- El VPS es compartido: no tocar contenedores ni volúmenes de otros proyectos.
- Un fallo no puede borrar ni estropear las copias que ya había.

## How it proves it
`bash deploy/copias/probar.sh` con base, archivos y almacenamiento desechables, y una prueba con las migraciones y la semilla reales donde la API restaurada entrega el mismo archivo. En el VPS: primera copia, aviso de fallo forzado y restauración de prueba.

## Behaviour
La copia de base verifica que el volcado se puede leer y que lo subido pesa lo mismo antes de aplicar la retención. La de archivos sube solo lo nuevo, aparta lo borrado y se detiene si el volumen está vacío cuando antes no lo estaba. Cualquier error termina con código distinto de cero y aviso.

## Acceptance criteria
- AC1 Copia completa sin errores, con nombres y contenido ilegibles en el destino.
- AC2 La base restaurada en `_prueba` tiene los mismos datos y la real no cambia.
- AC3 Los archivos restaurados son idénticos y pertenecen al usuario de la aplicación.
- AC4 Se rechaza restaurar sobre lo real o sobre algo que ya existe.
- AC5 La retención borra lo que pasa de plazo y conserva lo demás.
- AC6 Cada fallo avisa y no daña las copias existentes.
- AC7 La guía permite instalar, probar, restaurar y recuperar.

## Points to clarify
Ninguno abierto. Destino, frecuencia, retención, aviso, quién restaura y cifrado los decidió la persona responsable el 2026-12-22 (ver `decisions.md`).
