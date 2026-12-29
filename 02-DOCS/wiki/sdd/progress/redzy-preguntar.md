---
type: progress
title: Progreso — Redzy asistente, entrega 1
description: Bitácora de construcción de redzy-preguntar, tarea por tarea, con su evidencia y la cola de decisiones.
tags: [sdd, progress, redzy]
timestamp: 2026-12-28T00:00:00Z
topic: sdd
slug: redzy-preguntar
---

# Progreso — Redzy asistente, entrega 1

> Plan y tareas: [../plans/redzy-preguntar.md](../plans/redzy-preguntar.md) · Spec: [../specs/redzy-preguntar.md](../specs/redzy-preguntar.md)
> Modo: autopiloto, aprobado por la persona responsable el 2026-12-28 («Sí, empieza»). Rama `feat/redzy-asistente`, carpeta `.worktrees/redzy-asistente`.
> Esta bitácora solo crece: una tarea `complete` no se vuelve a hacer. Las correcciones van como entradas nuevas.

## Decision queue

- **blocking · T024 · nivel 1** — Llave de IA real para la tanda de 66 frases. *Pregunta:* ¿qué llave y qué modelo se usan? *Opciones:* (a) la llave de desarrollo que la persona indique; (b) la de la plataforma en producción, con su permiso. *Recomendación:* (a). *Efecto:* sin ella T024 queda **no ejecutada** y el PR no se abre.
- **review-after · entrega** — Un solo PR de unas 3.000 líneas. *Base:* la persona pidió PR solo con cambio que se note. Se le confirma antes de abrirlo.
- **review-after · plan** — El diseño técnico se aprobó en autopiloto, no punto por punto. La persona lo revisa después.
- **review-after · T004 · nivel 1** — «Siguen sin respuesta» se cuenta por chat, no por persona. *Evidencia:* `decisions.md`, 2026-12-28.
- **review-after · T004 · nivel 1** — Una llamada no cuenta como «te escribieron».
- **review-after · T004/T011 · nivel 1** — Al asesor no se le muestra la nota «a N les escribió el negocio…».
- **review-after · T004/T008/T011 · nivel 1** — Qué cuenta en las cifras de un periodo quedó en una tabla única en la spec. Cambia tres cosas que la persona lee: lo que archivó sí cuenta; el historial importado se dice aparte en vez de «no ha escrito nadie»; y, ya anotadas, «siguen sin respuesta» por chat, las llamadas no cuentan y la nota del negocio no se le muestra al asesor. *Consecuencia que debe saber:* con periodo, la cifra de Redzy puede ser mayor que lo que ve en la Bandeja. *Evidencia:* `decisions.md` y `analysis` del registro (aviso de objeciones distintas a A1 en dos rondas).
- **condición · T004** — Le queda una ronda de revisión (3 de 3). Si esa ronda vuelve con otra objeción sobre qué significan las cifras, T004 se aparca como `blocking` y se le pregunta a la persona responsable; no se abre una cuarta.
- **nota · T004 · 2026-12-28** — La ronda 3 volvió con `pass`: 0 defectos, 1 detalle y 2 precisiones de redacción de la tabla, ya incorporadas en la spec (L26, L27). No hubo otra objeción de significado sobre el código, así que T004 no se aparca.
- **pregunta · T008 · nivel 1 · hay que responderla antes de abrir el PR** — ¿Se muestra la cifra «Ya respondidas»? La spec aprobada dice que sí (es «Te escribieron» menos «Siguen sin respuesta»). Encontrado al construir y comprobado en el código: un chat solo queda «esperando» si lo atiende una persona o si los tiempos de respuesta de la cuenta están encendidos (por defecto lo están). La resta daría por respondidos chats que atiende la IA aunque la IA no haya contestado, y chats sin asesor de una cuenta con esos tiempos apagados. *Opciones:* (a) quitarla y dejar dos cifras; (b) dejarla como está; (c) calcularla de verdad (mirar si hubo respuesta después del último mensaje del cliente), que es trabajo nuevo en la Bandeja. *Recomendación:* (a). *Mientras tanto:* se construye como dice la spec, de forma que quitarla sea una línea. *Evidencia:* `inbox.service.ts` (recepción, `humanHandling`), `routing.service.ts` (`startSla`), `prisma/schema/tenancy.prisma` (`slaEnabled` por defecto en verdadero).
- **review-after · T008/T011 · nivel 1** — Con canal, responsable o etiqueta en la pregunta, la frase lo nombra («Hoy no ha escrito nadie por Instagram.»), criterio A51. *Evidencia:* pregunta L27 de la revisión de T004.
- **pregunta · T011 · nivel 1 · hay que responderla antes de abrir el PR** — Seguimientos «de hoy»: la pantalla de Seguimientos cuenta todo lo de hoy, también lo que ya pasó de hora; el menú y Redzy usan el recuento del servidor, que solo cuenta lo que falta de hoy y pone lo pasado en «Vencidos». La spec pide que coincidan con la pantalla. *Opciones:* (a) dejar el recuento del servidor, que es el del menú y suma sin repetir; (b) que Redzy cuente como la pantalla, y entonces «vencidos» y «hoy» se repiten; (c) cambiar la plataforma para que las dos cuenten igual, trabajo aparte. *Recomendación:* (a) ahora y (c) después. *Mientras tanto:* se queda como (a). *Evidencia:* `tasks.service.ts` `counts()`, `tasks-page.tsx` pestaña «Hoy», `use-menu.ts`.
- **review-after · T013 · nivel 1** — El equipo de soporte, al entrar a mirar una cuenta en solo lectura, no puede usar las preguntas de Redzy (`POST /redzy/consultar` no lleva la marca de lectura de soporte), igual que no puede usar `pedir`. Se dejó cerrado; abrirlo es añadir la marca y una prueba.
- **review-after · T028 · nivel 1** — Tocar un botón de un flujo no cuenta como «sin responder» aunque la IA no conteste ese toque: lo atiende el flujo. Si el botón ya venció y nada responde, ese chat no se cuenta. *Evidencia:* L156.
- **review-after · T028 · nivel 1** — El tablero cuenta también los chats que quien mira archivó; la Bandeja y Redzy no. Ya pasaba antes. *Evidencia:* L158.
- **blocking · T028 · nivel 1** — La tercera revisión (3 de 3) volvió con dos fallas confirmadas con prueba: (L165) al activar Redzy y volver a pasar el chat a un asesor, el aviso de vencimiento anterior sigue en cola y vence antes de tiempo (la introdujo la corrección de la ronda 2); (L164) si la IA devuelve un texto vacío sin pasar a un asesor, el cliente no cuenta como «sin responder». *Pregunta:* ¿se autoriza una corrección más, con revisión independiente? *Opciones:* (a) corregir las dos (recomendada: cambios pequeños y en el mismo sitio); (b) dejar T028 fuera de este PR. *Evidencia:* informe de la ronda 3; las dos reproducciones fallan con «expected 1 to be 2» y «expected to be called at least once».

## Bitácora

## T027 — 2026-12-28
- status: complete
- hecho: `origin/desarrollo` (03c0740f, incluye el PR 371 del corte de «hoy») integrado en `feat/redzy-asistente` con el commit f97a9e7f. Un solo choque, en `decisions.md` (los dos lados agregaron al final): se conservaron ambas partes.
- comprobación: `git merge-base --is-ancestor origin/desarrollo HEAD` devuelve 0; `pnpm install --frozen-lockfile` terminó bien en `backend/` y `frontend/`; `vitest run src/modules/redzy src/modules/analytics src/common/time`: 5 archivos, 58 pruebas pasan.
- firmas ajenas releídas contra el código al día: `InboxService.list/counts`, `AnalyticsService.overview/team`, `IdentityService.list`, `TasksService.list/counts`, `AuditService.listForAccount`, `UsersService.listMembers`, `ChannelsService.list`, `TagsService.list`. Sin cambios frente al plan. Nuevo y útil: `TenancyService.zonaHorariaActual()` y `common/time/dia-en-zona.ts`; los bloques de T001 y T010 ya los nombran.
- risk: nivel 0 (documentos e integración).
- controls: pruebas ✅ · compilación: no ejecutada (no hay código nuevo) · seguridad: no aplica · trazabilidad ✅ (regla 5).
- entorno: `backend/.env` de prueba creado en esta carpeta, ignorado por git, sin apuntar a ninguna base real. No existe `.rsc/skill-registry.json`: las habilidades se eligen por nombre (`nestjs`, `nestjs-testing`, `nextjs`, `react`).

## T005 — 2026-12-28
- status: complete
- commit: c1991ca1 (base f0989649)
- red: `audit.service.spec.ts`, 6 de 30 fallan con el esbozo que devolvía 0 («expected vi.fn() to be called 1 times, but got 0 times» y «expected +0 to be 137»).
- green: `audit.service.spec.ts` 30 de 30; `src/modules/audit` 4 archivos, 55 pruebas.
- files: `backend/src/modules/audit/audit.service.ts`, `backend/src/modules/audit/audit.service.spec.ts`.
- firma final: `countForAccount(accountId: string, f: Omit<AuditFilters, 'cursor' | 'take'>): Promise<number>`. La lista y el conteo salen del mismo `where` (`dondeDeLaCuenta`).
- risk: nivel 1 (`rsc risk`), un revisor con contexto nuevo.
- review: ronda 1 de 3. 1 reportado → 1 único → 0 confirmados como defecto. Veredicto: pass. El único hallazgo (acepta también `kind`) queda como intencional: la firma va pareja con la de la lista y el contrato del plan ya lo dice.
- controls: pruebas ✅ · compilación ✅ (`tsc -p tsconfig.build.json` y `oxlint --type-aware` sobre los dos archivos, sin salida) · seguridad ✅ (la consulta filtra por `accountId`; sin entradas nuevas del navegador) · trazabilidad ✅ (A14).
- para T011: `from` y `to` son inclusivos; para una ventana `[from, to)` se pasa `to` menos un milisegundo. Nunca pasar `kind: PLATFORM`.
- sin base real: la comprobación con datos le toca a T006.

## T002 — 2026-12-28
- status: complete
- commit: f0ffd84d (base c382f332)
- red: `analytics.service.spec.ts` contra el código original, 8 de 23 fallan por la afirmación (consultas con la ventana de 30 días en vez del rango; `[30, 3000]` en vez de `[3, 300]`; `exports` vacío).
- green: `analytics.service.spec.ts` + `analytics.service.hoy.spec.ts`, 25 de 25. Junto con fechas, seguimientos y Redzy: 191 en hora local y 98 con `TZ=UTC` y con `TZ=Asia/Tokyo`.
- files: `analytics.service.ts`, `analytics.module.ts`, `analytics.service.spec.ts` (en `backend/src/modules/analytics/`).
- firmas finales: `export interface RangoExplicito { from: Date; to: Date }`; `overview(period: InformePeriodo | RangoExplicito = '30d')`; `team(period: InformePeriodo | RangoExplicito = '30d')`. `AnalyticsModule` exporta `AnalyticsService`.
- forma: `overview` → `period {key, days, from, to}`, `currency`, `kpis { newContacts {value, change}, conversations {value, change}, firstResponseMinutes {value, previous}, wonValue {value, count, change}, conversionRate {value} }`, `goal`, `pipeline`, `funnel[] {stageId, name, kind, color, count, value}`, `daily[]`, `sources[]`, `ai | null {resolvedWithoutHuman, handedOff, usage}`, `redzy | null {tasksDone}`. `team` → filas `{userId, name, avatarUrl, presence, attentionScore, conversations, firstResponseMinutes, wonCount, wonValue, slaBreaches}`.
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1 de 3. 2 reportados → 2 únicos → 0 confirmados como defecto de la tarea. Veredicto: pass. Los dos quedan como intencionales: `goal` con rango mide el mes de `to` (Redzy no lee `goal`), y `days` cuenta de más en una semana con retroceso de hora (solo mueve `usage`, que Redzy no muestra).
- controls: pruebas ✅ · compilación ✅ (`tsc -p tsconfig.build.json`, salida 0) · seguridad ✅ (toda consulta de datos filtra por la cuenta; el asesor sigue limitado) · trazabilidad ✅ (A5, A8, A12, A16, A18).
- para T011: con rango no usar `goal` ni `pipeline` (son fotos de ahora) ni `usage`. `team` no excluye chats silenciosos y solo lista miembros activos con rol asesor o gerente: sus sumas pueden no cuadrar con `overview`; ya era así.

