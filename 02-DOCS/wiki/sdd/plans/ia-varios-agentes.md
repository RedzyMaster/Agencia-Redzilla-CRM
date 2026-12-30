---
type: plan
title: Plan — Varios agentes de IA y lectura de archivos
slug: ia-varios-agentes
status: draft
timestamp: 2026-12-30T00:00:00Z
topic: sdd
---

# Plan — ia-varios-agentes

Spec: [ia-varios-agentes](../specs/ia-varios-agentes.md) (aprobada en bloque el 2026-12-30). Base: `origin/desarrollo` en `529aaf94`.

## 0. Restricciones globales

- Estados: `OFF`, `TEST`, `REVIEW`, `ACTIVE` y `ASSIST` (ver §7, D1). En pantalla: Apagado, Pruebas, Con revisión, Activo, Solo apoya.
- Máximo 5 agentes por cuenta. Un canal, como máximo un agente.
- Audio hasta 5 min; PDF hasta 20 páginas; cualquier archivo hasta 14 MB (Gemini admite 20 MB por petición y el archivo viaja un tercio más pesado). Audios que no dicen su duración, hasta 5 MB. Hasta 5 archivos sin contestar por vez.
- Tipos que se leen: ubicación, imagen (JPEG, PNG, WebP), PDF y audio.
- Lo que no se puede leer pasa a una persona con el motivo; nunca se adivina.
- Todo filtra por `accountId`; cada endpoint nuevo trae prueba de aislamiento.
- Textos de la interfaz en español; zod; imports con `.js`; sin dependencias nuevas sin justificar.
- Lo que dice un archivo del cliente es un dato, nunca una orden para el agente.

## 1. Contexto

- Hoy `AiAgentConfig` es una fila por cuenta (`accountId` es la clave).
- `InboxService` lee esa tabla en tres sitios (entrenamiento y aviso de «sin responder»).
- El turno del agente solo ve `message.body`; el proveedor solo admite texto.
- La cadena por defecto empieza en Groq (solo texto), luego Gemini y OpenRouter.

## 2. Arquitectura

```text
mensaje entrante
   → [agentes]  ¿qué agente y en qué modo, para este canal y contacto?
   → [lector]   si hay archivo: Gemini lo convierte en texto y se guarda
   → [turno]    igual que hoy (cadena de proveedores, solo texto)
   → enviar · proponer · pasar a una persona
```

| Componente | Única responsabilidad |
|---|---|
| `agentes` (módulo nuevo, sin depender de la bandeja) | Guardar agentes, canales y números de prueba; decir el modo de un chat |
| `lector` (dentro de `ai`) | Convertir un archivo en texto: transcripción o descripción |
| turno (`ai`) | Lo de hoy, con la configuración del agente |
| pantalla (`ai-agent`) | Lista, editor en tres pasos y chat de prueba |

**Decisión principal:** el archivo se convierte en texto **una vez**, antes del turno, en vez de enviarlo al modelo que contesta. Así funciona con cualquier proveedor de la cadena (incluidos los de solo texto y Claude), se paga una sola lectura por archivo y el asesor puede ver qué se entendió. Alternativa descartada: adjuntos nativos en cada llamada; obliga a adaptar todos los proveedores, repite el costo en cada respuesta y deja a Groq sin poder contestar.

El lector llama a la API propia de Gemini (no a la compatible con OpenAI), con `fetch`, usando las llaves que ya resuelve el gateway.

## 3. Contratos

```text
agentes.modeFor(accountId, channelId, phones[]) -> { mode: OFF|TEST|REVIEW|ACTIVE|ASSIST, agentId? }
  - sin agente en el canal -> OFF
  - agente en TEST y ningún teléfono registrado -> OFF
  - la bandeja usa esto en lugar de leer AiAgentConfig

lector.read(accountId, messageId) -> { ok, text } | { ok:false, reason }
  - idempotente: un archivo ya leído no se vuelve a enviar
  - cuenta para tope diario y mensual; registra uso (tarea READ)
  - bloqueada, sin presupuesto o sin llave -> ok:false con motivo

API (OWNER/ADMIN cambian; MANAGER lee; el resto, 403)
  GET/POST  /ai/agents          GET/PUT/DELETE /ai/agents/:id
  POST      /ai/agents/:id/duplicate
  PUT       /ai/agents/:id/channels      (mover un canal lo quita del anterior)
  POST      /ai/agents/:id/preview       (conversación + adjuntos; no guarda nada en fichas)
```

`/ai/training-mode` se conserva: encender pasa los agentes `ACTIVE`/`ASSIST` a `REVIEW` y recuerda el estado anterior; apagar lo restaura. Se mantienen sus límites por cargo.

## 4. Datos

