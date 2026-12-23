---
type: spec
title: Spec — Redzy asistente, entrega 1: preguntar
description: QUÉ y POR QUÉ de que Redzy responda preguntas y dé estadísticas de la cuenta.
tags: [sdd, spec, redzy]
timestamp: 2026-12-22T00:00:00Z
topic: sdd
slug: redzy-preguntar
status: draft
branch: feat/redzy-asistente
---

# Spec — Redzy asistente, entrega 1: preguntar

> Slug: `redzy-preguntar` · Status: draft · Created: 2026-12-22
> Inherits: [constitution](../constitution.md) · módulo M9 (`etapa-01-prd.md`).
> Es la primera de cuatro entregas aprobadas en el chat el 2026-12-22: 1) preguntar, 2) el día a día, 3) campañas y automatizaciones, 4) configuración.

## Problem & why

La persona le pregunta a Redzy «dígame las conversaciones de hoy» y Redzy solo pide más datos. No puede consultar casi nada, y cuando algo no lo sabe hacer no lo dice. Quien lo usa concluye que no sirve.

## Cost of not building it

Redzy es parte de lo que se vende. Si no contesta preguntas básicas sobre el negocio, el cliente en prueba deja de usarlo en el primer intento.

## The cheapest alternative

Botones fijos en el panel («Conversaciones de hoy», «Sin responder») sin entender frases. Resuelve las dos preguntas más comunes, pero no las demás ni las variaciones («¿y ayer?»).

## Goals

- La persona pregunta con sus palabras y recibe la respuesta con datos reales de su cuenta.
- Cuando Redzy no sabe hacer algo, lo dice y muestra qué sí puede.
- Redzy entiende la pregunta siguiente sin que se repita todo («¿y en los últimos 7 días?»).

## Non-goals / out of scope

- Cambiar, enviar, borrar o configurar algo nuevo (entregas 2 a 4). Las acciones que Redzy ya hace siguen igual.
- Pagos, contraseñas, llaves y borrados definitivos: quedan manuales en todas las entregas.
- Leer o resumir lo que dicen los mensajes de un chat.
- Gráficas, exportar archivos, informes programados y guardar el historial de charlas con Redzy.
- Cifras que la pantalla de Informes y las demás pantallas no calculan hoy.

## Users & context

Dueño, administrador, gerente y asesor, muchas veces desde el celular, que quieren saber qué pasa sin recorrer pantallas. El observador no usa Redzy (igual que hoy).

## What the user can do

Con sesión abierta, preguntar por:

1. **Conversaciones:** las de hoy, las sin responder, las sin leer, las vencidas, las sin asignar y las que piden asesor.
2. **Informes** de hoy, 7 o 30 días: contactos nuevos, conversaciones, tiempo de primera respuesta, ventas ganadas y embudo.
3. **Equipo:** conversaciones, tiempos y ventas por asesor.
4. **Contactos:** cuántos hay, con qué etiqueta o estado, y buscar uno por nombre o teléfono.
5. **Seguimientos:** vencidos y de hoy, con nombre.

## What result they get

Una frase corta, las cifras y, cuando son personas o chats, una lista de hasta 10 con botón para abrir cada uno, más «ver todos». Referencia de la respuesta:

> «Hoy escribieron 8 personas. 3 siguen sin respuesta.»
> • María Fernanda · hace 10 min · sin responder · [Abrir]
> • Carlos Pérez · hace 1 h · respondida · [Abrir]
> [Ver todas en la Bandeja]

Preguntar no pide «Sí, hazlo».

## What it must respect

- Cada cuenta ve solo lo suyo (regla 7).
- Cada persona ve solo lo que ya puede ver en la plataforma: el asesor, sus chats, contactos, seguimientos y cifras.
- Las cifras son las mismas que muestran Informes y la Bandeja para el mismo periodo.
- Las cifras las calcula la plataforma; la IA solo entiende la pregunta y nunca inventa un número.
- A la IA no se le mandan nombres, teléfonos ni mensajes de clientes para responder.
- El tope diario y la llave propia de IA de cada cuenta siguen valiendo.
- Lo que Redzy ya hace y su «Deshacer» siguen funcionando igual.

## How it proves it

Una prueba automática por criterio: del servidor (incluida otra cuenta y el rol asesor) y de pantalla en los anchos de celular y escritorio. Además, una tanda de frases reales probada con la IA real antes de publicar, con lo que contestó cada una guardado en la verificación.

## Behaviour

- Camino normal: pregunta → respuesta con datos; el panel queda listo para la siguiente.
- Seguimiento: la pregunta siguiente hereda el tema; cerrar el panel o tocar «Cancelar» empieza de cero.
- Sin datos: lo dice («Hoy no ha escrito nadie»), no pide más información.
- Pregunta ambigua: hace una sola pregunta concreta con opciones.
- Fuera de lo que sabe: «Eso todavía no lo hago», con ejemplos de lo que sí.
- Rol sin permiso: dice que su rol no lo permite, sin mostrar cifras.
- Sin IA disponible o tope agotado: el mensaje de hoy.

## Acceptance criteria

- Given chats con mensajes de clientes hoy, When pregunta «dígame las conversaciones de hoy», Then ve cuántas son, cuántas sin respuesta y la lista, sin que le pidan más datos.
- Given ningún mensaje hoy, When hace esa pregunta, Then lee que hoy no ha escrito nadie.
- Given un asesor, When pide las conversaciones o un informe, Then solo ve lo asignado a él.
- Given un asesor, When pide las cifras de otro asesor, Then lee que su rol no lo permite.
- Given otra cuenta, When pregunta lo mismo, Then no aparece ningún dato de esta.
- Given un informe de 7 días, When lo pide a Redzy, Then las cifras coinciden con la pantalla de Informes.
- Given que acaba de pedir el informe de hoy, When escribe «¿y en 7 días?», Then recibe el mismo informe de 7 días.
- Given una petición que Redzy no sabe hacer, When la envía, Then lee que todavía no lo hace y ve ejemplos, sin pedir más datos.
- Given una respuesta con lista, When toca «Abrir», Then llega a ese chat o contacto.

## Points to clarify

- **pregunta abierta** — ¿«Conversaciones de hoy» son las personas que escribieron hoy, o también a las que se les escribió hoy?
- **suposición tomada** — cada pregunta cuenta como un uso de IA de la cuenta. *Base:* así funciona hoy pedirle algo a Redzy. *Riesgo:* un cliente con tope bajo lo agota preguntando.
- **suposición tomada** — el observador sigue sin Redzy. *Base:* decisión de D1. *Riesgo:* si debe consultar, cambian los roles.
- **decisión diferida** — resumir lo que dice un chat; va en una entrega posterior.