## T003 — 2026-12-28
- status: complete
- commits: 27ba2109 (base c1991ca1) y el arreglo de la ronda de revisión, `♻️ refactor(bandeja): prefiltro con margen y piezas compartidas…`.
- red: `inbox.service.lista-filtrada.spec.ts` con el esbozo `{ total: 0, items: [] }`: 27 de 28 fallan por la afirmación; la que pasaba en vacío se endureció y también falló. En la ronda de arreglo: 1 de 29 falla (se esperaba `gte: 04:55Z` y llegaba `05:00Z`).
- green: archivo nuevo 29 de 29; `src/modules/inbox` completo, 81 archivos y 949 pruebas.
- files: `backend/src/modules/inbox/inbox.service.ts`, `backend/src/modules/inbox/inbox.service.lista-filtrada.spec.ts`.
- firma final: `export interface ListFilteredParams { view?: InboxView; inbound?: { from: Date; to: Date }; channelId?: string; assigneeId?: string; tagId?: string; order: 'waiting' | 'recent'; take: number; skip: number }` y `listFiltered(params: ListFilteredParams): Promise<{ total: number; items }>`. Las filas tienen la forma de las de `list()`.
- ayudantes que quedaron (los usa T004): `includeDeFila`, `MARGEN_ULTIMO_MENSAJE_MS` (5 minutos), `private filtrosPorIds({ channelId?, assigneeId?, personId?, tagId? })`, `private async filasDeBandeja(scope, rows)`.
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1 de 3. 2 reportados → 2 únicos → veredicto pass. Los dos se atendieron: el prefiltro por `lastMessageAt` lleva 5 minutos de margen (L2, corregido), y el armado de filas y los filtros por ids se comparten con `list()` (L3, corregido). El arreglo no pasó por una segunda ronda de revisión; lo cubren las 949 pruebas de la Bandeja y la revisión de cierre.
- controls: pruebas ✅ · compilación ✅ (`tsc -p tsconfig.build.json`, salida 0) · seguridad ✅ (`accountId` en la consulta y dentro de la subconsulta de mensajes; el asesor va en un `AND` aparte) · trazabilidad ✅ (A4, A5, A13, A29, A30).
- límite conocido: si un mensaje antiguo llega con horas de retraso, `lastMessageAt` puede retroceder más de 5 minutos y el chat faltar en el borde de la ventana hasta su siguiente mensaje. La causa está en la recepción, fuera de esta entrega.
- sin medir: el rendimiento de la consulta de mensajes; le toca a T006 con base real.

## T007 — 2026-12-28 (en curso, no confirmada)
- status: in-progress — devuelta al ayudante antes de registrarla en git.
- motivo: el esquema ampliado que se envía a Anthropic queda con 27 campos opcionales (antes 9) y 1 con unión; el tope documentado es 24 y 16. Medido por quien orquesta con `zodOutputFormat(propuestaSchema)` sobre HEAD y sobre el árbol de trabajo. No probado contra la API real.
- alcance del riesgo: solo el camino de Anthropic (`output_config.format`); groq, gemini y openrouter reciben el esquema en las instrucciones.
- arreglo pedido: `propuestaParaIASchema` (plano) + `aPropuestaEstricta` + prueba que mide los dos conteos. El plan (§0, §3, §7) y `decisions.md` ya lo recogen. T009 y T012 usarán el esquema plano.

## T007 — 2026-12-28 (segunda nota, aún no confirmada)
- esquema plano hecho: `propuestaParaIASchema` y `aPropuestaEstricta(plana): Propuesta | null`. Medido por el ayudante y, aparte, por quien orquesta con otro contador sobre `zodOutputFormat(...)`: 9 opcionales y 12 con unión (topes de la documentación: 24 y 16; topes propios: 20 y 14). El estricto sigue en 27 y 1.
- `vitest run src/modules/redzy`: 2 archivos, 172 pruebas; `tsc -p tsconfig.build.json`: 0.
- hueco de orden encontrado antes de confirmar: `redzy.service.ts` seguía enviando `propuestaSchema` al gateway. Confirmar solo los esquemas habría dejado la rama enviando 27 opcionales a Anthropic hasta T012. Se adelanta a esta tarea que `pedir` envíe el plano y que la IA de prueba lo devuelva; no se responden consultas todavía. T009 y T012 ya no tienen que hacer ese cambio.
- sin comprobar: la API real. Queda atado a T024, que debe pasar por el proveedor de Anthropic.

## T001, T004 y T007 — 2026-12-28 (ronda de arreglo)
- T001 (commit c382f332): revisión con contexto nuevo, ronda 1 de 3: changes-needed, 1 should-fix y 1 nit. El should-fix (Norfolk) se reprodujo sobre el commit. El nit (fechas imposibles en RANGE) lo cubre la validación de T007, que ya tiene los casos `2027-02-31`, `2027-13-01` y texto.
- T004 (commit cdcfe27a): revisión ronda 1 de 3: changes-needed, 4 should-fix, 1 nit, 2 preguntas (L6 a L12). Los cuatro should-fix se comprobaron leyendo el código. Decisiones en `decisions.md`.
- T007 (sin confirmar): el servicio ya envía el esquema plano (468 pruebas de `redzy` y `ai` según el ayudante; sin afirmaciones quitadas, comprobado con `git diff`). Falta alinear las indicaciones y tolerar omisiones.
- status de las tres: in-progress.

## T001, T004 y T007 — 2026-12-28 (arreglos confirmados en git, revisiones abiertas)
- status de las tres: in-progress. Ninguna se da por terminada hasta que vuelva su revisión.

### T007 — commit 53bd0628 (base c40bedf4), 6 archivos
- hecho: esquemas de periodo, consulta propuesta y resuelta, respuesta y tabla de roles; esquema plano `propuestaParaIASchema` y `aPropuestaEstricta`; `pedir` envía el plano y convierte; la IA de prueba devuelve la forma plana; las indicaciones (`redzy.prompts.ts:15`) piden los seis campos; el plano completa `query`, `unsupported` y `extra` si faltan. Todavía no se responden consultas.
- comprobado por quien orquesta: medición propia sobre `zodOutputFormat(propuestaParaIASchema)`: 9 opcionales y 12 con unión (topes de la documentación 24 y 16); raíz `type: object`, `additionalProperties: false`, los seis campos en `required`. La forma vieja de tres campos valida y da la misma propuesta de acciones; sin `message` se rechaza. `vitest run src/modules/redzy src/modules/ai`: 25 archivos, 471 pruebas. `tsc -p tsconfig.build.json`: 0. En `redzy.service.spec.ts` no se quitó ninguna afirmación de las pruebas que ya estaban (3 líneas quitadas: un import, la firma del armado y el retorno del doble).
- comprobado solo por el ayudante: el rojo de cada ronda; `oxlint` sobre `redzy`.
- sin comprobar: la API real de ningún proveedor. El esquema generado lleva `$defs`; no se leyó la página de reglas de esquema completa para ese punto. Si un modelo sin esquema obligado obedece las indicaciones nuevas. Todo eso queda para T024.
- risk: nivel 1. review: ronda 1 de 3, en curso.

### T001 — arreglo 4056f0f6
- hecho: `inicioDelDia` ya no salta días sumando horas; caso de `Pacific/Norfolk` y uno de `Pacific/Apia` en `period.spec.ts`.
- comprobado por quien orquesta: el mismo guion que mostraba los tres resultados malos sobre c382f332 da ahora el valor esperado en las tres líneas, y el control de Bogotá no cambió. `vitest`: 266 en hora local (analytics, common/time, redzy), 49 con `TZ=UTC` y 49 con `TZ=Asia/Tokyo`. `tsc`: 0.
- comprobado solo por el ayudante: barrido de 418 zonas, 610.280 casos, 0 fallos, y el mismo barrido contra la versión anterior con 8 fallos, todos en Norfolk.
- nota: los valores esperados de Norfolk salen de la regla de la zona que dieron el revisor y el ayudante por separado; quien orquesta no la derivó aparte.
- sin tocar, ya existía: `rangoDelPeriodo(today)` compara con ayer restando 24 horas.
- review: ronda 2 de 3, en curso, sobre el arreglo. L14 (fechas imposibles) cerrado como intencional: lo valida el esquema de T007.

### T004 — arreglo 9bbee60e
- hecho: salientes solo si salieron, sin importados, sin llamadas y sin difusiones; «no escribió» con importados y archivados; llamadas fuera de `listFiltered` y de la actividad; ayudantes `clienteEnLaVentana` y `prefiltroDeVentana`; cuatro consultas agrupadas siempre.
- comprobado por quien orquesta: lectura de las condiciones en el código (saliente, ayudante común, conjunto amplio en la línea 712, que pasa por `visibleWhere(scope)` y por tanto no mira chats de otro asesor). `vitest run src/modules/inbox`: 82 archivos, 970 pruebas. `tsc`: 0.
- no leído por quien orquesta: la resta final de `businessOnly`; la cubren los casos nuevos de prueba, escritos por el mismo ayudante.
- sin medir: el rendimiento; ahora hay una consulta más y es la más grande. Le toca a T006.
- review: ronda 2 de 3, en curso, sobre el arreglo. L8 (por chat) cerrado como intencional: el contrato se cambió por escrito. L10 (asesor) aparcado en la cola.

## T001 — 2026-12-28
- status: complete
- commits: c382f332 (base 27ba2109) y el arreglo 4056f0f6.
- red: `period.spec.ts` con el esbozo, 25 de 29 fallan por la afirmación. En el arreglo de cambio de hora, 9 fallan; en el de Norfolk, 4.
- green: `vitest` analytics + common/time + redzy, 266 en hora local; `period.spec.ts` + common/time, 49 con `TZ=UTC` y 49 con `TZ=Asia/Tokyo`; `tsc -p tsconfig.build.json`, 0. Corridas de quien orquesta.
- files: `backend/src/modules/analytics/period.ts`, `period.spec.ts`, `backend/src/common/time/dia-en-zona.ts`, `dia-en-zona.spec.ts`.
- firma final: tipo `Periodo` exportado y `rangoFlexible(p: Periodo, timezone: string, now?: Date): { from: Date; to: Date } | { outOfRange: true }`. Un día que no existe en la zona da un rango vacío.
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1, changes-needed (1 should-fix, 1 nit); ronda 2 sobre el arreglo, pass, 0 hallazgos. L13 corregido, L14 intencional (lo valida el esquema de T007).
- evidencia por quién: guion propio de Norfolk antes y después (quien orquesta); barrido de 418 zonas y 610.280 casos con 0 fallos (ayudante); comparación independiente de 419 zonas y 708.550 instantes con 0 fallos, antes 752 en Norfolk (revisor).
- controls: pruebas ✅ · compilación ✅ · seguridad: no aplica (fechas, sin entradas ni permisos) · trazabilidad ✅ (A9, A10, A11, A12, A24).
- límite conocido, del revisor y no comprobado por quien orquesta: entre 1990 y 2029, 24 días en 7 zonas (Iqaluit, Casey, Davis, Vostok, Chita, Colombo, Magadan) donde el reloj retrocedió 2 o 3 horas cruzando la medianoche dan el inicio del día corrido; ninguno en 2026 ni 2027. `startOfDayInZone` solo corrige una hora. El comentario del código que dice «exacta» afirma de más.
- sin tocar, ya existía: `rangoDelPeriodo('today')` compara con ayer restando 24 horas.

## Corrección — 2026-12-28 · el conteo de uniones del esquema de T007 estaba corto
- qué decía esta bitácora: «9 opcionales y 12 con unión», medido por el ayudante «y, aparte, por quien orquesta», y antes «9 y 0» para el esquema anterior a T007 y «27 y 1» para el estricto.
- qué estaba mal: los dos contadores (el de la prueba y el de quien orquesta) solo miraban las uniones que cuelgan de un campo. La unión de las acciones viaja en `$defs` y no entraba. Que los dos coincidieran no era una confirmación: tenían la misma regla.
- quién lo encontró: el revisor independiente de T007 (hallazgo L18).
- cifras con el contador corregido (todos los nodos con `anyOf`, `oneOf` o tipo en lista), de quien orquesta: antes de T007 (c40bedf4) 9 opcionales y 1 unión; estricto 27 y 4; plano 9 y 13.
- qué no cambia: la causa del arreglo de T007 eran los opcionales (27 contra un tope de 24), y ese conteo estaba bien.
- también corregido: «el esquema lleva `$defs`; no se leyó la página de reglas». Ya se leyó (reglas de esquema de salidas estructuradas): `$ref` y `$defs` se admiten; `additionalProperties` debe ser `false`; `oneOf`, `not`, límites numéricos y `maxItems` no se admiten. Revisado sobre el esquema generado del plano: ninguna palabra clave no admitida, `additionalProperties: false` en sus 11 objetos, 7 `anyOf` y 6 tipos en lista.
- sigue sin comprobar: la API real. Los límites internos de compilación solo se ven llamando.

## T004 y T007 — 2026-12-28 (siguiente ronda de arreglo, en curso)
- T007: revisión ronda 1, changes-needed: 2 should-fix (L15, L16) y 3 nits (L17, L18, L19). El arreglo de L16 con objetos estrictos, como proponía el revisor, hacía fallar la llamada entera en proveedores que no obligan el esquema; el ayudante lo señaló. Se cambia a objetos que dejan pasar el campo desconocido hasta la validación estricta. Comprobado antes de decidir: `zodOutputFormat` genera `additionalProperties: false` para `z.object`, `z.strictObject` y `z.looseObject`.
- T004: revisión ronda 2 sobre el arreglo, changes-needed: 1 should-fix (L20, regla de alcance sin prueba) y 1 pregunta (L21, cero ambiguo). L6, L7, L9, L11 y L12 corregidos y confirmados por el revisor con sus casos y con ocho alteraciones del código (siete detectadas). El contrato de las cifras se reescribió como tabla única en la spec; criterios A48, A49 y A50. Tercera y última ronda de arreglo en curso.
- hueco propio encontrado al revisar la cobertura: A48, A49 y A50 no tenían tarea de pantalla. Agregados a T015 y T020 y al §5 del plan.

