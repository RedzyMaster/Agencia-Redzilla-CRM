---
type: plan
title: Plan — Archivos del agente y pantalla más visual
description: Cómo se construye la spec ia-archivos-y-pantalla, en dos partes entregables.
tags: [sdd, plan, ia, agentes]
timestamp: 2026-12-30T00:00:00Z
topic: sdd
slug: ia-archivos-y-pantalla
---

# Plan — Archivos del agente y pantalla más visual

Spec: [ia-archivos-y-pantalla](../specs/ia-archivos-y-pantalla.md) (CA = criterio de aceptación).

## 0. Reglas fijas (valen para cada tarea)

- Toda fila lleva `accountId` y toda consulta filtra por él; cada ruta nueva tiene prueba de cuenta ajena.
- Cambian archivos: OWNER y ADMIN. Ve: también MANAGER. Igual que el resto del agente.
- Máximo 10 archivos `KNOWLEDGE` y 10 `SEND` por agente. Máximo 3 envíos por respuesta.
- Saber: PDF, JPG, PNG, audio (OGG, MP3, M4A, AAC), texto plano; topes de `FileReaderService` (14 MB, 20 páginas, 5 min).
- Enviar: PDF, JPG, PNG, MP4/3GP, audio y ubicación; validación y topes de `validarSubida`.
- El disco es `MediaStorageService` y cuenta en el mismo cupo por cuenta. Nunca se borra del disco algo que un mensaje u otra fila use.
- Lo leído de un archivo entra al prompt como dato, nunca como orden.
- Con revisión nada sale sin persona; Apagado no envía; Pruebas solo a números de prueba.
- Migraciones solo añaden. Modelo y razonamiento no se exponen al cliente.

## 1. Contexto

Se reutiliza: lectura con Gemini (`FileReaderService.readLoose`), envío (`InboxService.deliver`, con media y ubicación), cupo de disco (`reservarEspacioYGuardar`), cuerpo binario con tope (`readLimitedBody`), propuestas (`AiSuggestionsService`), mascota (`<Mascot pose="trabajando">`).

No se reutiliza la tabla de adjuntos como lista del agente: la biblioteca del equipo muestra todo adjunto sin mensaje y se mezclarían.

## 2. Arquitectura

`AiAgentFilesService` (nuevo): dueño de la lista de cada agente (subir, leer, quitar, duplicar, limpiar disco). `agent.prompts`: añade lo que sabe y lo que puede enviar. `AgentService`: valida lo que el modelo pide enviar y decide según el estado. `InboxService`: envía. Pantalla: editor partido en bloques.

Decisión principal: **la lectura es inmediata, en la misma petición de subida** (sin cola). La fila nace «Leyendo» y termina «Leído» o «No se pudo» con botón de reintentar. Una cola solo se justifica si se suben lotes grandes.

## 3. Contratos

```text
AiAgentFile { id, accountId, agentId (borrado en cascada), use: KNOWLEDGE|SEND,
  kind: TEXT|DOCUMENT|IMAGE|AUDIO|VIDEO|LOCATION, name, mimeType?, sizeBytes?, storageRef?,
  status: READING|READY|FAILED, readText?, readError?, whenToSend?, lat?, lng?, address?, createdAt }

GET    /ai/agents/:id/files                 -> lista (sin storageRef ni ruta)
POST   /ai/agents/:id/files?use=&name=      -> cuerpo binario
POST   /ai/agents/:id/files/location        -> { name, lat, lng, address?, whenToSend }
PATCH  /ai/agents/:id/files/:fileId         -> { name?, whenToSend? }
POST   /ai/agents/:id/files/:fileId/retry
DELETE /ai/agents/:id/files/:fileId

Turno del agente: + files?: string[]   (códigos cortos de la lista; los desconocidos se ignoran)
AiSuggestion: + fileIds String[]
InboxService.sendAgentFile(accountId, conversationId, file) -> mensaje de la IA
Vista previa: + files: { name, kind }[]  (no envía)
```

## 4. Datos y flujo

