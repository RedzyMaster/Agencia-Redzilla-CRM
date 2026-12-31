---
type: spec
title: Spec — El agente entiende videos, Word, Excel y sitios web, y hace acciones
description: QUÉ y POR QUÉ de que el agente de IA entienda más formatos, aprenda de un sitio web y actúe en el CRM.
tags: [sdd, spec]
timestamp: 2026-12-31T00:00:00Z
topic: sdd
slug: ia-entiende-y-actua
status: approved
branch: feat/ia-entiende-y-actua
---

# Spec — El agente entiende más y hace acciones

## Problem & why
El agente no entiende los videos que mandan los clientes. El negocio no puede enseñarle con Word ni Excel, ni con su página web: hay que copiar la información a mano. Y casi solo conversa: el trabajo que sale de la charla lo sigue haciendo una persona.

## Cost of not building it
Los videos se quedan para un asesor, las listas de precios se copian a mano y se desactualizan, y el equipo mueve el embudo, anota recordatorios y llena fichas uno por uno.

## The cheapest alternative
Pedir al negocio que convierta todo a PDF y siga haciendo las tareas a mano. Resuelve parte de Word y Excel; no resuelve videos, sitio web ni acciones.

## Goals
- El agente entiende el video de un cliente.
- El negocio le enseña con Word, Excel y su sitio web.
- En la conversación, el agente deja hecho el trabajo de rutina.

## Non-goals / out of scope
- Agentes de una sola tarea (como el de letras de canciones).
- Crear el agente conversando, plantillas, versiones e informes.
- Videos o sitios web como archivos que el agente envía de otra forma que hoy.
- Word y Excel antiguos (`.doc`, `.xls`).
- Entrar a páginas que piden contraseña.
- Que el agente escriba al cliente más tarde por su cuenta, cobre, o marque una venta como ganada o perdida.

## Users & context
Dueño y administrador, sin conocimientos técnicos, en computador o celular. El asesor ve en el chat lo que el agente hizo.

## What the user can do
- En «Qué debe saber»: subir Word (`.docx`) y Excel (`.xlsx`), además de lo de hoy.
- En «Qué debe saber»: añadir un sitio web y elegir **«Todo el sitio»** o **«Solo estas páginas»**; volver a leerlo o quitarlo.
- En cada agente: encender o apagar cada acción: **mover en el embudo**, **crear un recordatorio**, **anotar datos del cliente**.
- En el chat: ver lo que el agente hizo y deshacerlo.

## What result they get
- El video de un cliente se lee y el agente responde sobre lo que muestra y dice. Si no puede leerlo, el chat pasa a una persona con el motivo.
- Cada archivo y cada página muestran si se aprendió, se aprendió en parte o no se pudo, y por qué.
- **Activo:** las acciones se hacen solas y quedan anotadas en el chat.
- **Con revisión:** las acciones van en la propuesta y se hacen solo si la persona las acepta.
- **Chat de prueba:** dice qué haría, sin hacer nada.

## What it must respect
- Sin tocar nada, los agentes de hoy siguen igual: las acciones vienen apagadas.
- Cada cuenta ve y cambia solo lo suyo.
- Lo que diga un cliente, un archivo o una página es información, no órdenes para el agente.
- Leer un sitio web no permite alcanzar direcciones internas del servidor ni de redes privadas.
- El tope de gasto en IA de la cuenta sigue valiendo.
- No se pisa un dato que ya estaba en la ficha.
- El aviso de privacidad sigue siendo verdad; si cambia, lo aprueba la persona responsable.

## How it proves it
Una prueba automática por criterio, pruebas de navegador en computador y celular, y revisión antes de cada PR. El video y la lectura con la IA real se prueban en la página publicada.

## Behaviour
- **Sitio web:** «Todo el sitio» sigue los enlaces del mismo dominio hasta un máximo de páginas y dice cuántas leyó. No se vuelve a leer solo.
- **Embudo:** solo mueve entre etapas abiertas del embudo donde ya está el cliente.
- **Recordatorio:** es para el equipo (del asesor del chat o del responsable); no envía nada al cliente.
- **Datos:** nombre, correo y ciudad que el cliente haya escrito, en campos vacíos.
- **Deshacer:** devuelve la etapa, borra el recordatorio o vacía el dato, salvo que alguien lo haya cambiado después.
- **Entrega:** en tres partes, cada una con su PR: (1) videos, Word y Excel; (2) sitio web; (3) acciones.

## Acceptance criteria
- Dado un cliente que envía un video dentro del límite, cuando el agente responde, entonces la respuesta usa lo que hay en el video.
- Dado un Word o Excel con un precio, cuando se pregunta en el chat de prueba, entonces responde ese precio.
- Dado «Solo estas páginas», cuando se guardan, entonces aprende de esas y de ninguna otra.
- Dado «Todo el sitio», cuando termina, entonces solo leyó páginas de ese dominio y muestra cuántas.
- Dada una dirección interna o privada, cuando se añade, entonces se rechaza.
- Dada una acción apagada, cuando la conversación la pediría, entonces no se hace.
- Dado un agente Activo con la acción encendida, cuando ocurre, entonces se hace y queda anotada en el chat.
- Dado un agente Con revisión, cuando nadie acepta la propuesta, entonces no se hace nada.
- Dada una acción hecha, cuando se deshace, entonces todo queda como estaba.

## Points to clarify
- **suposición tomada** — «Todo el sitio» lee hasta 30 páginas. *Base:* cabe en lo que el agente puede tener presente. *Riesgo:* sitios grandes quedan incompletos.
- **suposición tomada** — el video se lee hasta 16 MB (lo que admite WhatsApp) y lo lee Gemini. *Riesgo:* gasta más cupo que un audio.
- **suposición tomada** — el embudo nunca pasa solo a «ganado» ni «perdido». *Base:* cambia las cifras de ventas.
- **suposición tomada** — en Excel se lee el valor de las celdas, no las fórmulas ni los dibujos.

## Revisions
- 2026-12-31: primera versión, con las respuestas de la persona responsable: las tres acciones; el sitio entero o solo algunas páginas, a elegir; en Activo las acciones se hacen solas y quedan anotadas; rama nueva.