## Pausa — 2026-12-28 (se alcanzó el límite de uso de la sesión)
- T007: arreglo de la ronda 1 confirmado en `529a43dc`. Corridas de quien orquesta: `vitest run src/modules/redzy src/modules/ai` 484 pasan; `tsc -p tsconfig.build.json` 0; esquema plano 9 opcionales y 13 uniones; los nueve casos inválidos siguen en la prueba. Ronda 2 de revisión abierta en el registro y encargada al revisor (`a6639b4e18e640b73`): **sin resultado todavía**. L15–L19 siguen abiertos en el registro hasta leer ese informe.
- T007, hecho medido y sin resolver: con `z.looseObject`, el esquema que los proveedores compatibles con OpenAI reciben como texto dice que `query` y `period` admiten campos de más (`additionalProperties: {}`); el de Anthropic sigue en `false`. Se probó decir «cerrado» con `.meta({ additionalProperties: false })`: rompe `zodOutputFormat`, descartado. Pendiente: que las indicaciones (T012) digan «solo los campos de la forma» y medirlo en T024.
- T004: tercera y última ronda de arreglo encargada al ayudante (`aef055261659633e8`). Hay cambios **sin confirmar y sin verificar** en `backend/src/modules/inbox/inbox.service.ts`, `inbox.service.actividad.spec.ts` e `inbox.service.lista-filtrada.spec.ts`. Al retomar: leer su informe, correr `vitest run src/modules/inbox` y `tsc`, leer las condiciones, confirmar, abrir la ronda 3 y revisar solo ese diff. L20 y L21 siguen abiertos.
- Sin empezar: T006, T008–T026. T016 y T018 (pantalla) no dependen de las revisiones y pueden ser lo siguiente.
- La bitácora de trabajo (`02-DOCS/raw/worklog/`) no tiene aún el avance de la construcción; está aquí.

## T004 — 2026-12-28
- status: complete
- commits: cdcfe27a (tarea), 9bbee60e (arreglo de la ronda 1), b083d288 (arreglo de la ronda 2, con el contrato reescrito como tabla en la spec).
- red: en el último arreglo, 29 pruebas fallan por la afirmación (A48 `wrote: 0` contra 3; falta la cuarta cifra; consultas 4 contra 5; lista con archivado).
- green: `vitest run src/modules/inbox`, 82 archivos y 987 pruebas; `tsc -p tsconfig.build.json`, 0. Corridas de quien orquesta, y repetidas por el revisor.
- files: `backend/src/modules/inbox/inbox.service.ts`, `inbox.service.actividad.spec.ts`, `inbox.service.lista-filtrada.spec.ts`.
- firma final: `activityInWindow({ from, to, channelId?, assigneeId?, tagId? }): Promise<{ wrote; unanswered; businessOnly; importedOnly }>`, en personas distintas. `listFiltered` no cambia de firma; con `inbound` no resta lo archivado.
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1 changes-needed (L6–L12); ronda 2 changes-needed (L20, L21); ronda 3 pass (0 bloqueantes, 0 should-fix, 1 detalle, 2 preguntas sobre la redacción de la tabla). Cierres: L20, L21, L26 y L27 corregidos; L28 (condición repetida) se deja: las pruebas fijan las dos ramas y la tarea ya gastó sus tres rondas.
- evidencia del revisor en la ronda 3: 15 casos propios, uno por fila de la tabla, todos conformes; 18 alteraciones del código, las 18 detectadas por alguna prueba, incluido quitar el alcance del asesor en cada una de las seis consultas.
- controls: pruebas ✅ · compilación ✅ · seguridad ✅ (alcance por cuenta y por asesor en todas las consultas, probado por alteración) · trazabilidad ✅ (A1, A2, A3, A10, A11, A48, A49, A50).
- sin comprobar: las consultas contra PostgreSQL real y el tope de 2 s con 366 días (T006); las frases en pantalla (T008, T011, T015).
- límites conocidos, anotados en el plan §0: cuándo un chat cuenta como «esperando», y el mensaje viejo que llega tarde.

## T007 — 2026-12-28
- status: complete
- commits: 53bd0628 (tarea), 529a43dc (arreglo de la ronda 1), 190406f5 (arreglo de la ronda 2).
- red: ronda 1, 12 pruebas por la afirmación (señal perdida, campo de más, búsqueda vacía, medidor); ronda 2, 1 prueba (`expected [ "objeto abierto", "objeto abierto" ] to deeply equal []`).
- green: `vitest run src/modules/redzy src/modules/ai`, 25 archivos y 486 pruebas; `tsc -p tsconfig.build.json`, 0. Corridas de quien orquesta. El revisor corrió además `src/modules/public-api`: 41 archivos y 728 en total.
- files: `backend/src/modules/redzy/redzy.schemas.ts`, `redzy.schemas.spec.ts`, `redzy.service.ts`, `redzy.service.spec.ts`, `redzy.prompts.ts`, `backend/src/modules/ai/providers/mock-redzy.ts`.
- esquema que se envía a la IA, medido por quien orquesta: 9 opcionales y 13 uniones (topes propios 20 y 14; documentados 24 y 16); los 11 objetos cerrados en el formato de Anthropic y los 3 del texto que reciben los compatibles con OpenAI; ninguna palabra clave no admitida.
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1 changes-needed (L15–L19); ronda 2 changes-needed (L24, L25); ronda 3 pass, 0 hallazgos. Los siete cerrados como corregidos. El revisor retiró su propia recomendación de `.meta()` tras ejecutarla contra el formato de Anthropic.
- controls: pruebas ✅ · compilación ✅ · seguridad: la tarea es validación de entrada; cubierta por sus pruebas y por alteración (5 de 5 detectadas en la ronda 3) ✅ · trazabilidad ✅.
- sin comprobar: ningún proveedor de IA real ha recibido este esquema (T024: una llamada por Anthropic y otra por un compatible).
- ya existía y no se tocó: un campo de más dentro de una *acción* se borra al leer (las acciones pasan por la vista previa que la persona confirma), y una pregunta de vuelta que venga con una acción mal formada se pierde dentro del proveedor.

## Tanda en paralelo — 2026-12-28
- Encargadas a la vez, cada una a un ayudante distinto y con archivos que no se cruzan: T006 (prueba con base real), T008 (respuestas), T009 (IA de prueba), T010 (resolver consultas), T016 (hoja inferior), T018 (piezas de marca).
- Entorno de T006: base `redzy_e2e_responder`, 88 migraciones al día, Redis en la base lógica 11. Comprobado antes de encargar: `test/informes-redzy.e2e-spec.ts` pasa (4 pruebas) con ese destino impreso.
- La compilación de pantalla y Playwright las corre quien orquesta cuando terminen T016 y T018, para que no se pisen dos compilaciones.
- Sin resultados todavía.

## Tanda en paralelo, primera vuelta — 2026-12-28
Lo que devolvió cada ayudante y cada revisor. Ninguna de estas tareas está cerrada todavía.
- T016 (hoja inferior): commits 2eca6e7d y fbeab69b. Propiedades nuevas: `encabezado?: ReactNode`, `refContenido?: Ref<HTMLDivElement>`, `sinRelleno?: boolean`. Revisión ronda 1: pass con 1 pregunta y 2 detalles (L29–L31); el revisor comparó el HTML de antes y después en 12 combinaciones, 0 diferencias. La pregunta era real (con cabecera propia se perdía deslizar para cerrar) y se corrigió: el gesto se conserva y no se inicia sobre un control. Ronda 2 encargada. **Sin correr todavía:** `next build` con el arreglo y `recorrido-celular` en movil-375.
- T018 (piezas de marca): commit 9c24168f. Exporta `LogoRedzy`, `EscenarioRedzy({ pose, saludo, acciones? })`, `CabeceraRedzy({ pose, estado, acciones? })`, `TrabajandoRedzy`; tipos `PoseRedzy` (saluda, trabaja, atiende, celebra) y `EstadoRedzy` (listo, trabajando, espera, hecho). Imágenes reales de `frontend/public/redzy/`. Revisión ronda 1: changes-needed, 1 bloqueante (L32: el módulo CSS llega vacío en la compilación y nada se anima; confirmado por quien orquesta en `.next`), 2 should-fix (L33, L34: color del texto del sello), 2 detalles y 1 pregunta. Arreglo encargado.
- T009 (IA de prueba): commit 800ae9dd. Revisión ronda 1: changes-needed, 5 should-fix (L38–L42), 1 detalle, 1 pregunta. Tres reproducidos por quien orquesta comparando con la versión anterior. Arreglo encargado.
- T010 (resolver): commit d7e79196. Revisión ronda 1: changes-needed, 1 should-fix (etiquetas que solo difieren en mayúsculas o tildes), 4 detalles, 2 preguntas; barrido de 3.700 combinaciones de rol y consulta sin ningún permiso de más. Arreglo encargado.
- T008 (respuestas): sin confirmar en git; dos vueltas de ajuste de frases pedidas por quien orquesta (responsable, año, «requiere asesor»). Falta su revisión.
- T006 (prueba con base real): sin confirmar en git; 37 pruebas pasan contra `redzy_e2e_responder`; la tabla de la spec coincide con el código en todas las filas; 3 alteraciones del servicio detectadas. El tiempo medido (3,3 ms con 62 mensajes) no dice nada: se pidió medirlo con unos 200.000 mensajes.
- `tsc -p tsconfig.json` (con pruebas) trae 77 errores en la rama; los 4 de `redzy.service.spec.ts` ya estaban en `origin/desarrollo` (mismas dos líneas).

## Notas para las tareas siguientes — 2026-12-28
Recogidas de los informes; van aquí para que no dependan de la memoria de quien orquesta.
- Para T011 (`ejecutar`), de T008: `actividad` es obligatoria cuando la consulta no trae `state`; equipo y seguimientos reciben la lista entera y la cortan de 10 en 10 desde `desde`; con un asesor filtrado en `TEAM` se pasa solo su fila; en contactos, seguimientos y cambios el cursor y el total vienen de su servicio, y Contactos solo da `total` en la primera página (hay que conservarlo); `esAsesor` en verdadero para ese rol (quita la nota del negocio y el atajo «Por asesor»).
- Para T011, de T010: `DAY_SUMMARY` llega sin `period` y se trata como hoy; al asesor que no nombra a nadie no se le agrega `assigneeId` (lo limitan los servicios de datos: comprobarlo en `FOLLOWUPS`, `CONTACTS` y `TEAM`).
- Para T011, de T006: los filtros de la Bandeja usan como mucho 20 ids y recortan el resto sin avisar (`MAX_ETIQUETAS_FILTRO`); `resolver` se niega antes con más de 20 canales de un tipo. `overview` excluye los chats silenciosos de difusión y `team` no (ya era así).
- Para T012 (indicaciones): decir «usa solo los campos de la forma». La IA de prueba solo entiende fechas AAAA-MM-DD y números en cifras.
- Para T015 y T020, de T009: varias frases de criterios no son literales en la spec (A8, A12, A16, A18, A19, A20, A21, A25); las pruebas de pantalla deben usar las que entiende la IA de prueba (tabla del informe de T009, en `mock-redzy.spec.ts`).
- Para T020, de T016: con `encabezado`, quien lo pasa pone su botón «Cerrar» (44 px) que llama a `onOpenChange(false)`; `refContenido` está vacía en el primer efecto al abrir (usar referencia de función o un componente hijo); la pantalla completa en celular va por `className`.
- Para T020, de T018: `acciones` es el hueco para «Cerrar» y «Nueva» (sobre fondo oscuro, 44 px, foco visible); se monta el escenario O la cabecera, no los dos; las imágenes van con `alt=""` (si alguna prueba busca `alt="Redzy"`, ajustarla); el anuncio a lectores de pantalla lo hace el hilo con una región viva permanente, no la pieza.
- Para T023, de T018: el ayudante `contraste()` de `e2e/coexistencia.spec.ts` no entiende `color(srgb-linear …)`; hay que adaptarlo o pintar el color en un lienzo antes de medir.

## T010 — 2026-12-28
- status: complete
- commits: d7e79196 (tarea), 005b821c (arreglo de la ronda 1), bf847024 (arreglo de la ronda 2).
- red: tarea, 98 de 99 por la afirmación; arreglos, 2, 9 y 5 pruebas rojas antes de tocar el servicio.
- green: `vitest run src/modules/redzy/redzy-consultas.service.spec.ts`, 129 pruebas; `tsc -p tsconfig.build.json`, 0; `oxlint`, 0. Corridas de quien orquesta y repetidas por el revisor.
- files: `backend/src/modules/redzy/redzy-consultas.service.ts` y su spec.
- firma final: `RedzyConsultasService(users, tags, channels, tenancy).resolver(propuesta: ConsultaPropuesta): Promise<ConsultaResuelta | { clarify; options } | { denied } | { outOfRange }>`.
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1 changes-needed (L45–L51: 1 should-fix, 4 detalles, 2 preguntas); ronda 2 changes-needed (L63–L65: 1 should-fix que era una regresión de la regla de nombres que dio quien orquesta, 2 detalles); ronda 3 pass, con 1 detalle del contrato del plan, ya corregido.
- evidencia del revisor en la ronda 3: barrido de 23.610 consultas válidas (5 roles, 6 equipos) y 6.228 opciones, 0 casos malos: todo cumple la tabla de roles, pasa `consultaResueltaSchema`, no pierde filtros y no repite rótulos; 22 alteraciones, 21 detectadas (la otra no cambia el resultado).
- controls: pruebas ✅ · compilación ✅ · seguridad ✅ (permisos por rol barridos; el servicio no consulta la base: los cuatro servicios que usa filtran por la cuenta en curso) · trazabilidad ✅ (A6, A13, A15, A17, A22, A24).
- sin comprobar: la inyección en Nest (T013) y cualquier cosa contra base de datos.
- decisiones tomadas al construir, ya en el §3 del plan: el asesor se resuelve a sí mismo sin aclaración; nombres compuestos por comienzo en palabras enteras; el exacto de dos palabras gana; etiquetas que solo difieren en mayúsculas o tildes; correo en rótulos repetidos; más de 20 canales de un tipo.

