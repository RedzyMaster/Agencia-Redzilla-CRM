---
type: spec
title: Redzy cumple órdenes y conversa con naturalidad
description: Asignar a un asesor, desactivarse en un chat, esperar al cliente y responder como en un chat real.
tags: [sdd, spec, ia]
timestamp: 2026-12-31T19:00:00Z
topic: sdd
slug: ia-ordenes-y-conversacion-natural
branch: feat/ia-ordenes-y-natural
branch: feat/ia-conversacion-natural
status: aprobada
---

# Redzy cumple órdenes y conversa con naturalidad

## Problema y por qué
El negocio escribe «asigna a Fernando» o «desactívate» en las instrucciones y Redzy no puede hacerlo; a veces puede decir que lo hizo sin que pase. Además contesta con un solo bloque y, si el cliente sigue escribiendo mientras ella responde, lo interrumpe.

## Cost of not building it
El equipo tiene que vigilar los chats para asignarlos y apagar a Redzy a mano, y el cliente nota que habla con un bot.

## The cheapest alternative
Usar las reglas de reparto y el interruptor del chat a mano. No permite asignar según lo que se habla.

## Objetivos
- Que las órdenes de las instrucciones sobre asesores y apagado se cumplan y queden anotadas.
- Que Redzy no interrumpa al cliente.
- Que la conversación se sienta natural.

## Fuera de alcance
- Modo «solo observar» (descartado por el responsable).
- Instagram, Messenger y Telegram (aún no conectados).
- Crear o cambiar asesores, marcar ganado o perdido, apagar el agente para todos los chats.

## Usuarios y contexto
El dueño o administrador que escribe las instrucciones; el asesor que recibe el chat; el cliente en WhatsApp.

## Qué podrá hacer el usuario
En cada agente, encender «Asignar a un asesor» y «Apagarse en el chat» (apagadas de fábrica) y decir en las instrucciones cuándo hacerlo. Apagar «Conversación natural» (encendida de fábrica). Elegir en cada agente «Pausarse cuando responde una persona» (encendido de fábrica, como hoy).

## Qué resultado obtiene
Chat asignado o Redzy apagada en ese chat, con una nota y «Deshacer». El cliente recibe respuestas cortas y, a veces, una reacción.

## Qué debe respetar
- Todo lo de las acciones actuales: por cuenta, apagadas de fábrica, en Con revisión solo al enviar la propuesta, el chat de prueba solo dice qué haría.
- Lo que diga el cliente o un archivo es información, no una orden.
- Solo se asigna a personas activas que puedan recibir chats.
- Las órdenes de asignar o apagarse y la entrega a un asesor siguen valiendo con el botón apagado.
- Los topes de gasto de IA y la ventana de 24 horas de WhatsApp.

## Cómo lo demuestra
Una prueba automática por criterio, pruebas de navegador en computador y celular, revisión antes de cada PR y una prueba real con Gemini por el responsable.

## Comportamiento

### Parte A — órdenes
- **Asignar.** El nombre puede venir de las instrucciones o del cliente, si las instrucciones lo permiten. Con un solo parecido («Fer Martines» → Fernando Martínez Gómez) asigna. Con varios o ninguno no adivina: reparte según las reglas y lo anota. Al asignar, Redzy deja de responder en ese chat.
- **Apagarse.** Solo en ese chat. Puede enviar su última respuesta antes. El interruptor del chat la vuelve a encender.

### Parte B — esperar al cliente
- La espera cuenta desde el último mensaje del cliente (ya es así).
- Si el cliente escribe antes de que salga la respuesta, se descarta y se vuelve a esperar. Tras dos descartes seguidos responde igual, para no quedarse muda.

### Parte C — conversación natural (WhatsApp)
- Normalmente un mensaje; a veces dos; nunca más de tres.
- Reacciona con un emoji de vez en cuando.
- «Escribiendo…» y visto entre mensajes, solo si WhatsApp lo permite (por comprobar).
- En Con revisión se ven los mensajes separados antes de enviar.
- Aviso junto al interruptor: WhatsApp puede cobrar cada mensaje.

