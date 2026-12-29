---
type: spec
title: Spec — Redzy asistente, entrega 1: preguntar, en un chat moderno
description: QUÉ y POR QUÉ de que Redzy responda preguntas y dé estadísticas de la cuenta, en un chat moderno.
tags: [sdd, spec, redzy]
timestamp: 2026-12-22T00:00:00Z
topic: sdd
slug: redzy-preguntar
status: approved
branch: feat/redzy-asistente
---

# Spec — Redzy asistente, entrega 1: preguntar, en un chat moderno

> Slug: `redzy-preguntar` · Status: approved · Created: 2026-12-22
> Aprobada por la persona responsable el 2026-12-28, punto por punto en el chat: «Sí, lo apruebo».
> Inherits: [constitution](../constitution.md) · módulo M9 (`etapa-01-prd.md`).
> Es la primera de cinco entregas acordadas en el chat: 1) preguntar, en un chat moderno; 2) Redzy con movimiento 3D y voz; 3) el día a día; 4) campañas y automatizaciones; 5) configuración.

## Problem & why

La persona le pregunta a Redzy «dígame las conversaciones de hoy» y Redzy solo pide más datos. No puede consultar casi nada, y cuando algo no lo sabe hacer no lo dice. Además, el panel muestra un solo intercambio a la vez y se ve como un formulario, no como un asistente. Quien lo usa concluye que no sirve.

## Cost of not building it

Redzy es parte de lo que se vende, y la persona responsable lo define como el diferencial del producto. Si no contesta preguntas básicas sobre el negocio, el cliente en prueba deja de usarlo en el primer intento.

## The cheapest alternative

Botones fijos en el panel («Conversaciones de hoy», «Sin responder») sin entender frases. Resuelve las dos preguntas más comunes, pero no las demás ni las variaciones («¿y ayer?»), y deja el panel con el aspecto de hoy.

## Goals

- La persona pregunta con sus palabras y recibe la respuesta con datos reales de su cuenta.
- Cuando Redzy no sabe hacer algo, lo dice y muestra qué sí puede.
- Redzy entiende la pregunta siguiente sin que se repita todo («¿y en los últimos 7 días?»).
- Entiende el periodo y los filtros dichos con palabras, sin obligar a una frase exacta.
- También responde por la actividad: qué hicieron la IA, Redzy y el equipo.
- Hablar con Redzy se ve y se siente como un chat moderno: la conversación queda a la vista, las cifras se leen de un vistazo y hay atajos para seguir preguntando.

## Non-goals / out of scope

- Redzy en 3D con movimiento y su voz hablada (entrega 2). Aquí aparece con las imágenes que ya existen.
- Cambiar, enviar, borrar o configurar algo nuevo (entregas 3 a 5). Las acciones que Redzy ya hace siguen igual.
- Pagos, contraseñas, llaves y borrados definitivos: quedan manuales en todas las entregas.
- Leer o resumir lo que dicen los mensajes de un chat.
- Gráficas, exportar archivos, informes programados y guardar en el servidor las charlas con Redzy.
- Cifras que la pantalla de Informes y las demás pantallas no calculan hoy, con dos excepciones que son el motivo de esta entrega: cuántas personas escribieron en el periodo y a cuántas les escribió el negocio sin que ellas hayan escrito.
- Cambiar el aspecto de cualquier otra pantalla. El botón que abre a Redzy queda como está.
- Que Redzy avise o escriba por su cuenta, sin que le pregunten.

## Users & context

Dueño, administrador, gerente y asesor, muchas veces desde el celular, que quieren saber qué pasa sin recorrer pantallas. El observador no usa Redzy (igual que hoy).

## What the user can do

Con sesión abierta, preguntar por:

1. **Conversaciones:** quiénes escribieron en el periodo, y las que están sin responder, sin leer, vencidas, sin asignar o pidiendo asesor.
2. **Informes:** contactos nuevos, conversaciones nuevas, tiempo de primera respuesta, ventas ganadas y embudo.
3. **Equipo:** conversaciones, tiempos y ventas por asesor.
4. **Contactos:** cuántos hay, con qué etiqueta o estado, y buscar uno por nombre o teléfono.
5. **Seguimientos:** vencidos, de hoy y próximos (los que vencen después de hoy), con nombre.
6. **Actividad:** qué hizo la IA, qué hizo Redzy y qué hizo el equipo (quién cambió qué).

**Resumen del día.** «¿Cómo va el día?» junta en una sola respuesta lo principal de hoy: cuántas personas escribieron, cuántas siguen sin respuesta, los seguimientos vencidos y los de hoy, los contactos nuevos y las ventas ganadas. Reemplaza al resumen corto que Redzy da hoy.