## T018 — 2026-12-28
- status: complete
- commits: 9c24168f (tarea), 4237ad8e (arreglo de la ronda 1), 477ee914 (la imagen no inicia el arrastre del navegador; detalle L52 de la revisión de T016).
- sin prueba en rojo: el proyecto no tiene pruebas unitarias de pantalla y las piezas todavía no se montan; su comprobación de terminado es lint, compilación y exportaciones.
- green: `tsc --noEmit` 0 y `eslint src/features/redzy` 0 (quien orquesta); `next build` termina en 0 y el CSS compilado trae `.redzy-flota`, `.redzy-punto`, `.redzy-sello` y su `@supports`, sin restos de `.flota` (quien orquesta).
- files: `frontend/src/features/redzy/components/{logo,escenario,cabecera,trabajando}-redzy.tsx`, `frontend/src/features/redzy/index.ts`, bloque nuevo al final de `frontend/src/app/globals.css`.
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1 changes-needed (L32 bloqueante: el módulo CSS llegaba vacío a la compilación y nada se animaba; L33 y L34 should-fix: color del texto del sello; L35–L37); ronda 2 pass, 0 hallazgos. Barrido del revisor sobre los 16.777.216 colores de marca posibles: 0 por debajo de 4,5 a 1, mínimo 4,54 a 1; el rojo por defecto queda con letra blanca, como en el boceto.
- controls: pruebas: no aplica (ver arriba) · compilación ✅ · seguridad: no aplica (piezas visuales sin datos) · trazabilidad ✅ (A31, A41, A45, A47).
- **sin comprobar:** nadie lo ha visto en un navegador, ni con lector de pantalla, ni en un navegador sin color relativo. Queda para T020 (montaje), T023 (tema, marca, movimiento) y T025 (capturas junto al boceto).
- lección: el primer `.module.css` del proyecto no funciona con la regla de turbopack de `next.config.ts`; aquí los estilos propios van en `globals.css` con prefijo, como `login-flota`.

## T016 — 2026-12-28
- status: complete
- commits: 2eca6e7d (tarea), fbeab69b (arreglo: el gesto de deslizar se conserva con cabecera propia). El detalle de la imagen (L52) se corrigió en los archivos de T018, commit 477ee914.
- sin prueba en rojo: no hay pruebas unitarias de pantalla; su comprobación de terminado es lint, compilación y el recorrido en celular, que vigila que nada existente se rompa.
- green, todo corrido por quien orquesta: `tsc --noEmit` 0; `eslint` de toda la pantalla, 0 errores y 5 avisos en archivos que la rama no toca; `next build` termina en 0; `playwright test e2e/recorrido-celular.spec.ts --project=movil-375`, 17 de 17.
- files: `frontend/src/components/ui/hoja-inferior.tsx`.
- propiedades nuevas: `encabezado?: ReactNode`, `refContenido?: Ref<HTMLDivElement>`, `sinRelleno?: boolean`.
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1 pass (L29 pregunta, L30 y L31 detalles; los tres corregidos); ronda 2 pass (L52 corregido; L53, la prueba del gesto, asignada a T020 en sus Interfaces). El revisor comparó el HTML de los usos actuales antes y después en 12 combinaciones: 0 diferencias.
- controls: pruebas ✅ (recorrido en celular) · compilación ✅ · seguridad: no aplica (pieza visual sin datos) · trazabilidad ✅ (A40: prepara la pieza; el criterio se demuestra en T020).
- entorno, para que no se repita: las dos primeras corridas dieron 15 y 16 de 17. Los fallos venían de la base `redzy_e2e_responder`, cuyos chats de demostración ya tenían seis días: la ventana de 24 horas de WhatsApp estaba cerrada (no hay caja de escribir) y la etiqueta de fecha larga tapaba un botón del chat. Esa pantalla no está entre los 7 archivos de pantalla que toca la rama. Con una base recién sembrada, `redzy_e2e_pantalla`, pasan las 17. Las pruebas de pantalla usan esa base y Redis en la base lógica 12; las de servidor siguen en `redzy_e2e_responder` y la 11.
- **sin comprobar:** las tres propiedades nuevas no se han usado en un navegador: ninguna pantalla las pasa todavía (T020).

## T006 — 2026-12-28
- status: complete
- commits: f8ff00f5 (tarea, con el bloque de volumen) y 83a84b4f (refuerzo tras la revisión).
- sin prueba en rojo al nacer: el código ya existía. Su rojo se demostró alterando el servicio: 3 alteraciones al escribirla, 5 más en el refuerzo (las que la primera revisión mostró que no se detectaban), y las mismas 5 repetidas por el revisor en la ronda 2; todas hacen fallar la prueba que corresponde.
- green: corrida normal, 40 pasan y 8 se omiten (el bloque de volumen); con `REDZY_VOLUMEN=1`, 48 de 48. Las dos corridas por quien orquesta, contra `127.0.0.1:5433/redzy_e2e_responder` (destino impreso).
- tiempo con 5.000 personas, 6.000 chats y 200.000 mensajes en 366 días, la peor de tres por medida: 99 ms sin filtros en la corrida de quien orquesta (104 y 120 en las del ayudante); todas las combinaciones de filtros por debajo de 120 ms. Tope: 2 s.
- files: `backend/test/redzy-datos.e2e-spec.ts`.
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1 changes-needed (L66–L70 should-fix: cuatro reglas del contrato sin caso que las distinguiera y restos tras una corrida cortada; L71–L74 detalles); ronda 2 pass, 0 hallazgos.
- evidencia del revisor en la ronda 2: cortó a la fuerza una corrida normal y otra de volumen mientras sembraba (198.058 mensajes a medias); la corrida siguiente borró los restos y pasó 40 de 40; una fila ajena en la ventana de la prueba la detiene sin borrarla; 40 de 40 con la máquina en `Asia/Tokyo`; los datos de demostración conservaron sus totales.
- controls: pruebas ✅ · compilación: `oxlint` del archivo 0; `tsc -p tsconfig.json` trae 77 errores en otros archivos y 0 en este · seguridad ✅ (borra solo por su marca; otra cuenta no ve nada; el asesor solo lo suyo) · trazabilidad ✅ (A1, A2, A3, A4, A5, A7, A11, A13, A48, A49, A50).
- la tabla de la spec «Qué cuenta en las cifras de un periodo» coincide con el código en todas las filas, con datos reales.
- **sin medir:** el servidor de producción, con otros usuarios a la vez y con más de 200.000 mensajes. En el bloque de volumen, «solo negocio» e «importados» dan 0 (en un año todas las personas sembradas escribieron), así que esas dos consultas se cronometran con resultado vacío.

## T008 — 2026-12-28
- status: complete
- commits: 02c20e2f (tarea), 912261c9 y c8c2097f (arreglos tras las revisiones), y la prueba de la medianoche.
- red: tarea, 46 de 46 por la afirmación; en los arreglos, 24, 7 y 8 pruebas rojas antes de tocar el código.
- green: `vitest run src/modules/redzy/redzy-respuestas.spec.ts`, 132 pruebas, con la zona de la máquina y con `TZ=UTC`; `tsc -p tsconfig.build.json`, 0; `oxlint`, 0. Corridas de quien orquesta.
- files: `backend/src/modules/redzy/redzy-respuestas.ts` y su spec.
- firmas: una función pura por tipo de consulta (`respuestaDeConversaciones`, `respuestaDeInforme`, `respuestaDeEquipo`, `respuestaDeActividadDeIA`, `respuestaDeActividadDelEquipo`, `respuestaDeContactos`, `respuestaDeSeguimientos`, `respuestaDelDia`) y `etiquetaDelPeriodo(p, rango, timezone, ahora?)`. `MOSTRAR_RESPONDIDAS` gobierna la cifra «Ya respondidas» y el detalle «respondida».
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1 changes-needed (6 should-fix: frases falsas o mal escritas y condiciones sin prueba); ronda 2 changes-needed (1 should-fix: un rango futuro se nombraba entero, por una indicación demasiado amplia de quien orquesta; 1 pregunta: el plan no recogía las frases nuevas, que era cierto); ronda 3 pass, con 1 pregunta de redacción del plan (ya precisada) y 1 detalle de prueba (ya cubierto).
- evidencia del revisor en la ronda 3: 2.340 casos de frase y etiqueta (9 zonas, 10 instantes, 13 rangos en los dos órdenes) contra un cálculo propio, 0 diferencias; 12 alteraciones, 11 detectadas (la otra es la de la medianoche, ya cubierta).
- controls: pruebas ✅ · compilación ✅ · seguridad: no aplica (funciones puras; al asesor no se le muestra la nota del negocio ni el atajo «Por asesor», probado) · trazabilidad ✅ (A1, A2, A3, A8, A10, A16, A18, A19, A20, A21, A23, A48, A49, A51).
- sin comprobar: que las formas de entrada encajen con los servicios reales (T011) y cómo se ven en pantalla.
- queda para la persona responsable: si se muestra «Ya respondidas» (cola de decisiones).

## T009 y T011 — 2026-12-28 (en revisión)
- T009: tercer y último arreglo en 7ad58c61: 71 de las 76 frases de encargo dan lo de antes y 5 cambian a propósito; 886 pruebas de IA; 465 alteraciones detectadas (informe del ayudante). Ronda 3 encargada a un revisor nuevo en Sonnet.
- T011: 2e42dd12. 565 pruebas de Redzy (en dos zonas, corridas de quien orquesta), `tsc` 0, `oxlint` 0; las pruebas anteriores de `resolver` sin cambios en sus afirmaciones. Ronda 1 encargada a un revisor nuevo en Sonnet. Límites que dejó anotados el ayudante, sin comprobar contra base real: `AnalyticsService.team` ordena por ventas sin desempate (con empates, «Ver más» de Equipo podría repetir u omitir a alguien; es de Informes); las páginas por salto de Conversaciones pueden correrse si entran o salen chats entre una página y la siguiente.
- A partir de aquí las revisiones nuevas van en Sonnet: la persona responsable cambió la sesión a ese modelo y no pidió otro.

## T009 — 2026-12-28
- status: complete
- commits: 800ae9dd (tarea), 41c87faf, 7ad58c61 y 869a2fba (arreglos tras las revisiones).
- red: tarea, 42 de 47; arreglos, 71, 61, 35 y 8 pruebas rojas antes de tocar el código.
- green: `vitest run src/modules/ai`, 24 archivos y 896 pruebas; `src/modules/redzy`, 565; `tsc -p tsconfig.build.json`, 0; `oxlint`, 0. Corridas de quien orquesta.
- files: `backend/src/modules/ai/providers/mock-redzy.ts` y su spec.
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1 changes-needed (5 should-fix, 2 detalles); ronda 2 changes-needed (2 should-fix, 1 detalle); ronda 3 (Sonnet) changes-needed (2 should-fix, 3 detalles, 1 pregunta). Tope de rondas gastado: las 3 correcciones se aplicaron y los 3 puntos que quedan se escribieron como límites (decisión en `decisions.md`). **La última corrección, 869a2fba, no la vio un revisor aparte.**
- controls: pruebas ✅ · compilación ✅ · seguridad: no aplica (IA de mentira, solo cuentas internas) · trazabilidad ✅ (A9, A19, A20, A21, A23, A25, A44).
- límites escritos en la cabecera del archivo: órdenes en «usted»; «un seguimiento» dentro de una pregunta propone crearlo (pide «sí»); «configura el canal» pide más datos; «el informe de camilo» en minúscula da el informe general. Para T015 y T020: usar en las pruebas de A25 frases que sí dan «no lo hago» (borra, exporta, cambia la contraseña).

## T011 y T013 — 2026-12-28 (en revisión), primera prueba con base real
- T011: arreglo en b5cdd28f (657 pruebas de Redzy, en dos zonas; `tsc` 0; `oxlint` 0). Ronda 2 encargada. Límite declarado por el ayudante y sin resolver: `TasksService.list` trae como máximo 200 por grupo; con más de 200 vencidos, «Ver más» saltaría a los de hoy sin mostrar el resto de vencidos.
- T013: a306b8c7, `POST /redzy/consultar`, 21 pruebas HTTP en una mini app. Ronda 1 encargada. Decisiones del ayudante, sin cambiar: el rechazo del observador va en el controlador (para que lea el texto del plan); la ruta no lleva `@LecturaDeSoporte()`, así que soporte en solo lectura no la usa, igual que `pedir`.
- prueba de quien orquesta, con la aplicación compilada y arrancada en el puerto 4200 contra `redzy_e2e_pantalla` y los usuarios de demostración: arranca sin error de dependencias; dueña: conversaciones de hoy, sin responder, informe de 7 días, equipo, contactos, seguimientos, IA y Redzy, actividad del equipo y resumen del día responden 200 con frase y cifras; asesor: sus conversaciones 200 y la actividad del equipo 403; observador 403; campo de más 400; id inventado 404. «Qué hizo el equipo» da «no hubo cambios», y la pantalla de auditoría de esa cuenta también está vacía. No es la prueba de T014: no comprueba las cifras contra las pantallas.