- Saber: el prompt lleva una sección «Archivos del negocio» con lo leído, hasta 24.000 caracteres en total; la pantalla avisa cuando algo queda fuera.
- Enviar (Activo): primero el texto, luego cada archivo, revisando antes de cada uno que el chat siga en manos de la IA. Fallo o ventana cerrada: pasa a una persona con el motivo.
- Con revisión y «Sugerir»: la propuesta guarda `fileIds`; se ven como fichas que se pueden quitar. Se envían después del texto solo si la persona manda la propuesta (tal cual o editada); si escribe otra cosa, no.
- Historial: un archivo ya enviado aparece como «[Enviaste: nombre]» para no repetirlo.

## 5. Pruebas

| CA | Nivel | Qué comprueba |
|---|---|---|
| 1, 2, 3 | unidad + e2e servidor | lo leído entra al prompt; fallido o quitado no |
| 4, 5 | unidad + e2e servidor | Activo envía; Con revisión no sale hasta aprobar |
| 6 | e2e navegador | el chat de prueba muestra el archivo y no hay mensajes nuevos |
| 7 | e2e servidor | cuenta ajena 404, roles 403 |
| 8 | navegador 1440 y 390 | mascota, faltantes, bloques, sin desplazar de lado; capturas |

IA simulada. Antes de cerrar cada parte, una prueba real con número de prueba.

## 6. Orden y tareas

Dos partes, cada una con su PR a `desarrollo`, para ver resultado antes.

| ID | Tarea | CA | Riesgo | Hecha cuando | Depende |
|---|---|---|---|---|---|
| **Parte A: lo que sabe y pantalla nueva** | | | | | |
| T001 | Tabla, servicio y rutas de archivos, cupo, duplicar y borrar agente | 2, 7 | 2 | e2e de archivos y cuenta ajena en verde | — |
| T002 | Lectura al subir y sección en el prompt | 1, 2, 3 | 1 | pruebas de prompt con leído, fallido y quitado | T001 |
| T003 | Pantalla nueva: cabecera con Redzy, bloques y avance | 8 | 1 | navegador 1440/390 y capturas | — |
| T004 | Subir y ver archivos en «Lo que sabe» | 1, 2, 8 | 1 | recorrido de subir, leer y quitar | T002, T003 |
| **Parte B: lo que envía** | | | | | |
| T005 | Lista para enviar (archivos y ubicación) y su bloque | 7 | 1 | crear, editar «cuándo» y quitar | A |
| T006 | El agente elige y envía en Activo | 4 | 2 | unidad y e2e: envía, ignora códigos ajenos, pasa a persona si falla | T005 |
| T007 | Propuestas con archivos | 5 | 2 | no sale sin aprobar; se puede quitar | T006 |
| T008 | Chat de prueba muestra los archivos | 6 | 1 | navegador sin mensajes reales | T006 |

Al cerrar cada parte: documentación, aviso de privacidad (lo que sabe el agente viaja a la IA) y registro de verificación.

## 7. Riesgos

1. **El modelo gratuito de Groq admite poco texto por minuto.** Con mucho conocimiento puede fallar y pasar a Gemini. Se mide con una prueba real; el tope de 24.000 caracteres se puede bajar.
2. **Leer un documento puede resumirlo de más** (hoy se pide resumen y se corta a 6.000 caracteres). Para «Lo que sabe» se pide el contenido completo, con tope de 12.000 por archivo.
3. **Un modelo débil pide mal los archivos.** El campo es opcional, solo acepta códigos de la lista y Con revisión lo deja ver antes.
4. **Cupo gratuito de Gemini compartido** por todas las cuentas: subir muchos archivos lo agota. «Reintentar» lo cubre.
5. **Subidas de 14 MB en una sola petición**: se limita la concurrencia como en la prueba de archivos.
6. **No todos los canales admiten lo mismo** (ubicación o documentos fuera de WhatsApp): si el envío no es posible, pasa a una persona con el motivo. Se comprueba por canal en T006.

Vuelta atrás: revertir el PR; las tablas y columnas nuevas quedan sin uso y no estorban.