**Periodos.** Las preguntas sobre lo que pasó en un tiempo (quiénes escribieron, informes, equipo y actividad) aceptan el periodo con palabras: hoy, ayer, esta semana, la semana pasada, este mes, el mes pasado, los últimos N días o entre dos fechas. Sin periodo, se entiende hoy. Redzy siempre dice qué periodo usó. El periodo más largo es de 12 meses, y uno que termina en el futuro se corta en hoy.

**Pendientes.** Las preguntas sobre cómo están las cosas ahora (sin responder, sin leer, vencidas, sin asignar, pidiendo asesor, cuántos contactos hay y los seguimientos) responden con todo lo que está así en este momento, venga del día que venga, igual que la Bandeja, Contactos y Seguimientos. No toman «hoy» por defecto.

**Combinaciones.** Se pueden juntar filtros que la plataforma ya tiene: periodo, asesor, etiqueta, canal y estado. En «las conversaciones de esta semana de Camilo sin responder», el periodo dice cuándo escribió el cliente y «sin responder» dice cómo está el chat ahora.

**El chat.** La persona ve la conversación completa en orden, toca una pregunta sugerida en vez de escribirla, sigue preguntando sobre lo mismo y empieza una conversación nueva cuando quiera. Escribe o dicta, como hoy.

## What result they get

Una frase corta, las cifras y, cuando son personas o chats, una lista de hasta 10 con botón para abrir cada uno. Debajo, atajos para la pregunta siguiente. Referencia de la respuesta:

> «Hoy te escribieron 8 personas y 3 siguen sin respuesta. Aparte, a 2 les escribió el negocio y no han escrito en este periodo.»
> Periodo: hoy, martes 15 de diciembre
> • Luisa Gómez · espera hace 1 h 12 min · [Abrir]
> • Carlos Pérez · espera hace 25 min · [Abrir]
> • María Fernanda Ríos · respondida · [Abrir]

**Orden de las listas.** Primero lo que espera: el chat que más lleva sin respuesta, el seguimiento más vencido. En lo demás, lo más reciente primero.

**Más de 10.** «Ver todos» lleva a la pantalla que ya muestra esa misma lista (por ejemplo, la Bandeja en «Sin responder»). Cuando ninguna pantalla puede mostrar esa misma lista con los filtros que tiene hoy, el chat ofrece «Ver más» y sigue la lista ahí mismo, de 10 en 10.

Preguntar no pide «Sí, hazlo».

**Referencia visual.** La pantalla coincide con el boceto [redzy-preguntar-boceto.html](redzy-preguntar-boceto.html): al abrir, una respuesta con datos, y seguir la conversación con una acción por aprobar. Redzy tiene su propio escenario oscuro, con el estilo de la pantalla de ingreso: su nombre escrito como logo con el sello «IA», su imagen grande con un globo de saludo al abrir, y una cabecera compacta con su imagen y su estado durante la conversación. La persona responsable aprobó el boceto el 2026-12-28. El boceto manda en el aspecto; sus nombres, cifras y frases son de ejemplo, y en eso manda esta spec.

## What it must respect