## T013 — 2026-12-28
- status: complete
- commits: a306b8c7 (tarea) y la prueba de la ventana de un minuto.
- red: 19 de 21 por la afirmación.
- green: `vitest run src/modules/redzy`, 657 pruebas; `redzy.controller.spec.ts`, 22; `tsc -p tsconfig.build.json`, 0; `nest build`, 0; la aplicación compilada arranca contra la base de pruebas y la ruta responde con los permisos esperados (corridas de quien orquesta).
- files: `backend/src/modules/redzy/redzy.controller.ts`, `redzy.module.ts`, `redzy.controller.spec.ts`.
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1 pass, 1 pregunta y 2 detalles: el soporte en solo lectura (a la cola, como review-after), el observador con cuerpo inválido recibe 400 en vez de 403 (se deja: no se ejecuta nada y solo se logra a mano) y la ventana del límite sin fijar (corregida). 24 alteraciones del revisor, 19 detectadas; de las 5 que sobrevivían, la de la ventana ya está cubierta.
- controls: pruebas ✅ · compilación ✅ · seguridad ✅ (permisos y cuenta probados por HTTP: cuenta ajena 403, sin cuenta 403, soporte en solo lectura 403, cuenta bloqueada 403, observador 403, cuerpo cerrado) · trazabilidad ✅ (A7, A22, A30, A32).
- nota: el límite de 60 por minuto cuenta por dirección IP y ruta, como en el resto del proyecto.

## T011 y T012 — 2026-12-28 (en revisión), frases escritas contra base real
- T011: último arreglo en 9611e9cb (758 pruebas de redzy y tasks, en dos zonas). Ronda 3 encargada.
- T012: ddcd0e5c (1.654 pruebas de redzy, ai y tasks; `tsc` 0; `oxlint` 0; `nest build` 0). Ronda 1 encargada. Decisiones del ayudante, a confirmar con la revisión: un resumen pedido junto a una tarea se avisa aparte; la consulta anterior que no valida no se escribe en las indicaciones; más de 12 meses sale como aclaración; el mensaje de una respuesta, de «no lo hago» y de «sin permiso» lo escribe la plataforma, nunca la IA.
- pendiente conocido: `frontend/e2e/redzy.spec.ts` «el resumen del día solo informa» fallará hasta T017 y T020, porque el panel actual solo muestra la frase.
- prueba de quien orquesta, aplicación compilada en el puerto 4200 contra `redzy_e2e_pantalla`, con la IA de prueba: «dígame las conversaciones de hoy», «el informe de hoy», «¿y en 7 días?» (pasando la consulta anterior), «qué hizo el equipo hoy», «¿Cómo va el día?», «Borra todos mis contactos» (no lo hace), «Etiqueta como Interesados…» (propone la tarea) y, como asesor, «qué hizo el equipo hoy» (su rol no lo permite). Todas 200 con lo esperado.

## T011 — 2026-12-28
- status: complete
- commits: 2e42dd12 (tarea), b5cdd28f y 9611e9cb (arreglos tras las revisiones).
- red: tarea, 96 de 226 por la afirmación; arreglos, 10 y 18 pruebas rojas antes de tocar el código.
- green: `vitest run src/modules/redzy src/modules/tasks`, 758 pruebas, con la zona de la máquina y con `TZ=UTC`; `tsc` 0; `oxlint` 0.
- files: `redzy-consultas.service.ts` y spec, `redzy-respuestas.ts` y spec, `redzy.schemas.ts` y spec, `tasks.service.ts` y `tasks.service.pagina.spec.ts`.
- firma final: `ejecutar(q: ConsultaResuelta, cursor?): Promise<RespuestaRedzy>`. `TasksService.list` gana `skip` y `take` opcionales; sin ellos no cambia.
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1 changes-needed (2 should-fix, 4 detalles, 2 preguntas: una destapó que quien orquesta había contradicho la spec aprobada sobre «qué hizo el equipo»); ronda 2 changes-needed (2 should-fix: quién aprobó y más de 200 seguimientos); ronda 3 pass, 1 detalle (páginas por posición, escrito como límite en el plan).
- controls: pruebas ✅ · compilación ✅ · seguridad ✅ (el revisor armó consultas y cursores a mano y ningún rol obtuvo datos ajenos) · trazabilidad ✅ (A1–A5, A8, A12–A14, A16, A18–A21, A23, A29, A30, A48–A51).
- sin comprobar: las cifras contra cada pantalla (T014 y T015).

## T017 — tabla de afirmaciones
- status: pruebas escritas, rojo **sin observar** (nadie ha corrido Playwright todavía). La cierra T021, que las pone en verde.
- 136 afirmaciones `expect` antiguas (líneas de la versión anterior a T017): 111 iguales, 23 adaptadas, 2 de baja con su motivo. Las filas «igual» se comprobaron con un guion: el texto de cada una sigue en la prueba nueva.
- green: `tsc --noEmit` 0; `eslint e2e/redzy.spec.ts e2e/redzy-deshacer.spec.ts` 0.
- rojo esperado: toda prueba que abre el panel con `abrirRedzy` falla en la pestaña «Conversación»; las de solo API, la del observador, las dos de la barra del celular y las que abren el panel sin esa ayuda (lista de «Lo que hizo Redzy») deben seguir pasando.
- pasos que cambian y no son `expect`: «Ver lo que hice» se reemplaza por tocar la pestaña «Lo que hizo Redzy»; «Pedirle algo» por «Conversación»; la respuesta simulada de `/redzy/pedir` lleva ahora `kind: "plan"`, como la del servidor.
- títulos que cambian: «‹Cancelar› no hace nada y vuelve a empezar» pasa a «‹Cancelar› descarta la propuesta y la conversación queda»; «no tapa el botón principal» a «no tapa la caja de escribir»; «se vuelve a ‹Pedirle algo›» a «se vuelve a ‹Conversación›».
- comprobaciones nuevas: pestaña «Conversación» al abrir; segunda frase del saludo; la propuesta dentro de `redzy-hilo`; Redzy `atiende` antes del «sí» y al terminar `celebra` (`data-pose`, imagen y «¡Listo!»), A46.

Lo que T020 y T021 deben respetar para que estas pruebas pasen:
- turnos `redzy-turno` con `data-de="persona|redzy"`, dentro de `redzy-hilo`. Preguntas, errores y «Listo: …» van dentro de un turno de Redzy, cada uno una sola vez; la región viva de anuncios va **fuera** de los turnos.
- `redzy-item` solo en la propuesta viva; al completarla no queda ninguno; al cancelarla queda `redzy-item-cerrado` con su título y sin «Sí, hazlo» ni «Cancelar».
- `redzy-cifra` va dentro de `redzy-respuesta` e incluye el nombre de la cifra; el resumen del día trae las seis en el orden del §0; una respuesta no lleva «Cancelar».
- `redzy-sugerida` en las preguntas sugeridas; el ejemplo de tarea es un botón cuyo nombre contiene «Etiqueta como interesados».
- un solo `redzy-escenario` montado, con `data-pose`, una imagen cuyo `src` nombra la pose y, tras una tarea, el estado «¡Listo!».
- la caja sigue siendo «Tarea para Redzy» y el botón «Enviar a Redzy» (el boceto los rotula distinto: manda el §0); al entrar se sigue viendo «Para dictar, usa el micrófono de tu teclado.» cuando no hay dictado.
- sin respuesta anterior, `pedir` manda exactamente `{ text }` (sin `context: null`).
- responderle a Redzy sigue uniendo lo pedido con la respuesta, con el aviso «queda muy largo» y lo escrito en la caja. Ese aviso hoy dice «Toca «Cancelar»», que ya no existe cuando solo hubo una pregunta: hay que cambiarle el texto (la prueba solo busca «queda muy largo»).
- el aviso «Deshacer» queda encima de la caja, sin taparla; ir a «Lo que hizo Redzy» y volver no borra el hilo.

### `redzy.spec.ts` (82)