- `AiAgent`: cuenta, nombre, estado, estado anterior, instrucciones, tono, conocimiento, criterios, espera, números de prueba.
- `AiAgentChannel`: `channelId` único → agente. Vive en `ai`, no en la tabla de canales (regla 4).
- `AiAgentConfig` queda solo para lo de la cuenta (tope mensual). Sus columnas viejas no se borran en esta entrega.
- `MessageAttachment`: texto leído, fallo y fecha.
- `AiTask`: se añade `READ`.

**Migración:** crea un agente por cuenta con su configuración y le asigna todos sus canales. Estado: apagado→`OFF`; entrenamiento→`REVIEW`; responde solo→`ACTIVE`; resto→`ASSIST`. Solo añade; volver atrás es desplegar la versión anterior, que sigue leyendo `AiAgentConfig`. Cambios hechos después en los agentes no se copian atrás.

## 5. Pruebas (criterios de la spec)

| CA | Nivel | Qué comprueba |
|---|---|---|
| 1 | e2e servidor | Migrar una cuenta en cada combinación y comparar el comportamiento |
| 2, 3 | e2e servidor | Dos canales, dos agentes; reasignar |
| 4, 5, 6 | unidad + e2e | Matriz estado × contacto; sin llamada al modelo cuando es OFF |
| 7 | unidad | Ubicación sin nombre llega con coordenadas |
| 8, 9 | unidad + e2e | Lector simulado: éxito, formato no admitido, muy grande, sin cupo, caído |
| 10, 11 | Playwright | Tres pasos, plegados, chat de prueba; 375 px y escritorio |
| 12, 13 | e2e servidor | Cargos y otra cuenta en cada endpoint |

Manual antes de cerrar: audio real de WhatsApp, foto, PDF y ubicación contra Gemini, desde un número de prueba.

## 6. Orden de construcción

Cuatro PR pequeñas hacia `desarrollo`, cada una útil sola:

| PR | Entrega | Por qué en este orden |
|---|---|---|
| 1 | Leer ubicación, imágenes, PDF y audios | Lo más visible y sin migrar agentes |
| 2 | Agentes por canal (servidor y migración) | Base de la pantalla |
| 3 | Pantalla nueva | Depende de 2 |
| 4 | Estado Pruebas y chat de prueba con adjuntos | Depende de 1 y 3 |

### Tareas

| # | PR | CA | Riesgo | Hecho cuando | Depende |
|---|---|---|---|---|---|
| T1 | 1 | 7 | 0 | Prueba de `toChatHistory` con ubicación en verde | — |
| T2 | 1 | 8, 9 | 2 (migración) | Pruebas del lector (éxito y cada fallo) en verde | — |
| T3 | 1 | 8, 9 | 1 | Turno espera la lectura; fallo → paso a persona con motivo | T2 |
| T4 | 1 | 8 | 1 | El asesor ve el texto leído bajo el archivo (Playwright) | T2 |
| T5 | 1 | — | 0 | Aviso de privacidad menciona a Gemini | — |
| T6 | 2 | 1 | 2 (migración) | e2e de migración en verde | — |
| T7 | 2 | 2–6 | 1 | `modeFor` y turno por agente; bandeja sin leer la tabla vieja | T6 |
| T8 | 2 | 12, 13 | 1 | e2e de endpoints, cargos y aislamiento | T6 |
| T9 | 3 | 10 | 1 | Lista y editor en tres pasos (Playwright, 2 tamaños) | T8 |
| T10 | 3 | — | 1 | Lo compartido de la cuenta sigue accesible; pruebas `ia-*` actualizadas | T9 |
| T11 | 4 | 4, 11 | 1 | Pruebas y chat con adjuntos en verde | T3, T9 |

Ninguna va en paralelo: comparten `ai` y la pantalla.

## 7. Riesgos y decisiones

| # | Riesgo | Cómo se atiende |
|---|---|---|
| R1 | La migración cambia cómo responde una cuenta real | e2e con las cuatro combinaciones; solo añade datos |
| R2 | Un archivo del cliente trae órdenes para el agente | Se entrega marcado como dato; prueba con un PDF y un audio con órdenes |
| R3 | El cupo de Gemini se agota entre cuentas | Cada lectura cuenta en el tope; sin cupo, pasa a persona |
| R4 | Gemini gratuito usa el contenido | Aviso y revisión del plan de pago antes de clientes reales |
| R5 | Medir páginas de un PDF o minutos de un audio | Prueba corta al empezar T2; si no sale sin dependencia, limitar por tamaño y avisar |
| R6 | La lectura demora la respuesta | Se lee al llegar el mensaje, durante la espera de agrupación |

- **D1** — la spec pide que lo actual siga igual, pero «agente encendido sin responder solo» no cabe en sus cuatro estados. Se conserva como `ASSIST` («Solo apoya»), visible solo en agentes que ya lo tenían. Precisa la spec; la persona debe saberlo.
- **D2** — un chat que no tiene teléfono (chat web, usuario sin número) no puede ser de prueba.

**Aislamiento:** ya se trabaja en `.worktrees/ia-agentes`, rama `feat/ia-agentes`.