- Cada cuenta ve solo lo suyo (regla 7).
- Cada persona ve solo lo que ya puede ver en la plataforma: el asesor, sus chats, contactos, seguimientos y cifras.
- Las cifras son las mismas que muestran Informes, la Bandeja, Contactos y Seguimientos; en los periodos que Informes no tiene (ayer, semana, mes, fechas) se calculan igual, solo cambia el rango.
- Cada cifra lleva el nombre que ya tiene en su pantalla, y un mismo nombre nunca se usa para dos cuentas distintas. «Te escribieron» cuenta a las personas que escribieron en el periodo, aunque su chat venga de antes; la cifra de Informes cuenta los chats que empezaron en el periodo y se muestra con el nombre de esa pantalla. «Siguen sin respuesta» usa la misma regla de «Sin responder» de la Bandeja. «Les escribió el negocio» cuenta a quienes el negocio les escribió en el periodo sin que ellas hayan escrito en él; las difusiones no cuentan. La respuesta del periodo muestra «Te escribieron», «Siguen sin respuesta» y «Ya respondidas», que es la resta de las dos; «Sin responder», a secas, queda para la cifra de la Bandeja.
- **Qué cuenta en las cifras de un periodo.** Esta tabla es la única referencia para «Te escribieron», «Siguen sin respuesta», «Les escribió el negocio» y la lista que va debajo:

  | Caso | ¿Cuenta? |
  | --- | --- |
  | Mensaje escrito por el cliente en el periodo | Sí. Se cuentan personas distintas, no chats ni mensajes. |
  | Nota interna | No. |
  | Llamada, entrante o saliente | No: llamar no es escribir. |
  | Chat ya resuelto | Sí. |
  | Chat que quien pregunta archivó | Sí: archivar es ordenar la bandeja, no que no haya pasado. |
  | Chat eliminado, o de un contacto bloqueado | No: ya no se puede ver. |
  | Chat de otro asesor, cuando pregunta un asesor | No, y nunca se mira. |
  | Historial importado al conectar un canal | No cuenta como «te escribieron» ni como «les escribió el negocio». Sí impide decir que esa persona «no ha escrito». |
  | Mensaje del negocio que no salió (fallido o pendiente), o de una difusión | No cuenta como «les escribió el negocio». |
  | «Siguen sin respuesta» | Personas de la fila 1 con al menos uno de esos mismos chats esperando respuesta ahora. Es la regla de «Sin responder» de la Bandeja, aplicada a quienes escribieron en el periodo. La lista de abajo muestra chats y puede traer más renglones que esta cifra. |
  | «Ya respondidas» | «Te escribieron» menos «Siguen sin respuesta», en personas. En consulta: ver «Points to clarify». |

  «No ha escrito nadie» solo se dice cuando en el periodo no hay ningún mensaje de cliente que quien pregunta pueda ver, tampoco importado. Si lo único que hay es historial importado, Redzy lo dice aparte y con su cifra. Cuando la pregunta trae un canal, un responsable o una etiqueta, la regla se aplica dentro de ese filtro y la frase lo nombra («Hoy no ha escrito nadie por Instagram»).
  Lo pendiente sin periodo (sin responder, sin leer, vencidas) no usa esta tabla: sigue igual que la Bandeja, que no muestra lo archivado.
- Los días y semanas se cuentan en la zona horaria de la cuenta, como ya lo hace Informes. «Los últimos N días» se cuentan igual que en Informes. Los seguimientos «de hoy» son los mismos que muestra la pantalla de Seguimientos.
- La actividad del equipo (quién cambió qué) solo la ven dueño y administrador, y trae lo mismo que la pantalla de auditoría, ni más ni menos.
- Las cifras las calcula la plataforma; la IA solo entiende la pregunta y nunca inventa un número.
- Redzy responde solo con consultas de una lista cerrada que la plataforma conoce, igual que hoy con las acciones; la IA no puede pedir otra cosa.
- Para responder preguntas, a la IA le llega lo que la persona escribe y lo que Redzy entendió de las preguntas anteriores (tema, periodo y filtros). La plataforma nunca le manda datos de clientes sacados de la cuenta: ni nombres, teléfonos o mensajes, ni las listas de las respuestas.
- El tope diario y la llave propia de IA de cada cuenta siguen valiendo.
- Lo que Redzy ya hace y su «Deshacer» siguen funcionando igual, dentro del chat nuevo.
- El chat usa los colores, la letra y las piezas que la plataforma ya tiene, y el color de marca de cada cuenta. El escenario de Redzy es oscuro en tema claro y en tema oscuro; el resto del chat sigue el tema. En los dos, todo texto cumple el contraste de la regla 13.
- En celular (360 a 390 de ancho) nada se corta ni obliga a deslizar de lado, y todo lo que se toca mide al menos 44 px.
- Respeta «reducir movimiento» del aparato.
- La conversación vive solo en el navegador de la persona: no se guarda en el servidor y se borra al cerrar sesión, al cambiar de cuenta y cuando la sesión vence.

## How it proves it

Una prueba automática por criterio: del servidor (incluida otra cuenta y el rol asesor) y de pantalla en los anchos de celular y escritorio.

Además, antes de publicar, una tanda de al menos 60 frases reales probada con la IA real: varias formas de decir cada uno de los 6 temas, cada periodo y varias combinaciones de filtros. Se da por buena cuando ninguna frase devuelve datos de otro tema, periodo o filtro, y al menos 9 de cada 10 se entienden a la primera; las demás hacen una pregunta concreta o dicen «eso todavía no lo hago». Lo que contestó cada una queda guardado en la verificación.

Para el aspecto, capturas de la pantalla real en celular y computador puestas junto al boceto aprobado, guardadas en la verificación.

## Behaviour