| Línea de antes | Prueba | Afirmación antigua | Cómo queda | En qué se convierte o por qué |
| --- | --- | --- | --- | --- |
| 16 | (ayuda `abrirRedzy`) | `` await expect(panel(page)).toBeVisible(); `` | igual | sin cambios |
| 33 | «se abre desde cualquier pantalla y se cierra» | `` await expect(panel(app).getByText("¡Hola! Soy Redzy.")).toBeVisible(); `` | adaptada | «¡Hola, {primer nombre}!» y «Pregúntame por tu cuenta o pídeme una tarea.» (saludo nuevo, §0) |
| 35 | «se abre desde cualquier pantalla y se cierra» | `` await expect(panel(app)).toBeHidden(); `` | igual | sin cambios |
| 43 | «el panel cabe: sin desplazarse de lado y con todo lo táctil de al menos 44 px» | `` expect(await desplazamientoHorizontal(app)).toBe(0); `` | igual | sin cambios |
| 47 | «el panel cabe: sin desplazarse de lado y con todo lo táctil de al menos 44 px» | `` expect(caja.x).toBeLessThanOrEqual(1); `` | igual | sin cambios |
| 48 | «el panel cabe: sin desplazarse de lado y con todo lo táctil de al menos 44 px» | `` expect(caja.width).toBeGreaterThanOrEqual(ancho(app) - 2); `` | igual | sin cambios |
| 49 | «el panel cabe: sin desplazarse de lado y con todo lo táctil de al menos 44 px» | `` expect(caja.height).toBeGreaterThanOrEqual(app.viewportSize()!.height - 2); `` | igual | sin cambios |
| 51 | «el panel cabe: sin desplazarse de lado y con todo lo táctil de al menos 44 px» | `` expect(caja.width).toBeLessThanOrEqual(430); `` | igual | sin cambios |
| 55 | «el panel cabe: sin desplazarse de lado y con todo lo táctil de al menos 44 px» | `` expect(c.width).toBeGreaterThanOrEqual(44); `` | igual | sin cambios |
| 56 | «el panel cabe: sin desplazarse de lado y con todo lo táctil de al menos 44 px» | `` expect(c.height).toBeGreaterThanOrEqual(44); `` | igual | sin cambios |
| 60 | «el panel cabe: sin desplazarse de lado y con todo lo táctil de al menos 44 px» | `` expect(enviar.y + enviar.height).toBeLessThanOrEqual(app.viewportSize()!.height); `` | igual | sin cambios |
| 63 | «el panel cabe: sin desplazarse de lado y con todo lo táctil de al menos 44 px» | `` expect(c.height).toBeGreaterThanOrEqual(44); `` | adaptada | mide las preguntas sugeridas (`redzy-sugerida`) y el ejemplo de tarea, que reemplazan a los ejemplos; ahora exige que haya al menos uno de cada |
| 64 | «el panel cabe: sin desplazarse de lado y con todo lo táctil de al menos 44 px» | `` expect(c.x + c.width).toBeLessThanOrEqual(ancho(app)); `` | adaptada | igual que la línea 63, sobre las mismas opciones nuevas |
| 73 | «dictar: el micrófono se ofrece solo si el navegador lo sabe hacer, y no rompe nada si no» | `` expect(c.width).toBeGreaterThanOrEqual(44); `` | igual | sin cambios |
| 74 | «dictar: el micrófono se ofrece solo si el navegador lo sabe hacer, y no rompe nada si no» | `` expect(c.height).toBeGreaterThanOrEqual(44); `` | igual | sin cambios |
| 76 | «dictar: el micrófono se ofrece solo si el navegador lo sabe hacer, y no rompe nada si no» | `` await expect(panel(app).getByText("Para dictar, usa el micrófono de tu teclado.")).toBeVisible(); `` | igual | sin cambios |
| 101 | «con voz simulada, lo dictado llega a la caja» | `` await expect(panel(app).getByRole("textbox", { name: "Tarea para Redzy" })).toHaveValue("Resúmeme el día"); `` | igual | sin cambios |
| 109 | «el resumen del día solo informa: no pide ‹sí›» | `` await expect(panel(app).getByTestId("redzy-item")).toContainText("Resumen del día"); `` | adaptada | el resumen es una respuesta (`redzy-respuesta`) con 6 `redzy-cifra`; el título «Resumen del día» ya no existe (§0: el resumen pasa a ser una respuesta) |
| 110 | «el resumen del día solo informa: no pide ‹sí›» | `` await expect(panel(app).getByText(/seguimientos vencidos/)).toBeVisible(); `` | adaptada | cifra «Seguimientos vencidos», dentro de las seis comprobadas en orden con sus nombres |
| 111 | «el resumen del día solo informa: no pide ‹sí›» | `` await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0); `` | igual | sin cambios |
| 112 | «el resumen del día solo informa: no pide ‹sí›» | `` await expect(panel(app).getByRole("button", { name: "Cancelar" })).toBeVisible(); `` | baja | una respuesta no propone nada: no hay «Cancelar» (§3: solo la propuesta viva lo tiene). Se comprueba que no está y que la caja queda lista |
| 119 | «etiquetar: muestra a cuántos afecta y ejemplos, y solo ejecuta tras ‹Sí, hazlo›» | `` await expect(tarjeta).toContainText("Etiquetar con «Interesado»"); `` | igual | sin cambios |
| 120 | «etiquetar: muestra a cuántos afecta y ejemplos, y solo ejecuta tras ‹Sí, hazlo›» | `` await expect(tarjeta).not.toContainText("No encontré"); `` | igual | sin cambios |
| 121 | «etiquetar: muestra a cuántos afecta y ejemplos, y solo ejecuta tras ‹Sí, hazlo›» | `` await expect(tarjeta).toContainText(/Afecta a \d+ contactos?/); `` | igual | sin cambios |
| 123 | «etiquetar: muestra a cuántos afecta y ejemplos, y solo ejecuta tras ‹Sí, hazlo›» | `` await expect(panel(app).getByText(/Listo: etiqueté a \d+ contactos/)).toBeVisible(); `` | adaptada | lo mismo, leído en un turno de Redzy del hilo (`redzy-turno[data-de=redzy]`) |
| 124 | «etiquetar: muestra a cuántos afecta y ejemplos, y solo ejecuta tras ‹Sí, hazlo›» | `` await expect(panel(app).getByRole("button", { name: "Pedirle otra cosa" })).toBeVisible(); `` | adaptada | «Pedirle otra cosa» desaparece (§0): sin «Sí, hazlo», sin `redzy-item` y con la caja habilitada |
| 130 | «‹Cancelar› no hace nada y vuelve a empezar» | `` await expect(panel(app).getByTestId("redzy-item")).toBeVisible(); `` | igual | sin cambios |
| 132 | «‹Cancelar› no hace nada y vuelve a empezar» | `` await expect(panel(app).getByText("¡Hola! Soy Redzy.")).toBeVisible(); `` | baja | «Cancelar» ya no vuelve al saludo (§0: descarta solo la propuesta y el hilo queda). Se comprueba lo contrario: sigue el turno de la persona, la propuesta queda como `redzy-item-cerrado` y no hay botones |
| 133 | «‹Cancelar› no hace nada y vuelve a empezar» | `` await expect(panel(app).getByTestId("redzy-item")).toHaveCount(0); `` | igual | sin cambios |
| 139 | «si no entiende, pregunta y no propone nada» | `` await expect(panel(app).getByText(/No te entendí bien/)).toBeVisible(); `` | adaptada | lo mismo, leído en un turno de Redzy del hilo (`redzy-turno[data-de=redzy]`) |
| 140 | «si no entiende, pregunta y no propone nada» | `` await expect(panel(app).getByTestId("redzy-item")).toHaveCount(0); `` | igual | sin cambios |
| 141 | «si no entiende, pregunta y no propone nada» | `` await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0); `` | igual | sin cambios |
| 147 | «si pregunta, se le puede responder y no pierde lo que se pidió antes» | `` await expect(panel(app).getByText(/¿Para quién es el mensaje\?/)).toBeVisible(); `` | adaptada | lo mismo, leído en un turno de Redzy del hilo (`redzy-turno[data-de=redzy]`) |
| 149 | «si pregunta, se le puede responder y no pierde lo que se pidió antes» | `` await expect(panel(app).getByTestId("redzy-item").first()).toContainText("Programar un mensaje para María Fernanda"); `` | igual | sin cambios |
| 150 | «si pregunta, se le puede responder y no pierde lo que se pidió antes» | `` await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toBeVisible(); `` | igual | sin cambios |
| 151 | «si pregunta, se le puede responder y no pierde lo que se pidió antes» | `` await expect(panel(app).getByRole("button", { name: "Cancelar" })).toBeVisible(); `` | igual | sin cambios |
| 152 | «si pregunta, se le puede responder y no pierde lo que se pidió antes» | `` await expect(panel(app).getByRole("textbox", { name: "Tarea para Redzy" })).toHaveValue(""); `` | igual | sin cambios |
| 158 | «una respuesta demasiado larga no se recorta: avisa, no envía y deja lo escrito» | `` await expect(panel(app).getByText(/¿Para quién es el mensaje\?/)).toBeVisible(); `` | adaptada | lo mismo, leído en un turno de Redzy del hilo (`redzy-turno[data-de=redzy]`) |
| 161 | «una respuesta demasiado larga no se recorta: avisa, no envía y deja lo escrito» | `` await expect(panel(app).getByText(/queda muy largo/)).toBeVisible(); `` | igual | sin cambios |
| 162 | «una respuesta demasiado larga no se recorta: avisa, no envía y deja lo escrito» | `` await expect(panel(app).getByRole("textbox", { name: "Tarea para Redzy" })).toHaveValue(larga); `` | igual | sin cambios |
| 178 | «si la segunda acción falla, al reintentar no se repite la que ya se hizo» | `` await expect(panel(app).getByText("Falló la segunda.")).toBeVisible(); `` | adaptada | lo mismo, leído en un turno de Redzy del hilo (`redzy-turno[data-de=redzy]`) |
| 180 | «si la segunda acción falla, al reintentar no se repite la que ya se hizo» | `` await expect(panel(app).getByText("Listo: una.")).toBeVisible(); `` | adaptada | lo mismo, leído en un turno de Redzy del hilo (`redzy-turno[data-de=redzy]`) |
| 181 | «si la segunda acción falla, al reintentar no se repite la que ya se hizo» | `` await expect(panel(app).getByTestId("redzy-item")).toHaveCount(1); `` | igual | sin cambios |
| 182 | «si la segunda acción falla, al reintentar no se repite la que ya se hizo» | `` await expect(panel(app).getByTestId("redzy-item")).toContainText("Segunda tarea"); `` | igual | sin cambios |
| 184 | «si la segunda acción falla, al reintentar no se repite la que ya se hizo» | `` await expect(panel(app).getByRole("button", { name: "Pedirle otra cosa" })).toBeVisible(); `` | adaptada | «Pedirle otra cosa» desaparece: espera «Listo: dos.» y comprueba que no queda «Sí, hazlo» ni `redzy-item` |
| 185 | «si la segunda acción falla, al reintentar no se repite la que ya se hizo» | `` expect(enviadas).toEqual(["una", "dos", "dos"]); `` | igual | sin cambios |
| 186 | «si la segunda acción falla, al reintentar no se repite la que ya se hizo» | `` await expect(panel(app).getByText("Listo: una.")).toBeVisible(); `` | adaptada | lo mismo, leído en un turno de Redzy del hilo (`redzy-turno[data-de=redzy]`) |
| 187 | «si la segunda acción falla, al reintentar no se repite la que ya se hizo» | `` await expect(panel(app).getByText("Listo: dos.")).toBeVisible(); `` | adaptada | lo mismo, en un turno de Redzy; ahora va antes de mirar lo enviado, para esperar a que termine |
| 193 | «preparar una difusión abre el asistente con el nombre ya puesto y no envía nada» | `` await expect(panel(app).getByText(/tú eliges la plantilla/)).toBeVisible(); `` | igual | sin cambios |
| 195 | «preparar una difusión abre el asistente con el nombre ya puesto y no envía nada» | `` await expect(app).toHaveURL(/\/difusiones\/nueva\?nombre=/); `` | igual | sin cambios |
| 196 | «preparar una difusión abre el asistente con el nombre ya puesto y no envía nada» | `` await expect(panel(app)).toBeHidden(); `` | igual | sin cambios |
| 205 | «programa un mensaje para un chat con la ventana abierta, muestra el texto y la hora, y solo sale tras el ‹sí›» | `` await expect(tarjeta).toContainText("Programar un mensaje para María Fernanda"); `` | igual | sin cambios |
| 206 | «programa un mensaje para un chat con la ventana abierta, muestra el texto y la hora, y solo sale tras el ‹sí›» | `` await expect(tarjeta).toContainText("Hola, ¿sigues interesada?"); `` | igual | sin cambios |
| 207 | «programa un mensaje para un chat con la ventana abierta, muestra el texto y la hora, y solo sale tras el ‹sí›» | `` await expect(tarjeta).toContainText("Sale:"); `` | igual | sin cambios |
| 209 | «programa un mensaje para un chat con la ventana abierta, muestra el texto y la hora, y solo sale tras el ‹sí›» | `` await expect(panel(app).getByText("Listo: dejé el mensaje programado.")).toBeVisible(); `` | adaptada | lo mismo, leído en un turno de Redzy del hilo (`redzy-turno[data-de=redzy]`) |
| 210 | «programa un mensaje para un chat con la ventana abierta, muestra el texto y la hora, y solo sale tras el ‹sí›» | `` expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0); `` | igual | sin cambios |
| 216 | «sin decir para quién, Redzy pregunta y no programa nada» | `` await expect(panel(app).getByText(/¿Para quién es el mensaje\?/)).toBeVisible(); `` | adaptada | lo mismo, leído en un turno de Redzy del hilo (`redzy-turno[data-de=redzy]`) |
| 217 | «sin decir para quién, Redzy pregunta y no programa nada» | `` await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0); `` | igual | sin cambios |
| 224 | «sugerir plantilla muestra su texto y no pide ‹sí› porque no envía nada» | `` await expect(tarjeta).toContainText("Plantilla sugerida"); `` | igual | sin cambios |
| 225 | «sugerir plantilla muestra su texto y no pide ‹sí› porque no envía nada» | `` await expect(tarjeta).toContainText("ya estamos disponibles"); `` | igual | sin cambios |
| 226 | «sugerir plantilla muestra su texto y no pide ‹sí› porque no envía nada» | `` await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0); `` | igual | sin cambios |
| 234 | «otra cuenta no puede programar en un chat de esta» | `` expect(ajena.status()).toBe(404); `` | igual | sin cambios |
| 244 | «lo que el asesor no puede hacer a mano, Redzy tampoco: etiquetar en masa queda bloqueado» | `` await expect(panel(app).getByText("Tu rol no puede hacer esto")).toBeVisible(); `` | igual | sin cambios |
| 245 | «lo que el asesor no puede hacer a mano, Redzy tampoco: etiquetar en masa queda bloqueado» | `` await expect(panel(app).getByRole("button", { name: "Sí, hazlo" })).toHaveCount(0); `` | igual | sin cambios |
| 249 | «lo que el asesor no puede hacer a mano, Redzy tampoco: etiquetar en masa queda bloqueado» | `` expect((await envio).postDataJSON()).toEqual({ text: "Resúmeme el día" }); `` | igual | sin cambios |
| 257 | «no ve a Redzy (ni el botón de arriba ni el de la barra del celular)» | `` await expect(app.getByRole("button", { name: "Redzy, tu asistente" })).toHaveCount(0); `` | igual | sin cambios |
| 258 | «no ve a Redzy (ni el botón de arriba ni el de la barra del celular)» | `` if (enCelular(app)) await expect(app.getByRole("navigation", { name: "Navegación principal" }).getByRole("link", { name: "Resumen" })).toBeVisible(); `` | igual | sin cambios |
| 265 | «otra cuenta no entra: sin sesión no pasa y con la sesión de otra empresa no toca nada de esta» | `` expect(sin.status()).toBe(401); `` | igual | sin cambios |
| 272 | «otra cuenta no entra: sin sesión no pasa y con la sesión de otra empresa no toca nada de esta» | `` expect(mover.status()).toBe(404); `` | igual | sin cambios |
| 275 | «otra cuenta no entra: sin sesión no pasa y con la sesión de otra empresa no toca nada de esta» | `` expect(etiquetar.status()).toBe(200); `` | igual | sin cambios |
| 276 | «otra cuenta no entra: sin sesión no pasa y con la sesión de otra empresa no toca nada de esta» | `` expect(((await etiquetar.json()) as { changed: number }).changed).toBe(0); `` | igual | sin cambios |
| 285 | «ocupa el puesto de Resumen; Resumen se abre desde ‹Más› y ‹Ayuda› sigue donde estaba» | `` await expect(barra.getByTestId("redzy-en-barra")).toBeVisible(); `` | igual | sin cambios |
| 286 | «ocupa el puesto de Resumen; Resumen se abre desde ‹Más› y ‹Ayuda› sigue donde estaba» | `` await expect(barra.getByRole("link", { name: "Resumen" })).toHaveCount(0); `` | igual | sin cambios |
| 288 | «ocupa el puesto de Resumen; Resumen se abre desde ‹Más› y ‹Ayuda› sigue donde estaba» | `` expect(nombres).toEqual(["Más", "Redzy", "Contactos", "Ayuda"]); `` | igual | sin cambios |
| 290 | «ocupa el puesto de Resumen; Resumen se abre desde ‹Más› y ‹Ayuda› sigue donde estaba» | `` expect(celda.height).toBeGreaterThanOrEqual(44); `` | igual | sin cambios |
| 292 | «ocupa el puesto de Resumen; Resumen se abre desde ‹Más› y ‹Ayuda› sigue donde estaba» | `` await expect(app.getByRole("menu").getByRole("menuitem", { name: /Resumen/ })).toBeVisible(); `` | igual | sin cambios |
| 300 | «dentro de un chat (sin barra de abajo) Redzy se abre con su botón redondo de la cabecera» | `` await expect(boton).toBeVisible(); `` | igual | sin cambios |
| 302 | «dentro de un chat (sin barra de abajo) Redzy se abre con su botón redondo de la cabecera» | `` expect(c.width).toBeGreaterThanOrEqual(44); `` | igual | sin cambios |
| 303 | «dentro de un chat (sin barra de abajo) Redzy se abre con su botón redondo de la cabecera» | `` expect(c.height).toBeGreaterThanOrEqual(44); `` | igual | sin cambios |
| 304 | «dentro de un chat (sin barra de abajo) Redzy se abre con su botón redondo de la cabecera» | `` expect(c.x + c.width).toBeLessThanOrEqual(ancho(app)); `` | igual | sin cambios |
| 306 | «dentro de un chat (sin barra de abajo) Redzy se abre con su botón redondo de la cabecera» | `` await expect(panel(app)).toBeVisible(); `` | igual | sin cambios |
| 308 | «dentro de un chat (sin barra de abajo) Redzy se abre con su botón redondo de la cabecera» | `` expect(await desplazamientoHorizontal(app)).toBe(0); `` | igual | sin cambios |

