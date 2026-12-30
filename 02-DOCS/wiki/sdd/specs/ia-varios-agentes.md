---
type: spec
title: Spec — Varios agentes de IA, pantalla sencilla y lectura de ubicación, imágenes, PDF y audios
description: QUÉ y POR QUÉ de que una cuenta tenga un agente por canal, lo configure en tres pasos y la IA entienda lo que el cliente manda además de texto.
tags: [sdd, spec, ia, agentes]
timestamp: 2026-12-30T00:00:00Z
topic: sdd
slug: ia-varios-agentes
branch: feat/ia-agentes-p2
status: approved (2026-12-30, la persona responsable respondió «Sigamos con el plan» tras el resumen con hasta 5 agentes y el estado Pruebas; aprobada en bloque, no punto por punto)
branch: feat/ia-agentes-p2
---

# Spec — Varios agentes de IA (entrega 1)

> Slug: `ia-varios-agentes` · Status: aprobada en bloque · Created: 2026-12-30
> Inherits: [constitution](../constitution.md)
> Se apoya en: [ia-proveedores-en-cadena](ia-proveedores-en-cadena.md), [ia-entrenamiento](ia-entrenamiento.md), [ia-aprende-de-verdad](ia-aprende-de-verdad.md), [agente-ia-roles-y-orden](agente-ia-roles-y-orden.md).

## Problem & why

Una cuenta tiene un solo agente para todos sus canales. Un negocio que vende por un número y da soporte por otro no puede darle a cada uno su forma de atender. La pantalla reparte lo que hay que hacer en cinco pestañas y no dice qué falta para empezar. Y el agente solo lee texto: si el cliente manda un audio, una foto, un PDF o un punto en el mapa, no lo entiende y el chat queda esperando a una persona.

La persona responsable lo pidió así: que tenga funciones, pero que el cliente lo entienda fácil y sin carga visual. Referencias que mostró: whatchimp y lucidbot.

## Cost of not building it

Quien vende por WhatsApp recibe audios y fotos, y cada uno obliga a que alguien del equipo conteste. Quien tiene varios canales mezcla en un solo texto instrucciones que se contradicen. Frente a las plataformas que el equipo comparó, Redzy se ve atrás. No hay medida de cuántos chats se quedan esperando por un audio o una foto.

## The cheapest alternative

Mantener un solo agente y sumar solo la lectura de audios e imágenes. Quita la mayor parte de los chats que hoy esperan a una persona, pero no resuelve dos canales con trabajos distintos ni la pantalla que no guía. Es también el recorte natural si la entrega resulta demasiado grande.

## Goals

- Cada canal de la cuenta puede tener su propio agente.
- Un dueño sin conocimientos técnicos deja un agente funcionando siguiendo tres pasos.
- El agente entiende ubicaciones, imágenes, documentos PDF y audios.
- Nadie recibe una respuesta inventada sobre algo que el agente no pudo leer.
- Lo que hoy funciona sigue igual para las cuentas que no cambien nada.

## Non-goals / out of scope

- Que el agente envíe archivos, ubicaciones o material propio (entrega 2).
- Crear el agente conversando o desde plantillas, historial de versiones, borrador con «Publicar» e informe por agente (entrega 2).
- Video, Word y Excel; leer un sitio web; acciones nuevas; agentes de tarea como el que escribe letras de canciones (entrega 3).
- Seguimientos automáticos, créditos de IA y voz en llamadas.
- Cambiar el asistente interno Redzy, los informes o la cadena de proveedores.
- Varios agentes atendiendo a la vez el mismo canal, o pasarse un chat entre agentes.

## Users & context

- **Dueño y administrador:** crean y configuran agentes. No son técnicos.
- **Gerente:** los ve sin cambiarlos.
- **Asesor:** atiende chats, aprueba o corrige propuestas. Necesita saber qué agente atiende.
- **Observador:** no cambia nada.
- **Cliente final:** escribe como escribe siempre: texto, audios, fotos, documentos, ubicación.

## What the user can do