- Al abrir: Redzy saluda y muestra preguntas sugeridas según el rol.
- Camino normal: pregunta → respuesta con datos debajo, en la misma conversación; la caja queda lista para la siguiente.
- Mientras busca: Redzy muestra que está trabajando y no se puede enviar otra pregunta.
- Dos preguntas en un mismo mensaje: responde la primera y avisa que la otra va aparte.
- Si la consulta falla: lo dice, deja reintentar y la conversación sigue ahí.
- Periodo de más de 12 meses: dice el máximo que admite, sin cifras.
- Redzy cambia de imagen según el momento: saluda, trabaja, celebra o atiende.
- Seguimiento: la pregunta siguiente hereda el tema; «Nueva conversación» empieza de cero.
- Cerrar el panel o ir a otra pantalla no borra la conversación; cerrar sesión o cambiar de cuenta sí.
- Más de 10 resultados: «Ver todos» o «Ver más», según el caso.
- Una acción propuesta se aprueba o se cancela dentro del chat; «Cancelar» descarta solo esa propuesta.
- Cuando Redzy pregunta un dato que falta, «Cancelar» suelta la pregunta y la conversación sigue.
- Un chat queda «sin responder» cuando el cliente escribe y ya lo atiende una persona, o la IA no le va a contestar (pausada en ese chat, apagada en la cuenta o solo proponiendo), tenga o no responsable. Cuenta igual en la Bandeja, en el tablero y para Redzy. Deja de estarlo cuando una persona o la IA le contesta; un mensaje automático de un flujo no cuenta como respuesta. El plazo de respuesta de un asesor corre desde que arranca su reloj, no desde una espera anterior sin nadie a cargo.
- Sin datos: lo dice («Hoy no ha escrito nadie»), no pide más información.
- Pregunta ambigua: hace una sola pregunta concreta con opciones.
- Fuera de lo que sabe: «Eso todavía no lo hago», con ejemplos de lo que sí. Lo mismo si la pregunta pide un filtro que ese tema no tiene: no responde a medias.
- Rol sin permiso: dice que su rol no lo permite, sin mostrar cifras.
- Sin IA disponible o tope agotado: el mensaje de hoy.

## Acceptance criteria