### `redzy-deshacer.spec.ts` (54)

| Línea de antes | Prueba | Afirmación antigua | Cómo queda | En qué se convierte o por qué |
| --- | --- | --- | --- | --- |
| 18 | (ayuda `abrirRedzy`) | `` await expect(panel(page)).toBeVisible(); `` | igual | sin cambios |
| 31 | (ayuda `hacerSeguimiento`) | `` expect(res.status()).toBe(200); `` | igual | sin cambios |
| 43 | «sale abajo con ‹Deshacer›, cabe, no tapa el botón principal y deshace con un toque» | `` await expect(aviso).toBeVisible(); `` | igual | sin cambios |
| 44 | «sale abajo con ‹Deshacer›, cabe, no tapa el botón principal y deshace con un toque» | `` await expect(aviso).toContainText("Creó el seguimiento"); `` | igual | sin cambios |
| 46 | «sale abajo con ‹Deshacer›, cabe, no tapa el botón principal y deshace con un toque» | `` expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0); `` | igual | sin cambios |
| 48 | «sale abajo con ‹Deshacer›, cabe, no tapa el botón principal y deshace con un toque» | `` expect(caja.x).toBeGreaterThanOrEqual(0); `` | igual | sin cambios |
| 49 | «sale abajo con ‹Deshacer›, cabe, no tapa el botón principal y deshace con un toque» | `` expect(caja.x + caja.width).toBeLessThanOrEqual(ancho(app)); `` | igual | sin cambios |
| 50 | «sale abajo con ‹Deshacer›, cabe, no tapa el botón principal y deshace con un toque» | `` expect(caja.y + caja.height).toBeLessThanOrEqual(alto(app)); `` | igual | sin cambios |
| 52 | «sale abajo con ‹Deshacer›, cabe, no tapa el botón principal y deshace con un toque» | `` expect(caja.y).toBeGreaterThan(alto(app) / 2 - 150); `` | igual | sin cambios |
| 55 | «sale abajo con ‹Deshacer›, cabe, no tapa el botón principal y deshace con un toque» | `` expect(tam.height).toBeGreaterThanOrEqual(44); `` | igual | sin cambios |
| 56 | «sale abajo con ‹Deshacer›, cabe, no tapa el botón principal y deshace con un toque» | `` expect(tam.width).toBeGreaterThanOrEqual(44); `` | igual | sin cambios |
| 59 | «sale abajo con ‹Deshacer›, cabe, no tapa el botón principal y deshace con un toque» | `` expect(principal.y + principal.height).toBeLessThanOrEqual(alto(app)); `` | adaptada | el control principal de abajo ahora es «Enviar a Redzy»: queda dentro de la pantalla («Pedirle otra cosa» desaparece, §0) |
| 60 | «sale abajo con ‹Deshacer›, cabe, no tapa el botón principal y deshace con un toque» | `` expect(caja.y + caja.height).toBeLessThanOrEqual(principal.y + 1); `` | adaptada | el aviso termina antes de la caja «Tarea para Redzy» (no la tapa) |
| 63 | «sale abajo con ‹Deshacer›, cabe, no tapa el botón principal y deshace con un toque» | `` await expect(app.getByText("Listo: lo deshice.")).toBeVisible(); `` | igual | sin cambios |
| 64 | «sale abajo con ‹Deshacer›, cabe, no tapa el botón principal y deshace con un toque» | `` await expect(aviso).toBeHidden(); `` | igual | sin cambios |
| 67 | «sale abajo con ‹Deshacer›, cabe, no tapa el botón principal y deshace con un toque» | `` await expect(panel(app).locator('[data-testid="redzy-accion"][data-estado="UNDONE"]').first()).toContainText("Creó el seguimiento"); `` | igual | sin cambios |
| 77 | «a los pocos segundos el aviso se va, pero la acción sigue en la lista con su botón» | `` await expect(aviso).toBeVisible(); `` | igual | sin cambios |
| 79 | «a los pocos segundos el aviso se va, pero la acción sigue en la lista con su botón» | `` await expect(aviso).toBeHidden(); `` | igual | sin cambios |
| 82 | «a los pocos segundos el aviso se va, pero la acción sigue en la lista con su botón» | `` await expect(fila).toContainText("Creó el seguimiento"); `` | igual | sin cambios |
| 83 | «a los pocos segundos el aviso se va, pero la acción sigue en la lista con su botón» | `` await expect(fila.getByRole("button", { name: "Deshacer" })).toBeVisible(); `` | igual | sin cambios |
| 91 | «pasados los 10 s no reaparece al volver de pestaña, aunque no se haya deshecho nada» | `` await expect(panel(app).getByTestId("redzy-aviso-deshacer")).toBeVisible(); `` | igual | sin cambios |
| 95 | «pasados los 10 s no reaparece al volver de pestaña, aunque no se haya deshecho nada» | `` await expect(panel(app).getByRole("button", { name: "Pedirle otra cosa" })).toBeVisible(); `` | adaptada | de vuelta en «Conversación», el turno de la persona con lo que pidió sigue ahí («Pedirle otra cosa» desaparece) |
| 96 | «pasados los 10 s no reaparece al volver de pestaña, aunque no se haya deshecho nada» | `` await expect(panel(app).getByTestId("redzy-aviso-deshacer")).toHaveCount(0); `` | igual | sin cambios |
| 103 | «lo que no se puede recoger se avisa antes del ‹sí›: un mensaje programado que sale si llega la hora» | `` await expect(tarjeta).toContainText("ya no se puede recoger"); `` | igual | sin cambios |
| 104 | «lo que no se puede recoger se avisa antes del ‹sí›: un mensaje programado que sale si llega la hora» | `` expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0); `` | igual | sin cambios |
| 114 | «si se deshace desde la lista y se vuelve a ‹Pedirle algo›, el aviso no ofrece de nuevo lo ya deshecho ni reinicia su cuenta» | `` await expect(panel(app).getByTestId("redzy-aviso-deshacer")).toBeVisible(); `` | igual | sin cambios |
| 118 | «si se deshace desde la lista y se vuelve a ‹Pedirle algo›, el aviso no ofrece de nuevo lo ya deshecho ni reinicia su cuenta» | `` await expect(fila).toHaveAttribute("data-estado", "UNDONE"); `` | igual | sin cambios |
| 120 | «si se deshace desde la lista y se vuelve a ‹Pedirle algo›, el aviso no ofrece de nuevo lo ya deshecho ni reinicia su cuenta» | `` await expect(panel(app).getByRole("button", { name: "Pedirle otra cosa" })).toBeVisible(); `` | adaptada | igual que la línea 95 |
| 121 | «si se deshace desde la lista y se vuelve a ‹Pedirle algo›, el aviso no ofrece de nuevo lo ya deshecho ni reinicia su cuenta» | `` await expect(panel(app).getByTestId("redzy-aviso-deshacer")).toHaveCount(0); `` | igual | sin cambios |
| 131 | «lista lo hecho con quién lo aprobó y se deshace desde ahí, sin salirse de lado» | `` await expect(fila).toBeVisible(); `` | igual | sin cambios |
| 132 | «lista lo hecho con quién lo aprobó y se deshace desde ahí, sin salirse de lado» | `` await expect(fila).toContainText("Aprobó"); `` | igual | sin cambios |
| 133 | «lista lo hecho con quién lo aprobó y se deshace desde ahí, sin salirse de lado» | `` await expect(fila).toContainText(/Afectó a 1 seguimiento/); `` | igual | sin cambios |
| 134 | «lista lo hecho con quién lo aprobó y se deshace desde ahí, sin salirse de lado» | `` expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0); `` | igual | sin cambios |
| 137 | «lista lo hecho con quién lo aprobó y se deshace desde ahí, sin salirse de lado» | `` expect(cajaFila.x + cajaFila.width).toBeLessThanOrEqual(ancho(app)); `` | igual | sin cambios |
| 138 | «lista lo hecho con quién lo aprobó y se deshace desde ahí, sin salirse de lado» | `` expect(await fila.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true); `` | igual | sin cambios |
| 142 | «lista lo hecho con quién lo aprobó y se deshace desde ahí, sin salirse de lado» | `` expect(tam.height).toBeGreaterThanOrEqual(44); `` | igual | sin cambios |
| 144 | «lista lo hecho con quién lo aprobó y se deshace desde ahí, sin salirse de lado» | `` await expect(fila).toHaveAttribute("data-estado", "UNDONE"); `` | igual | sin cambios |
| 145 | «lista lo hecho con quién lo aprobó y se deshace desde ahí, sin salirse de lado» | `` await expect(fila).toContainText("Deshecha por"); `` | igual | sin cambios |
| 146 | «lista lo hecho con quién lo aprobó y se deshace desde ahí, sin salirse de lado» | `` await expect(fila.getByRole("button", { name: "Deshacer" })).toHaveCount(0); `` | igual | sin cambios |
| 153 | «la pestaña y todo lo táctil miden al menos 44 px y la lista vacía o llena cabe» | `` expect(c.height).toBeGreaterThanOrEqual(44); `` | adaptada | la pestaña «Pedirle algo» se mide ahora como «Conversación» (§0) |
| 154 | «la pestaña y todo lo táctil miden al menos 44 px y la lista vacía o llena cabe» | `` expect(c.x + c.width).toBeLessThanOrEqual(ancho(app)); `` | adaptada | igual que la línea 153 |
| 157 | «la pestaña y todo lo táctil miden al menos 44 px y la lista vacía o llena cabe» | `` expect(await desplazamientoHorizontal(app)).toBeLessThanOrEqual(0); `` | igual | sin cambios |
| 159 | «la pestaña y todo lo táctil miden al menos 44 px y la lista vacía o llena cabe» | `` await expect(panel(app).getByRole("textbox", { name: "Tarea para Redzy" })).toBeVisible(); `` | igual | sin cambios |
| 172 | «el asesor no ve ni deshace lo del gerente; el dueño sí; otra empresa no entra» | `` expect(delAsesor.items.some((i) => i.id === actionId)).toBe(false); `` | igual | sin cambios |
| 173 | «el asesor no ve ni deshace lo del gerente; el dueño sí; otra empresa no entra» | `` expect((await app.request.post(url, { headers: cabeceras("asesor"), data: {} })).status()).toBe(404); `` | igual | sin cambios |
| 174 | «el asesor no ve ni deshace lo del gerente; el dueño sí; otra empresa no entra» | `` expect((await app.request.post(url, { headers: cabeceras("otraEmpresa"), data: {} })).status()).toBe(404); `` | igual | sin cambios |
| 176 | «el asesor no ve ni deshace lo del gerente; el dueño sí; otra empresa no entra» | `` expect(deOtra.items.some((i) => i.id === actionId)).toBe(false); `` | igual | sin cambios |
| 177 | «el asesor no ve ni deshace lo del gerente; el dueño sí; otra empresa no entra» | `` expect((await app.request.get("/api/redzy/acciones", { headers: cabeceras("observador") })).status()).toBe(403); `` | igual | sin cambios |
| 178 | «el asesor no ve ni deshace lo del gerente; el dueño sí; otra empresa no entra» | `` expect((await app.request.get("/api/redzy/acciones")).status()).toBe(401); `` | igual | sin cambios |
| 182 | «el asesor no ve ni deshace lo del gerente; el dueño sí; otra empresa no entra» | `` expect(dueno.status()).toBe(200); `` | igual | sin cambios |
| 183 | «el asesor no ve ni deshace lo del gerente; el dueño sí; otra empresa no entra» | `` expect(await dueno.json()).toMatchObject({ ok: true, undone: 1 }); `` | igual | sin cambios |
| 184 | «el asesor no ve ni deshace lo del gerente; el dueño sí; otra empresa no entra» | `` expect((await app.request.post(url, { headers: cabeceras("propietario"), data: {} })).status()).toBe(409); `` | igual | sin cambios |
| 196 | «el asesor ve y deshace lo suyo desde el panel» | `` await expect(fila.getByRole("button", { name: "Deshacer" })).toBeVisible(); `` | igual | sin cambios |
| 198 | «el asesor ve y deshace lo suyo desde el panel» | `` await expect(fila).toHaveAttribute("data-estado", "UNDONE"); `` | igual | sin cambios |

## T019 — 2026-12-28
- status: complete
- commits: 6719f51d (tarea), b8db7bb9 (arreglo de la ronda 1) y el arreglo de los dos detalles de la ronda 2.
- sin prueba automática en el repositorio: el proyecto no tiene pruebas unitarias de pantalla. Se comprobó con guiones fuera del repositorio, que corren el almacén, el servicio, la sesión y el cliente HTTP reales con un servidor falso: 20 casos del ayudante, 19 del revisor y 6 de quien orquesta, todos en verde; los 6 últimos en rojo antes de cada arreglo.
- green: `tsc --noEmit` y `eslint src/features/redzy`, 0. La compilación de pantalla se corre con las pruebas de T020.
- files: `frontend/src/features/redzy/api/redzy.service.ts`, `frontend/src/features/redzy/store/conversacion.store.ts`.
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1 changes-needed (1 should-fix: errores en inglés; 1 pregunta: reintentar un turno antiguo); ronda 2 pass con 2 detalles, ambos corregidos sin revisor aparte.
- controls: pruebas (guiones, ver arriba) ✅ · compilación: tipos ✅ · seguridad ✅ (no guarda nada en el navegador; descarta lo de otra cuenta, persona o hilo limpiado) · trazabilidad ✅ (A33, A35, A36, A42, A43).
- para T022: el almacén no escucha la sesión; debe llamar a `limpiar()` al cambiar de cuenta o cerrar sesión.

