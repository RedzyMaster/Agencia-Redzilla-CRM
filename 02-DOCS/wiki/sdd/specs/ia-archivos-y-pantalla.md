---
type: spec
title: Spec — Archivos que el agente sabe y envía, y pantalla del agente más visual
description: QUÉ y POR QUÉ de subir archivos como conocimiento del agente, dejarle enviar archivos y ubicaciones, y reorganizar su pantalla.
tags: [sdd, spec, ia, agentes]
timestamp: 2026-12-30T00:00:00Z
topic: sdd
slug: ia-archivos-y-pantalla
status: draft (dibujo aprobado por la persona responsable el 2026-12-30, «Sí, apruebo el dibujo»; preguntas resueltas; falta aprobar el texto)
---

# Spec — Archivos que el agente sabe y envía, y pantalla más visual

> Se apoya en: [ia-varios-agentes](ia-varios-agentes.md) (entrega 1, ya en producción).

## Problem & why

Para que el agente sepa algo hay que escribirlo a mano, aunque el negocio ya lo tiene en un PDF o una foto. El agente no puede mandar un catálogo, un video o la dirección: un asesor tiene que hacerlo. La pantalla actual es plana y cuesta ver qué falta.

## Cost of not building it

El dueño copia a mano precios y horarios, o no lo hace y el agente no sabe contestar. Cada «mándame el catálogo» espera a una persona. No hay medida de cuántos chats son.

## The cheapest alternative

Solo subir archivos como conocimiento, sin envío ni rediseño. Ahorra copiar a mano, pero el catálogo lo sigue mandando un asesor.

## Goals

- El dueño sube un archivo y el agente responde con lo que dice.
- El agente envía el archivo o la ubicación correcta cuando el cliente lo pide.
- De un vistazo se ve qué le falta al agente para encenderse.

## Non-goals / out of scope

- Word, Excel y leer sitios web.
- Que el agente saque o entienda videos como conocimiento (sí puede enviarlos).
- Que el agente cree o edite archivos.
- Crear el agente conversando, plantillas, versiones e informes.
- Cambiar el modelo o el nivel de razonamiento desde la cuenta del cliente.

## Users & context

Dueño y administrador, sin conocimientos técnicos, en computador o celular. El asesor ve en el chat lo que el agente envió o propone enviar.

## What the user can do

- Dueño y administrador: subir, ver y quitar archivos que el agente sabe (PDF, fotos, audios, texto); guardar archivos (PDF, foto, video, audio) y ubicaciones para enviar, cada uno con una frase «cuándo enviarlo»; probarlo en el chat de prueba.
- Gerente: ver lo anterior. Asesor y observador: no lo cambian.

## What result they get

La referencia es el dibujo aprobado en el chat el 2026-12-30: cabecera con la mascota Redzy (la imagen `brand/mascota-trabajando.jpg` que la pantalla usaba antes), nombre, barra de cuánto falta y estado; bloques numerados con icono (cómo atiende, qué sabe, qué puede enviar) y prueba al lado. En el celular, un bloque debajo del otro. El dibujo omitió «Dónde responde» (canales): se mantiene como bloque.

## What it must respect

- Cada empresa ve solo sus archivos (constitución, regla 7).
- Con revisión, nada llega al cliente sin una persona, tampoco un archivo.
- Apagado no envía nada; Pruebas solo a los números de prueba.
- El tope diario y mensual, la cuenta bloqueada y el paso a asesor siguen igual.
- Las reglas de WhatsApp sobre tipo, tamaño y ventana de 24 horas.
- Los agentes ya configurados siguen igual sin hacer nada.
- Celular, contraste y áreas táctiles (regla 13).

## How it proves it

Una prueba automática por criterio, con IA simulada; prueba de que otra cuenta no ve ni usa los archivos; capturas en computador y celular; y una prueba real con un número de prueba antes de darlo por terminado.

## Behaviour

- Al subir un archivo se ve «Leyendo», luego «Leído» o el motivo de por qué no se pudo.
- Lo que no se pudo leer no se usa; el agente no inventa su contenido.
- Quitar un archivo hace que el agente deje de usarlo desde la siguiente respuesta.
- El agente solo envía archivos de su propia lista.
- En Activo el agente envía solo los archivos y ubicaciones de su lista; Con revisión los aprueba una persona (2026-12-30, la persona responsable: «Sí, sola»).
- Los archivos son de cada agente (2026-12-30, la persona responsable: «De cada agente»).
- Si el envío falla, el chat pasa a una persona con el motivo.

## Acceptance criteria

1. Given un PDF, foto, audio o texto subido y «Leído», When el cliente pregunta por algo que dice, Then el agente tiene ese contenido para responder.
2. Given un archivo que no se pudo leer, When se mira la lista, Then se ve el motivo y el agente no lo usa.
3. Given un archivo quitado, When llega la siguiente pregunta, Then su contenido ya no está.
4. Given un archivo para enviar con su «cuándo», When el cliente pide eso, Then el agente lo envía (o lo propone, según el estado).
5. Given un agente Con revisión, When quiere enviar un archivo, Then queda en la propuesta y no sale sin aprobación.
6. Given el chat de prueba, When el agente enviaría un archivo, Then se muestra ahí y no sale a ningún cliente.
7. Given otra cuenta u otro rol sin permiso, When intenta ver o cambiar archivos, Then se le niega.
8. Given un agente, When se abre en celular o computador, Then se ve la mascota, lo que falta y los bloques sin desplazar de lado.

## Points to clarify

- **suposición tomada** — hasta 10 archivos de conocimiento y 10 para enviar por agente. *Base:* cuidar costo y que se entienda. *Riesgo:* un negocio con muchos catálogos pediría más.
- **suposición tomada** — los archivos los lee Gemini, como en la entrega 1. *Base:* decisión vigente; la persona responsable probará la llave gratuita. *Riesgo:* en el plan gratuito Google puede usar ese contenido, y el cupo es de toda la plataforma.

## Revisions

- 2026-12-30 · Borrador a partir del dibujo aprobado.
- 2026-12-30 · Resueltos el envío solo en Activo y los archivos por agente.