- **A1** — Given chats donde clientes escribieron hoy y chats donde hoy solo escribió el negocio, When pregunta «dígame las conversaciones de hoy», Then ve cuántas personas escribieron, cuántas siguen sin respuesta, aparte a cuántas les escribió el negocio sin que ellas hayan escrito en el periodo, y la lista con las sin respuesta primero, sin que le pidan más datos.
- **A2** — Given ningún mensaje hoy, When hace esa pregunta, Then lee que hoy no ha escrito nadie.
- **A3** — Given un chat abierto la semana pasada cuyo cliente escribió hoy, When pide las conversaciones de hoy y después el informe de hoy, Then la primera respuesta lo cuenta entre quienes escribieron, y el informe muestra la cifra de chats nuevos igual a la de Informes y con el nombre de esa pantalla.
- **A4** — Given chats sin responder de hoy y de días anteriores, When pregunta «las sin responder» sin decir periodo, Then ve todas y la cifra coincide con «Sin responder» de la Bandeja.
- **A5** — Given un asesor, When pide las conversaciones o un informe, Then solo ve lo asignado a él.
- **A6** — Given un asesor, When pide las cifras de otro asesor, Then lee que su rol no lo permite.
- **A7** — Given otra cuenta, When pregunta lo mismo, Then no aparece ningún dato de esta.
- **A8** — Given un informe de 7 días, When lo pide a Redzy, Then las cifras coinciden con la pantalla de Informes.
- **A9** — Given que acaba de pedir el informe de hoy, When escribe «¿y en 7 días?», Then recibe el mismo informe de 7 días.
- **A10** — Given chats de varios días, When pregunta «las conversaciones de esta semana», Then ve las de lunes a hoy y la respuesta nombra ese periodo.
- **A11** — Given chats de ayer y de hoy, When pregunta por «ayer», Then solo cuentan los de ayer según la zona horaria de la cuenta.
- **A12** — Given dos fechas, When pide un informe entre ellas, Then las cifras corresponden a ese rango.
- **A13** — Given chats de varios asesores, When pide «las de esta semana de Camilo sin responder», Then solo ve las que cumplen las tres condiciones.
- **A14** — Given un dueño, When pregunta «qué hizo el equipo hoy», Then ve la lista de cambios con quién y cuándo.
- **A15** — Given un gerente o asesor, When pregunta lo mismo, Then lee que su rol no lo permite.
- **A16** — Given tareas hechas por Redzy y chats resueltos por la IA, When un dueño, administrador o gerente pregunta qué hicieron en los últimos 7 días, Then ve esas cifras, iguales a las de Informes en 7 días.
- **A17** — Given un asesor, When pregunta qué hicieron la IA o Redzy, Then lee que su rol no lo permite.
- **A18** — Given un dueño, administrador o gerente, When pide las cifras del equipo de esta semana, Then ve conversaciones, tiempo de primera respuesta y ventas de cada asesor.
- **A19** — Given contactos con una etiqueta, When pregunta cuántos tiene con esa etiqueta, Then ve la cifra y la lista, y la cifra coincide con la de Contactos con ese filtro.
- **A20** — Given un contacto guardado, When lo busca por su nombre o por su teléfono, Then lo ve en la respuesta.
- **A21** — Given seguimientos vencidos, de hoy y próximos, When pregunta por sus seguimientos, Then ve los tres grupos con el nombre de cada contacto y las cifras coinciden con la pantalla de Seguimientos.
- **A22** — Given dos asesores llamados Camilo, When pide «las conversaciones de Camilo», Then Redzy pregunta cuál de los dos con sus nombres como opciones, y al tocar uno recibe la respuesta.
- **A23** — Given datos de hoy, When pregunta «¿cómo va el día?», Then ve en una sola respuesta cuántas personas escribieron, cuántas siguen sin respuesta, los seguimientos vencidos y de hoy, los contactos nuevos y las ventas ganadas, sin «Sí, hazlo».
- **A24** — Given una pregunta por un periodo de más de 12 meses, When la envía, Then lee cuál es el máximo y no ve cifras.
- **A25** — Given una petición que Redzy no sabe hacer, When la envía, Then lee que todavía no lo hace y ve ejemplos, sin pedir más datos.
- **A26** — Given la IA no disponible o el tope diario de la cuenta agotado, When envía una pregunta, Then ve el mismo aviso que hoy y ninguna cifra.
- **A27** — Given una respuesta con lista de clientes, When hace la pregunta siguiente, Then lo que recibe la IA no contiene nombres, teléfonos ni mensajes de esa lista.
- **A28** — Given una respuesta con lista, When toca «Abrir», Then llega a ese chat o contacto.
- **A29** — Given más de 10 resultados que una pantalla puede mostrar igual, When toca «Ver todos», Then llega a esa pantalla con la misma lista.
- **A30** — Given más de 10 resultados que ninguna pantalla puede mostrar igual, When toca «Ver más», Then ve los 10 siguientes en el chat.
- **A31** — Given el panel recién abierto, When no ha escrito nada, Then ve el saludo de Redzy y preguntas sugeridas, y ninguna es de algo que su rol no puede ver.
- **A32** — Given una pregunta sugerida, When la toca, Then se envía como si la hubiera escrito.
- **A33** — Given dos preguntas seguidas, When llega la segunda respuesta, Then la primera pregunta y su respuesta siguen a la vista más arriba.
- **A34** — Given una pregunta enviada, When Redzy aún no responde, Then ve una señal de que está trabajando en menos de 400 ms.
- **A35** — Given que tocó «Abrir» y volvió a Redzy, When se abre el panel, Then la conversación sigue ahí.
- **A36** — Given una conversación con respuestas, When toca «Nueva conversación», Then el chat queda limpio y la pregunta siguiente no hereda el tema.
- **A37** — Given una conversación con respuestas, When cierra sesión o la sesión vence, y otra persona entra en el mismo navegador, Then el chat de Redzy está vacío.
- **A38** — Given una conversación con respuestas, When la persona cambia a otra cuenta (también cuando soporte entra a una cuenta), Then el chat de Redzy está vacío y no queda a la vista ningún dato de la cuenta anterior.
- **A39** — Given una tarea que cambia algo, When Redzy la propone, Then la vista previa, «Sí, hazlo» y «Deshacer» funcionan dentro del chat igual que hoy.
- **A40** — Given un celular de 360 de ancho, When recibe una respuesta con cifras y lista, Then nada se corta ni obliga a deslizar de lado y cada botón mide al menos 44 px.
- **A41** — Given la plataforma en tema oscuro, When abre el chat de Redzy, Then el escenario de Redzy sigue oscuro, el resto usa el tema oscuro y todo texto cumple el contraste AA.
- **A42** — Given una pregunta enviada, When Redzy aún no responde, Then el botón de enviar está apagado y no sale una segunda pregunta.
- **A43** — Given que la consulta falla, When Redzy lo avisa, Then la conversación sigue a la vista y «Reintentar» vuelve a preguntar lo mismo.
- **A44** — Given un mensaje con dos preguntas, When lo envía, Then recibe la respuesta de la primera y el aviso de que la otra va aparte.
- **A45** — Given el aparato con «reducir movimiento», When abre el chat y espera una respuesta, Then Redzy no flota y los puntos de «Trabajando…» no se mueven.
- **A46** — Given los cuatro momentos (al abrir, mientras busca, al responder y al terminar una tarea), When se mira a Redzy, Then su imagen es saluda, trabaja, atiende y celebra, en ese orden.
- **A47** — Given una cuenta con un color de marca claro, When abre el chat, Then el sello «IA» y todo texto sobre ese color cumplen el contraste AA.
- **A48** — Given tres personas que escribieron hoy y cuyos chats quien pregunta ya respondió y archivó, When pregunta por las conversaciones de hoy, Then lee que hoy le escribieron tres personas, y no que no ha escrito nadie.
- **A49** — Given un canal recién conectado cuyo historial importado trae mensajes de hoy de dos personas, y ningún mensaje nuevo, When pregunta por las conversaciones de hoy, Then no lee que no ha escrito nadie: lee que no hay mensajes nuevos y que hay dos personas en el historial importado.
- **A50** — Given una persona que solo llamó hoy y otra a la que hoy solo se le intentó escribir y el mensaje falló, When pregunta por las conversaciones de hoy, Then ninguna de las dos cuenta en «Te escribieron» ni en «Les escribió el negocio».
- **A51** — Given hoy solo escribió una persona, por WhatsApp, When pregunta por las conversaciones de hoy por Instagram, Then lee «Hoy no ha escrito nadie por Instagram.», y no «Hoy no ha escrito nadie.».
- **A52** — Given un chat sin responsable en el que la IA no va a contestar, When el cliente escribe, Then cuenta como «sin responder» en la Bandeja, en el tablero y para Redzy; y un chat que la IA está atendiendo no cuenta.
- **A53** — Given Redzy preguntó un dato que falta, When toca «Cancelar», Then la pregunta queda sin efecto, la conversación sigue a la vista y lo siguiente que escriba no se une a ella.