- Dueño y administrador: crear, nombrar, duplicar y borrar agentes; asignarle canales a cada uno (un canal tiene como máximo un agente); escribir sus instrucciones, tono, qué debe saber y qué averiguar; elegir su estado; registrar números de prueba; probarlo en un chat de prueba antes de encenderlo.
- Gerente: ver todo lo anterior.
- Asesor: lo que ya hace hoy (entrenamiento, sugerir, corregir, pausar el bot en un chat).

Cada agente tiene uno de cuatro estados:

| Estado | A quién atiende | Quién envía |
|---|---|---|
| Apagado | A nadie | Nadie |
| Pruebas | Solo a los números de prueba | El agente |
| Con revisión | A los clientes | Una persona aprueba cada respuesta |
| Activo | A los clientes | El agente |

## What result they get

- Una lista de agentes: nombre, canales y estado, con aviso de lo que falta. Sin tablas de cifras.
- Dentro de un agente, tres pasos visibles con «listo» o «falta»: **Cómo debe atender**, **Qué debe saber**, **Dónde responde**. Lo demás queda plegado en «Más opciones».
- Un chat de prueba siempre a la vista, con varios mensajes seguidos y la posibilidad de adjuntar una imagen, un audio, un PDF o una ubicación.
- Lo compartido por toda la cuenta (lecciones, preguntas sin respuesta, «Tu IA», consumo y tope) sigue existiendo, fuera de la configuración de cada agente.
- Referencia visual por aprobar: el boceto de lista y editor mostrado en el chat el 2026-12-30. Antes de programar la pantalla se hace un boceto completo, en computador y celular, y la persona lo aprueba.

## What it must respect

- Cada empresa ve solo sus agentes, números de prueba y archivos (constitución, regla 7).
- Al actualizar, la configuración actual de cada cuenta pasa a ser su primer agente, asignado a todos sus canales, con el mismo comportamiento. Nadie tiene que hacer nada.
- Con revisión, ningún mensaje del agente llega al cliente sin una persona.
- La cuenta bloqueada por falta de pago, el tope diario, el tope mensual y el paso a asesor siguen igual.
- La IA de demostración sigue reservada a cuentas internas.
- Lo que hoy puede hacer cada cargo sobre el entrenamiento se mantiene: un asesor no puede dejar a la IA respondiendo sola.
- La pantalla funciona en celular y cumple contraste y áreas táctiles (regla 13).

## How it proves it

Una prueba automática por criterio de aceptación, en servidor y en navegador, con el proveedor simulado. Prueba de que otra cuenta no puede ver ni cambiar agentes. Capturas en computador y celular. Antes de darlo por terminado, una prueba con un proveedor real y un número de WhatsApp de prueba enviando un audio, una foto, un PDF y una ubicación; el resultado se anota en el archivo de verificación.

## Behaviour

- **Elegir agente:** al entrar un mensaje responde el agente del canal de ese chat. Si el canal no tiene agente o está apagado, atiende el equipo.
- **Pruebas:** si escribe un número registrado, el agente responde. Si escribe cualquier otro, el chat lo atiende el equipo como si no hubiera agente, y el agente no lo analiza.
- **Ubicación:** el agente recibe el punto, y el nombre y la dirección cuando vienen.
- **Imagen, PDF y audio:** el agente entiende el contenido y contesta sobre él. El asesor ve en el chat lo que el agente entendió de un audio.
- **No se puede leer** (formato no admitido, demasiado grande, servicio caído): el chat pasa a una persona con el motivo. El agente no adivina.
- **Varios mensajes seguidos:** texto y archivos se contestan juntos, en una sola respuesta.
- **Borrar un agente:** pide confirmación y dice qué canales se quedan sin agente. Los chats y mensajes se conservan.
- **Canal nuevo:** si la cuenta tiene un solo agente, ese canal queda con él; si tiene varios, queda sin agente y la pantalla lo avisa.

## Acceptance criteria