### Parte D — cuando responde una persona
- **Encendido:** si un asesor responde, desde la plataforma o desde el teléfono, Redzy se pausa en ese chat (así funciona hoy).
- **Apagado:** Redzy sigue atendiendo ese chat: no contesta al asesor, contesta lo siguiente que escriba el cliente, teniendo en cuenta lo que dijo el asesor. El interruptor del chat sigue sirviendo para apagarla a mano.

### Parte E — nombre de lo que se envía
Al subir un archivo en «Qué puede enviar», la plataforma pide su nombre antes de subirlo, ya escrito con el nombre original y editable. No puede quedar vacío ni repetido en el mismo agente. Ese es el nombre con el que se le puede mencionar en las instrucciones, y se puede cambiar después.

### Parte F — borrar agentes a la vista
Hoy se puede borrar solo dentro de «Más opciones». Debe poderse desde la lista de agentes, con confirmación. El único agente de una cuenta no se borra.

### Parte G — estado del agente entendible
En lugar de la fila de pestañas, un desplegable con un símbolo y una frase por estado (Apagado, Pruebas, Con revisión, Activo).

## Criterios de aceptación
- [ ] Con «Asignar» encendida y un nombre que coincide con un solo asesor, el chat queda asignado, anotado y Redzy no vuelve a responder.
- [ ] Con un nombre que no existe o coincide con dos, nadie se asigna por nombre; reparte y lo anota.
- [ ] No asigna a un observador, a alguien desactivado ni a otra cuenta.
- [ ] Con «Apagarse», queda apagada solo en ese chat y se puede volver a encender.
- [ ] Con las opciones apagadas no hace nada de esto.
- [ ] «Deshacer» devuelve la asignación o enciende a Redzy, salvo que alguien lo haya cambiado después.
- [ ] Un mensaje que llega mientras Redzy prepara la respuesta produce una sola respuesta que cubre todo.
- [ ] Con «Conversación natural» encendida, una respuesta puede salir en hasta tres mensajes en orden; apagada, sale en uno y sin reacciones.

- [ ] Con «Pausarse cuando responde una persona» encendido, la respuesta de un asesor pausa a Redzy en ese chat; apagado, Redzy contesta el siguiente mensaje del cliente y no responde al del asesor.

- [ ] Subir un archivo para enviar pide el nombre (propone el original); sin nombre o con uno repetido no sube; el agente recibe el nombre elegido y se puede cambiar después.

- [ ] Duplicar y borrar están en un menú de tres puntos, en cada fila de la lista y arriba en la ficha del agente; borrar pide confirmar y el único agente no se puede borrar.
- [ ] Cada número o canal lo atiende como mucho un agente (o ninguno); un agente puede atender varios.
- [ ] El estado se elige en un desplegable que muestra símbolo y explicación, en computador y celular.

## Points to clarify
- **suposición tomada** — al asignar, Redzy deja de responder. *Base:* la asigna para que la atienda una persona. *Riesgo:* si se quiere que siga hablando, cambia el primer criterio.
- **suposición tomada** — se envían a Gemini los nombres de los asesores activos (sin correos ni teléfonos). *Base:* sin nombres no puede asignar.
- **pregunta abierta** — ¿WhatsApp permite «escribiendo…» en la conexión actual? Se comprueba antes de la parte C.
- **decisión diferida** — cuánto cuestan los mensajes extra según el país; lo revisa el responsable con Meta.

## Revisions

- 2026-12-31 — el responsable pide que «Duplicar» y «Borrar» no queden escondidos en «Más opciones»: van en un menú de tres puntos (lista y ficha).
- 2026-12-31 — recuerda la regla de un solo agente por número. Ya la garantiza la base de datos (`AiAgentChannel.channelId` es la clave).