## Clarifications

Repaso del 2026-12-28, después de la aprobación. No hizo falta preguntar nada: cada punto tenía una opción claramente mejor y quedó anotado como suposición.

- ¿Quién empezó cada chat? → No existe ese dato. Se cuenta a quienes el negocio les escribió en el periodo sin que ellas escribieran, sin difusiones. *Por qué:* es exacto con lo que la plataforma guarda.
- ¿Qué trae «qué hizo el equipo»? → Lo mismo que la pantalla de auditoría. *Por qué:* la auditoría no anota respuestas de chat ni seguimientos cerrados.
- ¿Seguimientos «de hoy»? → Los mismos de la pantalla de Seguimientos. *Por qué:* la cifra debe coincidir con su pantalla.
- ¿Qué pasa con el resumen del día de hoy? → Pasa a ser una respuesta del chat, con seis cifras. *Por qué:* es la primera pregunta sugerida del boceto.
- ¿Dos preguntas en un mensaje? → Responde la primera y avisa. *Por qué:* una consulta por mensaje, de la lista cerrada.
- ¿Periodo máximo? → 12 meses; el que termina en el futuro se corta en hoy.
- ¿Y al cambiar de cuenta? → El chat se limpia, igual que al cerrar sesión. *Por qué:* hoy lo escrito se queda en pantalla al cambiar de cuenta.
- ¿Las preguntas sugeridas gastan IA? → No: solo lo escrito o dictado.
- ¿Un chat sin responsable en el que la IA no va a contestar cuenta como «sin responder»? → Sí, lo decidió la persona responsable. Cuenta desde el siguiente mensaje del cliente; los que ya estaban no se recalculan. *Por qué:* es un cliente al que nadie ha contestado.
- Fuera de alcance, para que nadie lo agregue: avisos por iniciativa de Redzy y cambios al botón que lo abre.

Cruce de artefactos del 2026-12-28 (`analysis/redzy-preguntar.md`): se agregaron A42 a A47 para conductas que ya estaban en «Behaviour» o en «What it must respect» y no tenían criterio (no enviar mientras busca, reintentar, dos preguntas, reducir movimiento, imagen según el momento, contraste con marca clara); A34 lleva el tope de 400 ms de la regla 14; A37 incluye la sesión vencida; se fijaron los nombres de las cifras del periodo y una sola redacción para «les escribió el negocio».

Construcción, 2026-12-28: la revisión independiente de la tarea que cuenta la actividad mostró que tres frases podían salir falsas (mensajes que no salieron, historial importado, chats archivados). Se corrigió y se agregaron cuatro suposiciones sobre qué cuenta cada cifra.

Revisión del criterio A1, 2026-12-28: el registro de revisiones avisó de objeciones distintas al mismo criterio en dos rondas seguidas. En lugar de otra corrección suelta, se escribió una tabla única de qué cuenta en las cifras de un periodo y se agregaron A48, A49 y A50.

Cierre de la revisión de las cifras, 2026-12-28: la tercera revisión independiente pasó sin defectos y dejó dos precisiones de redacción, ya incorporadas: «Siguen sin respuesta» cuenta personas (la lista, chats), y con un filtro la frase del cero lo nombra (A51). Queda una pregunta para la persona responsable: si se muestra «Ya respondidas».