1. Given una cuenta con agente configurado antes de la actualización, When se actualiza, Then tiene un agente con la misma configuración, asignado a todos sus canales, y responde igual que antes.
2. Given dos agentes en dos canales, When un cliente escribe en cada canal, Then cada respuesta usa las instrucciones y el conocimiento del agente de ese canal.
3. Given un canal asignado a un agente, When se intenta asignarlo a otro, Then la pantalla avisa y solo queda en uno.
4. Given un agente en Pruebas, When escribe un número registrado, Then recibe respuesta; When escribe otro número, Then no recibe nada del agente y el chat queda para el equipo.
5. Given un agente Con revisión, When escribe un cliente, Then queda una propuesta y no se envía nada.
6. Given un agente Apagado o un canal sin agente, When escribe un cliente, Then el agente no llama a ningún modelo para responder.
7. Given un cliente que envía una ubicación sin nombre, When el agente responde, Then tiene las coordenadas en su contexto.
8. Given un cliente que envía una imagen, un PDF o un audio admitidos, When el agente responde, Then tiene su contenido en el contexto.
9. Given un archivo que no se puede leer, When llega a un chat que atiende el agente, Then el chat pasa a una persona con el motivo y no sale ninguna respuesta del agente.
10. Given un agente nuevo, When se abre, Then se ven los tres pasos y cuáles faltan, y lo técnico está plegado.
11. Given el chat de prueba, When se envían mensajes y adjuntos, Then responde sin escribir a ningún cliente ni cambiar fichas.
12. Given un gerente, asesor u observador, When intentan cambiar un agente, Then se les niega.
13. Given otra cuenta, When pide un agente ajeno, Then no lo encuentra.

## Points to clarify

- **suposición tomada** — por ahora, imágenes, PDF y audios los lee Gemini. *Base:* la persona responsable, 2026-12-30: «de momento usemos a gemini entonces ya vemos como resolvemos». *Riesgo:* en el plan gratuito Google usa el contenido para mejorar sus productos, y el cupo es uno solo para todas las cuentas que usan la llave de la plataforma; antes de usarlo con clientes reales hay que revisar el plan de pago y el aviso de privacidad.
- **decisión diferida** — quién paga el consumo y cómo se reparte entre negocios (llave de pago compartida con tope, llave propia o servidor propio).
- **suposición tomada** — en esta entrega, hasta 5 agentes por cuenta, igual para todos los planes. *Base:* propuesto en el chat y aceptado al seguir adelante. *Riesgo:* si los planes deben diferenciarse, cambia el límite.
- **suposición tomada** — el estado «Pruebas» responde solo a números registrados, aparte de «Con revisión». *Base:* la propuesta del chat y la respuesta «sí, el modo entrenamiento está bien». *Riesgo:* si «Pruebas» era solo el entrenamiento, sobra un estado.
- **suposición tomada** — un canal, un agente. *Base:* propuesto dos veces sin objeción. *Riesgo:* quien quiera dos agentes en un número necesitará una forma de repartir chats.
- **suposición tomada** — lecciones, preguntas sin respuesta, proveedores y tope son de la cuenta, no de cada agente. *Base:* así existen hoy y evita recargar. *Riesgo:* una lección de ventas puede aplicarse en soporte.
- **suposición tomada** — un agente que ya no sea de ventas es posible: el texto fijo deja de obligar a vender y las instrucciones mandan; se mantienen las reglas de no inventar y de pasar a una persona. *Base:* agentes de soporte o recepción. *Riesgo:* cambia el tono de respuestas en cuentas actuales.
- **suposición tomada** — audios de hasta 5 minutos, PDF de hasta 20 páginas. *Base:* cuidar costo y tiempo de respuesta. *Riesgo:* catálogos largos quedarían para una persona.
- **decisión diferida** — más de 8.000 caracteres en las instrucciones; se decide con los agentes de tarea.
- **área no formulable** — cuánto pesan los archivos en el tope diario por cuenta; hoy cuenta llamadas y falta medir.

## Revisions

- 2026-12-30 · Se resuelve quién lee los archivos (Gemini, de momento) y se difiere quién paga el consumo.