## T014 — 2026-12-28
- status: complete
- commits: 9640d3b8 (tarea) y 5b110f4c (refuerzo tras la revisión).
- green: `redzy-preguntar.e2e-spec.ts`, 25 de 25, contra la base de pruebas; `oxlint --type-aware` del archivo, 0.
- files: `backend/test/redzy-preguntar.e2e-spec.ts`.
- risk: nivel 1, un revisor con contexto nuevo.
- review: ronda 1 changes-needed (1 should-fix: el aislamiento entre cuentas no se comprobaba en pendientes, informe ni cambios del equipo; 4 detalles); ronda 2 pass, con las alteraciones que antes sobrevivían ahora detectadas.
- controls: pruebas ✅ · lint ✅ · seguridad ✅ (cuentas propias que la prueba borra; ninguna frase sale de la máquina) · trazabilidad ✅ (A5, A6, A7, A15, A17, A20, A22, A26, A27, A30).
- a sabiendas: si la corrida cruza la medianoche de Bogotá, las pruebas de «hoy» pueden fallar una vez; se vuelve a correr.

## T012 — 2026-12-28
- status: complete
- commits: la tarea y sus arreglos de cada ronda; los últimos, a67abeee (la IA no redacta) y bcb951b0 (detalles de la ronda 3).
- green: pruebas de `src/modules/redzy` y `src/modules/ai`, 1705 de 1705; las cuatro pruebas de servidor de Redzy contra la base de pruebas, 89 pasan y 8 se omiten; `tsc -p tsconfig.build.json` y `oxlint --type-aware`, 0.
- risk: nivel 1, un revisor con contexto nuevo por ronda.
- review: ronda 1 changes-needed; ronda 2 changes-needed (el texto de la IA podía afirmar cosas falsas); ronda 3 pass con 3 detalles. Los 3 y el tope de largo del texto de la IA se corrigieron sin revisor aparte (las tres rondas ya se usaron).
- controls: pruebas ✅ · compilación ✅ · lint ✅ · seguridad ✅ (nada que escriba la IA se muestra como hecho de la cuenta) · trazabilidad ✅ (A22, A31, A44 y el §0).
- sin comprobar: con un proveedor de IA real (T024).

## T015 — 2026-12-28
- status: complete
- commits: 63e54469 (42 pruebas) y los refuerzos de la revisión 0cd03f96, 9ffeb703 y el de más tiempo.
- red: en `escritorio-1440`, contra la pantalla anterior, fallan las de este archivo porque no existen `redzy-hilo` ni la pestaña «Conversación». Las añadidas tras la revisión no se han corrido: se corren al terminar T020 y T022.
- files: `frontend/e2e/redzy-{chat,preguntas,privacidad,aspecto}.spec.ts`.
- review: ronda 1 changes-needed (3 should-fix), ronda 2 changes-needed (1 should-fix, 1 detalle), ronda 3 pass (1 detalle, corregido).
- para la corrida de cierre (T026): la API de pruebas necesita `ENABLE_DEV_TOOLS=true` y `META_APP_SECRET` igual a `E2E_META_APP_SECRET`; sin eso, A49 y parte de A50 se omiten y la suite sale verde igual.

## T017 — 2026-12-28
- status: complete
- commits: 6d3e8cbb, c54c2c91, y la prueba de la propuesta reemplazada en 0cd03f96 y 9ffeb703.
- red: en `escritorio-1440`, contra la pantalla anterior, fallan por lo mismo que T015. La prueba de la propuesta reemplazada no se ha corrido: se corre al terminar T021.
- files: `frontend/e2e/redzy.spec.ts`, `frontend/e2e/redzy-deshacer.spec.ts`.
- review: ronda 1 changes-needed (faltaba exigir que una propuesta vieja no se pueda aprobar), ronda 2 changes-needed (la prueba nueva tenía las frases en mal orden), ronda 3 pass.

## T028 — 2026-12-28
- status: complete
- red: `inbox.service.sin-responder.spec.ts` (6 casos) y `test/sin-responder.e2e-spec.ts` fallaron sin el cambio; tras la revisión, 4 pruebas nuevas en rojo antes de corregir (cuenta vencida, respuesta de la IA, paso a asesor sin reloj, plazo vencido al nacer)
- green: pruebas del servidor 5460 de 5460; 12 archivos de pruebas con base real relacionados: 140 en verde, 8 saltadas, y `cuenta-bloqueada` en verde con `BOLD_SANDBOX=true` puesto fuera (sin esa variable falla la firma del aviso de pago)
- files: bandeja, tablero, paso a asesor (`routing.service.ts`), pruebas; spec (A52, A53), plan (fila T028), decisiones
- risk: tier 1 — 1 revisor
- review: 6 hallazgos (1 blocker, 3 should-fix, 1 question, 1 nit), ledger L144–L149, todos corregidos. Comprobados con la prueba en rojo, sin verificador aparte; sin segunda ronda de revisión sobre las correcciones
- controls: pruebas ✅ compilación ✅ estilo ✅ (0 errores) trazabilidad ✅ (A52 y «Behaviour») seguridad: consultas acotadas a la cuenta; `pnpm audit --prod` del servidor da 21 avisos (7 altos) que ya estaban: este cambio no toca dependencias
- no ejecutado: la batería completa de pruebas con base real (se cortó a los 10 minutos) y las de pantalla con este cambio; quedan para T026

## T020 y T021 — 2026-12-28
- status: complete (queda el hallazgo L153 para comprobar con T022)
- red: pruebas de pantalla escritas antes de construir (T015, `63e54469`); «al reintentar la última pregunta» vista en rojo antes de corregir
- green: en computador y celular, `redzy-chat` 26 (+4 saltadas) y 30, `redzy-preguntas` 15 y 15, `redzy` 23 (+2 saltadas) y 25, `redzy-deshacer` 9 y 9
- risk: tier 1 — 1 revisor por ronda
- review: ronda 1, L137–L143 corregidos; ronda 2, L150–L152 corregidos, L153 abierto
- controls: pruebas ✅ compilación ✅ (tipos, `next build`) estilo ✅ (ESLint) trazabilidad ✅ (A37–A39, A43, A53) seguridad: sin dependencias nuevas
- en rojo a propósito: `redzy-privacidad` 4 (vaciar el chat al salir o cambiar de cuenta, T022) y `redzy-aspecto` A47 en ambos anchos (el botón «Sí, hazlo» no contrasta con un color de marca claro, T023)
- no ejecutado: anchos 1024 y 375; quedan para T026

## T022 — 2026-12-28
- status: complete
- commit: 205a1231 (base eec70bef)
- red: redzy-privacidad.spec.ts, 4 casos de «A38» fallan en 1440 y el nuevo de «al volver a la cuenta» también
- green: privacidad 1440 10/10; móvil 390 3 pasan y 7 se saltan
- risk: nivel 1 · review: ronda 1, sin hallazgos (pass) · L153 cerrado
- controls: pruebas ✅ compilación ✅ seguridad ✅ (sin dependencias nuevas) trazabilidad ✅ (A38)

## T023 — 2026-12-28
- status: complete
- commit: 08dac153
- red: redzy-aspecto A47, «Sí, hazlo» sobre #ffe14d con contraste 1.30
- green: aspecto 1440, 390 y 360 pasan
- nota: la caché de Turbopack sirvió la hoja de estilos anterior; se compiló de nuevo apartándola.
- risk: nivel 1 · review: ronda 1, sin hallazgos (pass)
- controls: pruebas ✅ compilación ✅ seguridad ✅ trazabilidad ✅ (A47)

## T020 (corrección de dos detalles de la ronda 3) — 2026-12-28
- commit: eeec8e25. Reintentar y volver a fallar dejaba el botón fuera de la vista; la prueba se vio fallar en 1440 y 360 y pasa. No abre ronda nueva (ya gastadas 3); quedó dentro del cambio que vio la ronda 3 de T028, sin observaciones.

## T028 (correcciones de la ronda 2) — 2026-12-28
- status: parked (ver cola de decisiones)
- commit: 0b293ed4
- red: 9 pruebas fallan antes de corregir; green: 356 archivos y 5469 pruebas; 75 con base real y 8 saltadas
- risk: nivel 1 · review: ronda 3 de 3, changes-needed: 2 nuevas confirmadas (L164, L165) y 1 ya conocida (L156)
- verificación de hallazgos: por reproducción con prueba temporal, no con agente verificador
- controls: pruebas ✅ compilación ✅ estilo ✅ (sin errores) seguridad: sin dependencias nuevas; avisos anteriores a la rama (servidor 7 altos en undici, web 1 alto en ws) trazabilidad ✅ (A52, A53)
- pantallas con el código final: preguntar 15/15 en 1440 y 360; chat 26 (4 saltadas) y 30; privacidad 10/10. Recorrido en 375: 16/17, falla en la Bandeja, que la rama no toca (no comprobado en desarrollo).


## T025 — 2026-12-28
- status: complete
- commits: 5ccbf9fe, 1c28a69a, dc9f5667, 2fb1a097
- diseño contra el boceto, con revisor aparte mirando capturas: primera pasada «fix» (botones fuera de la tarjeta, atajos viejos que se quedaban, lista sin decir su orden, cifra sin negrita, tema oscuro sin borde, «espera» en minúscula); segunda «fix» (tarea de ejemplo tapada a 360, «respondida», encabezado «Chats»); tercera «ship»
- red: cada ajuste con su prueba vista fallar (lo último: «Asesor 2» con el 2 en negrita)
- green: chat 1440 28 (4 saltadas) y 360 32; preguntas 15/15 en 1440 y 360; redzy 1366 23 (2 saltadas) y 390 25; aspecto 1440, 390 y 360; privacidad 10; deshacer 9; servidor 65 con base real (8 saltadas) y 802 del módulo redzy (las 5470 completas, antes de los dos últimos cambios de texto)
- capturas: `02-DOCS/wiki/sdd/verifications/redzy-preguntar-capturas/` (boceto y 30 pantallas, claro y oscuro)
- risk: nivel 1 · review: 3 rondas; la tercera aprobó con 1 nit, corregido después (2fb1a097) sin otra ronda
- sin captura: «pensando» y errores (los cubren pruebas); con la ventana entre 621 y unos 700 px de alto la tarea de ejemplo se ve al deslizar (L171, se deja así)
- controls: pruebas ✅ compilación ✅ estilo ✅ seguridad ✅ (sin dependencias nuevas; el texto se parte en nodos de React) trazabilidad ✅ (boceto aprobado, A40)

## Cierre — 2026-12-29 · se junta desarrollo, T028 corregida y plan Básico
- unión: `86c95daa` integra desarrollo con el PR 374; único choque, el registro de decisiones (se conservan las dos partes)
- L165: el aviso de demora anterior se quita de la cola antes de poner el nuevo; comprobado con el Redis de pruebas que agregar dos veces el mismo identificador no cambia nada
- L164: cualquier salida del turno de la IA sin escribirle al cliente, también un fallo, marca el chat como sin responder
- plan Básico: Redzy no consulta, propone ni ejecuta seguimientos, embudo ni flujos; el asesor ve «Quién me escribió» en lugar de «Mis seguimientos»
- red: 1 de aviso de demora, 4 de salidas de la IA, 15 del servidor de Redzy y 1 de pantalla, vistas fallar antes
- autorización: la persona responsable, «sí, corrige y monta otro PR para todo»; `recover` no aplica a fallas `should-fix`, se anota en decisions.md
- base de pruebas: las cuentas de demostración estaban sembradas antes del PR 374 (plan «Básico»); se pasaron a «Profesional», como hace hoy la siembra, solo en las bases `redzy_e2e_*`
- T024 (frases contra IA real): **no ejecutada**, no hay llave de prueba
- revisión de cierre: ronda 1 (L172–L178) corregida; ronda 2 aprobada, con 2 menores aparcados: en Básico un seguimiento sin fecha se pregunta antes de negarse (L179); un 403 al tocar «Sí, hazlo» deja la propuesta abierta (L180, ya pasaba)
- controls: pruebas ✅ compilación ✅ estilo ✅ seguridad ✅ (sin dependencias nuevas) trazabilidad ✅; batería completa de pantallas y T024 **no ejecutadas**. Acta: `verifications/redzy-preguntar-2026-12-29.md`
- visto en revisión, sin reproducir y anterior a la rama: un mensaje que llega mientras la IA contesta no agenda otro turno (`agent.service.ts`, `debounce`) y puede quedar sin contar

## Después del cierre — 2026-12-29 — dos tareas sumadas al PR 375 (decisión de la persona responsable: «Dentro del PR 375»)
- status: complete
- mensaje que llega mientras la IA contesta: rojo en `test/ia-mientras-responde.e2e-spec.ts` (1 respuesta y sin contar) → verde; commit `b19afcfe`
- librerías: `undici`, `ws`, `engine.io-client`; commit `f87e1e26`
- risk: tier 1 · review: 3 por corregir corregidos en la ronda 1, aprobada la ronda 2; aparcados L183, L185, L186
- controls: pruebas ✅ compilación ✅ estilo ✅ seguridad ✅ trazabilidad ✅ (A52); batería completa de pantallas, imagen de Docker y T024 **no ejecutadas**. Acta: `verifications/redzy-preguntar-2026-12-29-r2.md`