Qué se hizo con cada punto de la lista de abajo: las suposiciones se validaron (siguen en pie: la persona responsable aprobó la spec con ellas, y tres se comprobaron en el código); las dos decisiones diferidas se dejaron como están; no había preguntas abiertas.

## Points to clarify

- **suposición tomada** — «las conversaciones del periodo» cuenta a las personas que escribieron en ese periodo, aunque su chat venga de antes; la respuesta dice aparte a cuántas les escribió el negocio sin que ellas hayan escrito en el periodo (las difusiones no cuentan). La cifra de Informes (chats que empezaron en el periodo) es otra y se muestra con su nombre. *Base:* quien pregunta «las conversaciones de hoy» quiere saber quién le escribió hoy; Informes cuenta solo los chats nuevos. *Riesgo:* si espera un solo número, se ajusta el texto.
- **suposición tomada** — las preguntas de pendientes (sin responder, vencidas, sin asignar y las demás) traen todo lo que está así ahora, no solo lo de hoy. *Base:* así la cifra coincide con la Bandeja. *Riesgo:* si espera solo lo de hoy, cambia un criterio.
- **suposición tomada** — con más de 10 resultados, «Ver todos» aparece solo cuando una pantalla ya puede mostrar esa misma lista; si no, el chat ofrece «Ver más». *Base:* esta entrega no cambia otras pantallas, y la Bandeja no filtra por periodo. *Riesgo:* si prefiere ir siempre a la pantalla, hay que darle filtro de periodo a la Bandeja en otra entrega.
- **suposición tomada** — el escenario de Redzy es oscuro también en tema oscuro, y el resto del chat sigue el tema. *Base:* el boceto aprobado solo muestra el tema claro, y la pantalla de ingreso es oscura siempre. *Riesgo:* si en tema oscuro se ve plano, se ajusta al construir con capturas.
- **suposición tomada** — la tanda con la IA real es de al menos 60 frases y pasa con 9 de cada 10 entendidas a la primera y ninguna respuesta equivocada. *Base:* cubre los 6 temas, los 8 periodos y las combinaciones con varias formas de decirlo. *Riesgo:* cada frase gasta un uso de IA de la cuenta de pruebas.
- **suposición tomada** — «esta semana» va de lunes a hoy y «este mes» del día 1 a hoy. *Base:* uso común en Colombia. *Riesgo:* si prefiere los últimos 7 días, cambia el rango.
- **suposición tomada** — la actividad de la IA y de Redzy la ven dueño, administrador y gerente; el asesor no. *Base:* así lo muestra hoy Informes.
- **suposición tomada** — cada pregunta escrita o dictada cuenta como un uso de IA de la cuenta; las preguntas sugeridas, los atajos y «Ver más» no gastan, porque la plataforma ya sabe qué consulta son. *Base:* así funciona hoy pedirle algo a Redzy. *Riesgo:* un cliente con tope bajo lo agota escribiendo preguntas.
- **suposición tomada** — el observador sigue sin Redzy. *Base:* decisión de D1. *Riesgo:* si debe consultar, cambian los roles.
- **suposición tomada** — la conversación se conserva al cerrar el panel y al cambiar de pantalla, hasta tocar «Nueva conversación», recargar la página o cerrar sesión. *Base:* «Abrir» lleva a otra pantalla y al volver debe seguir ahí. *Riesgo:* si prefiere que cada apertura empiece limpia, cambian dos criterios.
- **suposición tomada** — las preguntas sugeridas son fijas por rol y por tipo de respuesta; no las inventa la IA. *Base:* así no gastan IA ni ofrecen algo que el rol no puede ver.
- **suposición tomada** — el logo de «Redzy» del chat se escribe con la letra de títulos de la plataforma, gruesa e inclinada, más el sello «IA»; no es un logo dibujado aparte. *Base:* en el proyecto solo existe el logo de Redzilla, no uno de Redzy, y el boceto aprobado lo muestra así. *Riesgo:* si hay un logo oficial de Redzy, reemplaza al escrito.
- **suposición tomada** — el asistente se llama Redzy y usa su imagen en todas las cuentas, también con marca blanca; de la cuenta solo toma el color. *Base:* así es el panel hoy. *Riesgo:* un cliente con marca blanca puede no querer la mascota de Redzilla.
- **suposición tomada** — el resumen del día pasa a ser una respuesta del chat con seis cifras y reemplaza al resumen corto que Redzy da hoy. *Base:* el boceto aprobado trae «Cómo va el día» como primera pregunta sugerida.
- **suposición tomada** — una pregunta por mensaje: si llegan dos, Redzy responde la primera y avisa. *Base:* la IA devuelve una sola consulta de la lista cerrada. *Riesgo:* quien junte dos preguntas debe mandar la segunda aparte.
- **suposición tomada** — el periodo más largo es de 12 meses. *Base:* Informes llega hoy a 30 días; un año alcanza sin consultas pesadas. *Riesgo:* si hace falta más, se amplía.
- **suposición tomada** — al cambiar de cuenta o vencer la sesión, el chat también se limpia. *Base:* hoy lo escrito en Redzy se queda en pantalla al cambiar de cuenta; con listas de clientes eso no puede pasar (regla 7).
- **suposición tomada** — «les escribió el negocio» son las personas a quienes el negocio les escribió en el periodo sin que ellas hayan escrito en él, sin contar difusiones. *Base:* la plataforma no guarda quién empezó cada chat; esto sí se sabe con exactitud. *Riesgo:* si se quiere otra cuenta, cambia la frase.
- **suposición tomada** — «qué hizo el equipo» trae lo que hoy registra la auditoría: etiquetas, contactos, embudo, difusiones, canales, plantillas, automatizaciones, equipo, integraciones, Redzy y cuenta. No trae quién respondió un chat ni quién cerró un seguimiento. *Base:* eso es lo que la plataforma anota hoy. *Riesgo:* si se espera lo otro, hay que empezar a anotarlo en otra entrega.
- **suposición tomada** — las pestañas del panel pasan a llamarse «Conversación» y «Lo que hizo Redzy», el saludo y los ejemplos cambian por los del boceto, y «Pedirle otra cosa» y «Ver lo que hice» desaparecen porque la caja de escribir y la pestaña «Lo que hizo Redzy» están siempre a la mano. *Base:* el boceto aprobado.
- **suposición tomada** — «siguen sin respuesta» se cuenta por chat: de quienes escribieron en el periodo, los que tienen ese mismo chat esperando. *Base:* así coincide con la lista que se muestra debajo y con «Ya respondidas». *Riesgo:* quien escribió hoy por un canal ya atendido y espera hace días por otro no cuenta aquí; sí sale en «Sin responder».
- **suposición tomada** — una llamada no cuenta como «te escribieron». *Base:* la frase dice escribir. *Riesgo:* si se quiere contar todo contacto del cliente, cambia la frase.
- **suposición tomada** — al asesor no se le muestra la nota «a N les escribió el negocio…». *Base:* solo ve sus chats; no puede saberse si la persona le escribió a otro asesor, y la frase podría ser falsa.
- **suposición tomada** — un mensaje que no salió (fallido o pendiente) y el historial importado no cuentan como «les escribió el negocio». *Base:* la persona no recibió nada nuevo del negocio en el periodo.
- **suposición tomada** — qué cuenta en las cifras de un periodo queda fijado en una sola tabla («What it must respect»). Reúne los supuestos de arriba sobre llamadas, «siguen sin respuesta», la nota del asesor y los mensajes que no salieron, y agrega dos cosas nuevas: lo que quien pregunta archivó sí cuenta, y el historial importado se dice aparte en vez de «no ha escrito nadie». *Base:* dos rondas de revisión independiente encontraron, una por una, frases que salían falsas porque la spec no decía qué chats cuentan. *Riesgo:* con periodo, la cifra de Redzy puede ser mayor que lo que se ve en la Bandeja, que no muestra lo archivado.
- **pregunta abierta** — ¿se muestra la cifra «Ya respondidas»? Es una resta, y lo que no «sigue sin respuesta» incluye chats que nadie contestó: los que atiende la IA si la IA no llegó a responder, y los que no tienen asesor en una cuenta con los tiempos de respuesta apagados (comprobado en el código: un chat solo queda «esperando» si lo atiende una persona o si esos tiempos están encendidos, que es lo que viene por defecto). *Recomendación:* quitarla y dejar «Te escribieron» y «Siguen sin respuesta». Mientras no se responda, se construye como dice esta spec.
- **suposición tomada** — con canal, responsable o etiqueta en la pregunta, las cifras y la frase del cero son de ese filtro, y la frase lo nombra. *Base:* así ninguna frase afirma algo de toda la cuenta cuando solo se miró una parte. *Riesgo:* ninguno conocido.
- **suposición tomada** — la respuesta de «qué hizo el equipo» dice «hubo N cambios», y con una persona «{persona} hizo N cambios». *Base:* trae lo mismo que la pantalla de auditoría, que también anota lo que hicieron la IA, Redzy y las automatizaciones; «el equipo hizo» no sería cierto para esas. *Riesgo:* quien espere ver ahí solo lo de personas tiene que filtrar por una.
- **decisión diferida** — resumir lo que dice un chat; va en una entrega posterior.
- **decisión diferida** — movimiento 3D y voz de Redzy; van en la entrega 2, con su propia spec.
