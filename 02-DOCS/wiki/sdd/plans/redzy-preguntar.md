---
type: plan
title: Plan — Redzy asistente, entrega 1: preguntar, en un chat moderno
description: Plan a nivel de estructura para que Redzy responda preguntas con datos de la cuenta dentro de un chat en hilo — contratos, formas, flujos y pruebas.
tags: [sdd, plan, redzy]
timestamp: 2026-12-28T00:00:00Z
topic: sdd
slug: redzy-preguntar
status: approved
branch: feat/redzy-asistente
---

# Plan — Redzy asistente, entrega 1: preguntar, en un chat moderno

> Spec: [../specs/redzy-preguntar.md](../specs/redzy-preguntar.md) · Constitution: [../constitution.md](../constitution.md) · Status: approved — la persona responsable dio el visto bueno el 2026-12-28 en autopiloto («Sí, empieza»), no punto por punto: lo revisa después, sobre este documento
> Last updated: 2026-12-28

## 0. Global Constraints

- **Stack (regla 1):** NestJS 12, Prisma 7, PostgreSQL 16, Redis/BullMQ, Next.js 16 (App Router), React 19, Tailwind 4, TanStack Query, TypeScript, zod, pnpm, Vitest (backend), Playwright (frontend).
- **Ninguna dependencia nueva.** El almacén del hilo usa `zustand`, que ya está en `frontend/package.json` (no es parte de la regla 1). Ni librería de animación, ni de pestañas, ni de accesibilidad.
- **Pruebas (regla 2):** todo comportamiento nuevo trae su prueba. Antes del PR pasan limpios `pnpm lint`, `pnpm test`, `pnpm build` en `backend/` y `pnpm lint`, `pnpm build`, `pnpm test:e2e` en `frontend/`. `pnpm test:e2e` es la batería completa; en la máquina de trabajo se corre por tandas de archivo y ancho hasta cubrirla entera.
- **Anchos de Playwright (los seis):** `escritorio-1440`, `escritorio-1366`, `escritorio-1024`, `movil-390`, `movil-375`, `movil-360`.
- **Convenciones (regla 3):** entradas con zod (`@Body({ schema })`); imports relativos del backend terminan en `.js`; textos de interfaz en español; commits con gitmoji, sin firma ni pie de IA (regla 6).
- **Módulos (regla 4):** `redzy` no toca tablas de otro módulo: usa el servicio que ese módulo exporta. Sin ciclos.
- **Sin cambios en `backend/prisma/`:** ni esquema, ni índices, ni migraciones. Si una tarea cree necesitar uno, se detiene y va a la cola de decisiones (es ruta siempre humana, `REVIEW.md`).
- **Aislamiento (regla 7):** toda consulta filtra por el `accountId` de `TenantContext.current()`. Cada endpoint nuevo trae su prueba de que otra cuenta no accede.
- **Contraste (regla 13):** todo texto cumple AA: 4,5 a 1 como mínimo. Vale para tema claro, tema oscuro y cualquier color de marca. El texto sobre `var(--brand)` (el sello «IA») se pinta oscuro o blanco según cuál cumpla con ese color.
- **Respuesta percibida (regla 14):** al enviar, la señal «Trabajando…» aparece en menos de 400 ms.
- **Roles:** usan Redzy `OWNER`, `ADMIN`, `MANAGER`, `ADVISOR`. `VIEWER` recibe 403. Quién puede cada consulta:

  | Consulta | OWNER | ADMIN | MANAGER | ADVISOR |
  | --- | --- | --- | --- | --- |
  | `CONVERSATIONS`, `REPORT`, `CONTACTS`, `FOLLOWUPS`, `DAY_SUMMARY` | sí | sí | sí | sí, solo lo suyo |
  | `CONVERSATIONS` con estado `UNASSIGNED` | sí | sí | sí | no |
  | `TEAM` | sí | sí | sí | solo sus propias cifras |
  | cualquier consulta filtrada por **otro** asesor | sí | sí | sí | no |
  | `AI_ACTIVITY` | sí | sí | sí | no |
  | `TEAM_ACTIVITY` | sí | sí | no | no |

- **IA:** una sola llamada por pregunta escrita o dictada, tarea `SUMMARIZE` sin `humanAttended` (cuenta para el tope diario, igual que hoy). La IA devuelve una propuesta de una **lista cerrada**; nunca fechas calculadas ni cifras. A la IA le llegan solo: la frase de la persona, el catálogo que ya se manda hoy (nombres de etiquetas, etapas y plantillas), la fecha y la consulta anterior entendida. **Nunca** resultados: ni nombres, teléfonos o mensajes de clientes, ni listas, ni cifras.
- **Esquema que se envía a la IA:** nunca `propuestaSchema` directo. Se envía `propuestaParaIASchema`, plano: campos obligatorios que admiten `null`, sin uniones anidadas. Topes medidos sobre lo que genera `zodOutputFormat` (los de Claude 5.5 y anteriores, que incluyen `claude-haiku-5-5`): **como máximo 24 campos opcionales y 16 campos con unión**; el esquema plano no puede pasar de 20 y 14 (medido el 2026-12-28: 9 opcionales y 13 uniones, contando también las que viajan en `$defs`: queda una sola unión antes del tope propio y tres antes del documentado). Reglas de forma de la misma documentación que el esquema generado debe cumplir: `additionalProperties: false` en todo objeto y ninguna de `oneOf`, `not`, `minimum`, `maximum`, `maxItems`, `nullable`. El ayudante del SDK ya mueve a la descripción lo que no se admite (por ejemplo el máximo de 3 acciones) y genera `additionalProperties: false` para cualquier tipo de objeto de zod; por eso `query` y `period` del plano pueden dejar pasar campos desconocidos al leer la respuesta, para que los rechace la validación estricta. La respuesta de la IA se pasa a la forma estricta y se valida con `propuestaSchema` antes de usarla.
- **Indicaciones y esquema dicen lo mismo:** el texto que pide la forma del JSON en `redzy.prompts.ts` describe los seis campos del esquema plano (`message`, `needsClarification`, `actions`, `query`, `unsupported`, `extra`), con `null` donde no aplique. El esquema plano tolera que falten `query`, `unsupported` o `extra` (valen `null`, `false`, `false`): los proveedores que no obligan el esquema pueden omitirlos.
- **Consulta anterior, formato exacto:** una línea en las indicaciones, `Consulta anterior: <JSON>`, con `type`, `period`, `state`, `advisorName`, `tagName`, `channel`, `status` y `bucket` (los que haya). El campo `search` **nunca** va en esa línea.
- **Sin IA:** preguntas sugeridas, atajos, opciones de una aclaración y «Ver más» van por `POST /redzy/consultar`, que no llama a la IA. «Reintentar» repite el mismo camino de lo que falló: `pedir` si fue una pregunta escrita, `consultar` si fue un atajo.
- **Límites:** texto 2–600 caracteres; listas de 10 por página; periodo máximo 366 días; `pedir` 20 por minuto (el de hoy), `consultar` 60 por minuto.
- **Zona horaria:** `Account.timezone` (por defecto `America/Bogota`). Fechas escritas en `es-CO`.
- **Interfaz:** colores y letra de `frontend/src/app/globals.css`. Único color fijo nuevo: el escenario `#151518` (el del ingreso), oscuro en los dos temas. Sello y aro con `var(--brand)`. Todo lo que se toca mide ≥ 44 px. Animaciones que no terminan solas (flotar, puntos de «Trabajando…») van con `motion-safe:`. Panel: pantalla completa en celular, ≤ 430 px de ancho en computador, caja de escribir fija abajo, sin desplazamiento lateral.
- **Imagen de Redzy según el momento:** al abrir, `saluda`; mientras busca o ejecuta, `trabaja`; al responder o esperar un «sí», `atiende`; al terminar una tarea, `celebra`. Archivos en `frontend/public/redzy/`.
- **Selectores que no cambian:** un solo `role="dialog"` de nombre «Redzy»; botón «Cerrar»; `data-testid` `redzy-item`, `redzy-accion` (+ `data-estado`), `redzy-aviso-deshacer`, `redzy-en-barra`, `redzy-en-chat`; caja «Tarea para Redzy»; botones «Enviar a Redzy», «Dictar por voz», «Dejar de dictar», «Sí, hazlo», «Cancelar», «Deshacer»; enlace «Abrir y revisar»; pestaña «Lo que hizo Redzy»; `data-tour="redzy"` solo en los botones que abren el panel.
- **Selectores nuevos:** `redzy-hilo`, `redzy-turno` (+ `data-de="persona|redzy"`), `redzy-respuesta`, `redzy-cifra`, `redzy-fila`, `redzy-atajo`, `redzy-sugerida`, `redzy-trabajando`, `redzy-escenario` (+ `data-pose="saluda|trabaja|atiende|celebra"`), `redzy-item-cerrado`.
- **Textos exactos nuevos:** pestaña «Conversación»; saludo «¡Hola, {primer nombre}!» y «Pregúntame por tu cuenta o pídeme una tarea.»; títulos «Puedes preguntarme» y «O pedirme una tarea»; botón «Nueva» con nombre accesible «Nueva conversación»; estados «Listo para ayudarte», «Trabajando…» y «Espera tu «sí»»; en cada fila, botón «Abrir»; «Ver más»; enlaces «Ver los {N} en la Bandeja» y «Ver el informe completo»; «Reintentar»; «Eso todavía no lo hago.»; «Tu rol no permite ver esto.»; «Puedo mirar hasta 12 meses. Dime un periodo más corto.»; «La otra pregunta mándamela aparte.»; «No pude consultarlo. Intenta de nuevo.»; sin datos: «{Periodo} no ha escrito nadie.» (por ejemplo, «Hoy no ha escrito nadie.»), solo si `wrote` e `importedOnly` son 0; si `wrote` es 0 e `importedOnly` no: «{Periodo} no hay mensajes nuevos. En el historial importado hay {N} personas que escribieron.»; con `wrote` mayor que 0 e `importedOnly` mayor que 0 se agrega la nota «En el historial importado hay {N} más.»; en un periodo ya cerrado las dos primeras van en pasado («Ayer no escribió nadie.», «Ayer no hubo mensajes nuevos. …»); nota del periodo: «Aparte, a {N} les escribió el negocio y no han escrito en este periodo.»; estado al terminar una tarea: «¡Listo!». El «Ver todos» de la spec se escribe «Ver los {N} en la Bandeja»; los seguimientos, como contactos y auditoría, usan «Ver más».
- **Nombres de las cifras:** del periodo, «Te escribieron», «Siguen sin respuesta» y «Ya respondidas». De lo pendiente, los de la Bandeja: «Sin responder», «Sin leer», «Vencidas», «Sin asignar», «Requiere asesor». Del informe, los de Informes: «Chats atendidos», «Contactos nuevos», «Tiempo de respuesta», «Ventas». De la IA: «Resueltos por la IA», «Pasados a un asesor», «Tareas de Redzy». De seguimientos: «Vencidos», «De hoy», «Próximos». Del resumen del día: «Te escribieron», «Siguen sin respuesta», «Seguimientos vencidos», «Seguimientos de hoy», «Contactos nuevos», «Ventas». «Ventas» muestra el valor ganado y, al lado, cuántas ventas fueron. «Sin responder», a secas, nombra solo la cifra de la Bandeja.
- **Frases de un periodo (T008 y T011):** (1) las cifras son de personas y la lista es de chats: el total de la lista nunca se presenta como «Te escribieron», y una persona con dos chats sale en dos renglones; (2) con canal, responsable o etiqueta en la consulta, toda frase lo nombra, también la del cero y la del historial: canal «por {canal}» («por el chat web» para el canal web), etiqueta «con la etiqueta «{etiqueta}»» (por ejemplo, «Hoy no ha escrito nadie por Instagram.»); el responsable cambia la frase: «{Periodo} a {asesor} le escribieron N personas…», «{Periodo} no le ha escrito nadie a {asesor}.», «de {asesor}» en las frases que cuentan chats («Hay 12 chats sin responder de Camilo.», «Hay 2 chats de Camilo que requieren asesor.»), y «en los chats de {asesor}» en las que hablan de mensajes o del historial: la frase del cero dice «Hoy no hay mensajes nuevos en los chats de Camilo. En su historial importado hay 2 personas que escribieron.», y la nota que acompaña a una respuesta con datos, «En el historial importado hay 1 más en los chats de Camilo.»; (3) «Ya respondidas» está en consulta con la persona responsable (cola de decisiones): va como un elemento más de la lista de cifras, de modo que quitarla sea borrar una línea y su prueba; (4) una respuesta con periodo nunca enlaza a la Bandeja con una cifra, porque la Bandeja no muestra lo archivado ni filtra por fechas: usa «Ver más»; (5) las fechas llevan el año cuando no son del año en curso, en el nombre del periodo y en los renglones; (6) un periodo está cerrado cuando termina antes de hoy en la zona horaria de la cuenta (ayer, la semana pasada, el mes pasado, un rango cuyo último día ya pasó): ahí las frases del cero de quién escribió van en pasado («Ayer no escribió nadie.», «Ayer no le escribió nadie a Camilo.», «Ayer no hubo mensajes nuevos…»); en uno abierto van en presente. Excepción: con un estado en la consulta la frase habla de cómo están los chats ahora y va siempre en presente («No hay chats sin responder en los que hayan escrito ayer.»); (7) el periodo que se nombra es el que se usó: un rango que termina en el futuro se nombra hasta hoy, y solo uno que empieza después de hoy se nombra como se pidió; (8) el informe se presenta con «Este es el informe de {periodo}.» y, sin datos (tampoco en el embudo), «No hay datos en el informe de {periodo}.»; la actividad de la IA sin datos, «{Periodo} no hubo actividad de la IA ni de Redzy.», en pasado también con un periodo abierto; con un responsable que no está en las cifras del equipo, «{persona} no aparece en las cifras del equipo.».
- **La IA no redacta nada de lo que lee la persona (T012).** El texto de la IA no se muestra nunca. Con una propuesta de tareas la plataforma escribe «Esto es lo que haría. Revísalo antes de aprobar.». Cuando la IA no tiene suficiente, solo dice QUÉ falta en el campo `missing` del esquema plano (`TOPIC`, `CONTACT`, `DATE_TIME`, `TAG`, `STAGE`, `TEMPLATE`, `MESSAGE_TEXT`; sin valor, `TOPIC`) y la plataforma hace la pregunta, con las opciones reales de la cuenta: TOPIC «No te entendí bien. ¿Quieres saber de tus chats, ver el informe o pedirme una tarea, como etiquetar contactos?» (al asesor, que no etiqueta en lote, «…como programar un mensaje?»); CONTACT «¿De qué contacto? Dime su nombre o su teléfono.»; DATE_TIME «¿Para qué día y a qué hora?»; TAG «¿Qué etiqueta? Tienes: {etiquetas}.» o «No tienes etiquetas todavía.»; STAGE «¿De qué etapa a cuál? Tienes: {etapas}.» o «No tienes etapas todavía.»; TEMPLATE «¿Cuál plantilla? Tienes: {plantillas}.» o «No tienes plantillas aprobadas todavía.»; MESSAGE_TEXT «¿Qué quieres que diga el mensaje?». Las listas muestran como mucho 8 nombres. Un periodo que el tema no admite (por ejemplo, seguimientos de esta semana) es «Eso todavía no lo hago.», y la consulta anterior de «lo mío» viaja como `"yo"`, no con el nombre. Las opciones son como mucho 8 nombres, sin repetir, y si hay más se dice cuántos («… y 2 más.»). En STAGE solo van las etapas abiertas. El largo del `message` de la IA no tiene tope: como no se muestra, no tumba una respuesta buena.
- **Límites conocidos de las cifras de un periodo, comprobados en el código y fuera de este trabajo:** un chat queda «esperando» solo si lo atiende una persona o si los tiempos de respuesta de la cuenta están encendidos (`inbox.service.ts`, recepción, y `routing.service.ts` `startSla`); la recepción fecha el último mensaje del chat con la hora del proveedor, así que un mensaje viejo que llegue con más de 5 minutos de retraso después de otro más nuevo puede dejar ese chat fuera de un periodo.
- **Límite conocido de «Ver más»:** las páginas de conversaciones, equipo y seguimientos se cortan por posición. Si entre una página y la siguiente se cierra o entra un renglón, la siguiente puede saltar o repetir uno. Volver a preguntar da la lista al día.
- **Ejemplos de «O pedirme una tarea»** (son dos de los que el panel ya trae hoy, tareas que Redzy ya hace; al tocarlos llenan la caja, como hoy): `OWNER`, `ADMIN` y `MANAGER`: «Etiqueta como interesados a los que preguntaron por precio esta semana». `ADVISOR`: «Programa un mensaje para Ana en una hora».
- **Lo que cambia a propósito (boceto aprobado):** la pestaña «Pedirle algo» pasa a «Conversación»; el saludo y los ejemplos de hoy se reemplazan; «Pedirle otra cosa» y «Ver lo que hice» desaparecen; «Cancelar» descarta solo la propuesta viva y el hilo queda; el resumen del día pasa a ser una respuesta.
- **Verificación local:** API de prueba en 4200 y web en 3200 con base propia de pruebas. Nunca los puertos 3000/4000 ni la base `redzy`. Antes de cualquier `migrate`, `seed` o arranque de API de prueba se imprime el destino de `DATABASE_URL` (sin contraseña).

## 1. Context & constraints

- Criterios que dan forma al diseño: A1–A4 (qué se cuenta y con qué nombre), A5–A7 y A14–A17 (rol y cuenta), A8–A13 y A24 (periodos), A22 (aclaración con opciones), A27 (nada de clientes hacia la IA), A29–A30 (listas largas), A33–A38 y A42–A44 (el hilo y su vida), A39 (lo de hoy sigue igual), A40, A41, A45 y A47 (celular, tema, movimiento y contraste), A46 (imagen según el momento).
- Lo que ya existe y se reutiliza: `RedzyService.pedir/ejecutar` y su lista cerrada de acciones; `AiGatewayService.run` (tope, llave por cuenta, registro sin texto); `InboxService.counts/list`; `AnalyticsService.overview/team`, que ya limitan al asesor a lo suyo con `TenantContext`; `IdentityService.list` (con total); `TasksService.counts/list`; `AuditService.listForAccount`; `UsersService.listMembers`; `ChannelsService.list`; `TagsService.list`; `rangoDelPeriodo` y `startOfDayInZone`; `HojaInferior`; fichas de `globals.css` (`--chat-bg`, `--bubble-out`, `.bandeja-puntos`, `.login-flota`); el ayudante `contraste()` de `frontend/e2e/coexistencia.spec.ts`; la Bandeja ya lee `vista`, `responsable`, `etiqueta` y `canal` de la dirección (`frontend/src/features/inbox/lib/filters.ts`).
- Lo que no existe y se agrega: contar y listar chats donde el cliente escribió en una ventana de tiempo; total de una lista de la Bandeja con filtros combinados; rangos de «ayer», semana, mes y fechas en la zona de la cuenta; informes sobre un rango cualquiera; total de la auditoría; el hilo de conversación en pantalla.
- Comprobado en el código: Contactos y la auditoría no reciben filtros por la dirección; por eso sus listas largas usan «Ver más».
- Fuera de alcance que el diseño no debe invadir (spec §Non-goals): movimiento 3D y voz; cambiar o enviar algo nuevo; resumir mensajes; gráficas y exportes; guardar charlas en el servidor; filtros nuevos en otras pantallas; el botón que abre a Redzy; avisos por iniciativa de Redzy.
- Hallazgo que el diseño respeta sin arreglar: `daily` de Informes no se reutiliza. El corte de «hoy» de los seguimientos con la hora del servidor ya se corrigió aparte (PR 371, fusionado el 2026-12-28) y llegó a esta rama al ponerla al día.

## 2. Architecture

```text
 navegador                                           servidor (módulo redzy)
┌───────────────────────────┐   POST /redzy/pedir {text, context?}    ┌──────────────────────┐
│ PanelRedzy (chat en hilo) │ ──────────────────────────────────────► │ RedzyService.pedir   │
│  · escenario / cabecera   │                                         │  1 llamada ──► [AiGatewayService] ─► IA
│  · hilo de turnos         │ ◄── PlanRedzy {kind, answer|items|…} ── │  (solo entiende)     │        (externa)
│  · caja + micrófono       │                                         └──────────┬───────────┘
│                           │   POST /redzy/consultar {query, cursor?}           │ propuesta {query}
│ useConversacionRedzy      │ ──────────────────────────────────────► ┌──────────▼───────────┐
│  (memoria, por persona    │                                         │ RedzyConsultasService│
│   y cuenta)               │ ◄────────── {answer} ────────────────── │  resolver → ejecutar │
└───────────────────────────┘        (sin IA)                         └──┬───┬───┬───┬───┬───┘
                                                                         │   │   │   │   │
                                                   Inbox  Analytics  Identity  Tasks  Audit  (+ Users, Channels, Tags, Tenancy)
                                                                         │
                                                              ┌──────────▼───────────┐
                                                              │ redzy-respuestas     │ puro: frase, cifras, lista, atajos
                                                              └──────────────────────┘
```

- **`redzy.schemas`** (interno) — las listas cerradas: periodo, consulta propuesta, consulta resuelta, respuesta y tabla de roles por consulta.
- **`redzy.prompts`** (interno) — las indicaciones a la IA, ahora con las consultas y la consulta anterior.
- **`RedzyService.pedir`** (interno) — una llamada a la IA y reparto: acciones (como hoy) o consulta.
- **`RedzyConsultasService`** (interno, nuevo) — convierte nombres en ids, aplica rol y periodo, llama al servicio dueño de cada dato y entrega la respuesta. No llama a la IA.
- **`redzy-respuestas`** (interno, nuevo, sin dependencias) — arma la frase, las cifras, la lista y los atajos de cada tipo de respuesta.
- **`rangoFlexible`** en `analytics/period.ts` (interno) — convierte un periodo dicho con palabras en dos instantes, en la zona de la cuenta.
- **`InboxService.listFiltered` y `activityInWindow`** (internos, nuevos) — lista con total y actividad de una ventana, con las reglas de visibilidad de la Bandeja.
- **`AnalyticsService.overview/team`** (interno) — aceptan además un rango explícito. El módulo exporta el servicio.
- **`AuditService.countForAccount`** (interno, nuevo) — total con las mismas exclusiones que la lista.
- **IA de prueba `mock-redzy`** (interno) — entiende las preguntas de la spec para las pruebas de pantalla.
- **`useConversacionRedzy`** (interno, nuevo) — el hilo en memoria, atado a persona y cuenta.
- **`PanelRedzy` y sus piezas** (interno) — escenario, cabecera, hilo, respuesta, propuesta de acción, sugeridas y caja.
- **IA** (externa) — el proveedor de la cuenta o el de la plataforma, por el gateway.

**Decisión principal:** la IA solo entiende la frase y devuelve una consulta de una lista cerrada; la plataforma calcula las cifras con los servicios que ya alimentan cada pantalla y redacta la respuesta con plantillas. La alternativa era un ciclo de herramientas donde la IA recibe los resultados y redacta libre. Se descarta porque manda datos de clientes a la IA (A27), puede inventar o redondear cifras (spec §What it must respect), y gasta dos o más usos por pregunta contra el tope de la cuenta.

**Segunda decisión:** el hilo vive en un almacén en memoria atado a `usuario + cuenta`, no en `useState` del panel ni en el servidor. Así sobrevive a «Abrir» y a cerrar el panel (A35), y se borra solo cuando cambia la persona o la cuenta (A37, A38). Hoy el estado vive en el panel y se queda al cambiar de cuenta.

**Tercera decisión:** un segundo endpoint sin IA para todo lo que la plataforma ya sabe qué consulta es. Atajos y sugeridas no esperan a la IA y no gastan tope.

## 3. Interfaces & contracts

```text
Periodo  (lo devuelve la IA; las fechas las calcula la plataforma. El tipo se define y se exporta en `analytics/period.ts`; `redzy.schemas.ts` lo importa y arma su esquema zod con la misma forma: `redzy` depende de `analytics`, nunca al revés)
  { kind: TODAY | YESTERDAY | THIS_WEEK | LAST_WEEK | THIS_MONTH | LAST_MONTH }
  { kind: LAST_N_DAYS, days: 1..3660 }
  { kind: RANGE, from: YYYY-MM-DD, to: YYYY-MM-DD }
  - el esquema acepta periodos largos a propósito: quien decide que 367 días es demasiado es `resolver`, para poder avisar el máximo (A24).

ConsultaPropuesta  (lista cerrada; nombres, nunca ids)
  CONVERSATIONS { period?, state?: UNANSWERED|UNREAD|OVERDUE|UNASSIGNED|HANDOFF, advisorName?, tagName?, channel?: tipo de canal }
  REPORT        { period? }
  TEAM          { period?, advisorName? }
  CONTACTS      { tagName?, status?: NEW|INTERESTED|CUSTOMER|LOST, search? }
  FOLLOWUPS     { bucket?: OVERDUE|TODAY|UPCOMING }
  AI_ACTIVITY   { period? }
  TEAM_ACTIVITY { period?, advisorName? }
  DAY_SUMMARY   {}
  - CONVERSATIONS sin period y sin state = quiénes escribieron hoy; con state y sin period = pendientes de ahora.
  - En las demás, period ausente = TODAY.
  - Cada tipo admite solo sus campos. Si la frase pide un filtro que ese tipo no tiene, la IA marca unsupported: no se responde a medias.

PropuestaDeLaIA = { message, needsClarification, actions[≤3], query?: ConsultaPropuesta, unsupported?: boolean, extra?: boolean }   // forma estricta: con ella se valida
  - a la IA se le pide `propuestaParaIASchema` (plano) y `aPropuestaEstricta(plana) -> PropuestaDeLaIA` la convierte; lo que no convierte se trata como «la IA devolvió algo fuera de la lista».
  - actions y query no vienen juntos; si vienen, manda query.
  - unsupported: la frase pide algo fuera de las dos listas.
  - extra: la frase traía una segunda pregunta que se dejó por fuera.

ConsultaResuelta  (ids de la cuenta; viaja al navegador y vuelve como context o query)
  { type, period?: Periodo, state?, assigneeId?, tagId?, channelIds?: string[], status?, search?, bucket? }
  - los nombres para mostrar los pone siempre el servidor a partir de los ids; nunca se confía en un nombre que mande el navegador.
  - al escribir la línea «Consulta anterior», los ids se convierten en nombres de la cuenta (asesor, etiqueta, tipo de canal) y `search` se omite.
```

```text
RedzyService.pedir({ text, context?: ConsultaResuelta }) -> PlanRedzy
  PlanRedzy = { kind: plan|answer|clarify|unsupported|denied,
                message, needsClarification, items[],          // lo de hoy, sin cambios
                answer?: RespuestaRedzy, options?: { label, query: ConsultaResuelta }[],
                examples?: string[], notice?: string }
  - una sola llamada a la IA; no escribe nada.
  - sin context, el cuerpo aceptado sigue siendo exactamente { text }.
  - extra = true -> notice «La otra pregunta mándamela aparte.»
  - errores: 403 VIEWER · 503 tope diario, tope mensual, cuenta bloqueada o IA caída, con los textos de hoy · 400 si la IA devuelve algo fuera de la lista.
  - si la IA devuelve la acción DAY_SUMMARY, se trata como la consulta DAY_SUMMARY.

RedzyConsultasService.resolver(propuesta: ConsultaPropuesta) -> ConsultaResuelta | Aclaracion | Negada | FueraDeRango
  - asesor por nombre: miembros activos, comparación sin tildes ni mayúsculas; coincide el nombre completo o su comienzo en palabras enteras («maría», «maría fernanda» para María Fernanda Ríos; «mar» no). Con dos palabras o más, si alguien se llama exactamente así, solo cuentan los exactos («Camilo Ruiz» no trae a «Camilo Ruiz Pérez»); con una sola palabra no hay esa preferencia.
      0 coincidencias -> Aclaracion sin opciones («No encontré a «X» en tu equipo.»)
      2 o más          -> Aclaracion «¿A cuál «X» te refieres?» con una opción por persona (label = nombre completo, query lista para ejecutar); si dos rótulos coinciden, cada uno lleva además el correo («Camilo Ruiz · correo»)
      quien pregunta es ADVISOR: nunca hay aclaración. Si alguna coincidencia es él, se resuelve a sí mismo; si hay coincidencias y ninguna es él -> Negada; si no hay -> la aclaración sin opciones.
  - etiqueta por nombre: gana la escrita igual; si no hay, la única que coincide sin tildes ni mayúsculas; si quedan varias -> Aclaracion «¿Cuál etiqueta «X»?» con una opción por etiqueta; si no existe -> Aclaracion («No existe la etiqueta «X».»). Con varias personas y varias etiquetas a la vez, la pregunta es «¿A cuál te refieres?» y las opciones combinan las dos (ninguna pierde un filtro).
  - canal: el tipo se convierte en los ids de los canales de ese tipo; ninguno -> Aclaracion («No tienes canales de {tipo}.»); más de 20 -> Aclaracion sin opciones («Tienes más de 20 canales de {tipo}. Todavía no puedo filtrar por ese tipo de canal.»), porque la Bandeja usa como mucho 20 ids por filtro y recorta el resto sin avisar.
  - orden: primero el asesor y su permiso, después el periodo (un asesor que pide lo de otro con un periodo muy largo lee que su rol no lo permite).
  - rol: según la tabla del §0 -> Negada («Tu rol no permite ver esto.»), sin cifras.
  - periodo de más de 366 días -> FueraDeRango («Puedo mirar hasta 12 meses. Dime un periodo más corto.»).

RedzyConsultasService.ejecutar(q: ConsultaResuelta, cursor?) -> RespuestaRedzy
  - vuelve a comprobar el rol y que cada id es de la cuenta (miembro activo, etiqueta, canal); un id ajeno -> 404.
  - un filtro que el tema no admite, canales de dos tipos a la vez, o un cursor mal formado, de otra consulta o de otra cuenta -> 400 («No pude consultarlo. Intenta de nuevo.»).
  - el equipo se ordena por ventas ganadas y, en los empates, por nombre y por id, para que «Ver más» no repita ni salte a nadie.
  - no llama a la IA.

POST /redzy/consultar { query: ConsultaResuelta, cursor? } -> { answer: RespuestaRedzy }
  - roles OWNER, ADMIN, MANAGER, ADVISOR; 60 por minuto; esquema cerrado con zod.

RespuestaRedzy = {
  query: ConsultaResuelta,
  sentence: string, note?: string, periodLabel?: string,
  figures: { label, value, tone?: alert }[],                       // 0 a 6
  list?: { title, items: { key, kind: chat|contact|followup|member|change|stage, title, detail?, href? }[],
           total: number | null,
           more?: { kind: link, label, href } | { kind: page, cursor } },
  link?: { label, href },
  chips: { label, query: ConsultaResuelta }[]                      // 0 a 3, ya resueltos
}
```

```text
rangoFlexible(p: Periodo, timezone, now?) -> { from: Date, to: Date } | { outOfRange: true }
  - TODAY: medianoche local -> now (idéntico a rangoDelPeriodo('today')).
  - LAST_N_DAYS: now − N·24 h -> now (idéntico a '7d' y '30d' de Informes).
  - YESTERDAY: medianoche local de ayer -> medianoche local de hoy.
  - THIS_WEEK: lunes 00:00 local -> now. LAST_WEEK: lunes anterior -> este lunes.
  - THIS_MONTH: día 1 00:00 local -> now. LAST_MONTH: día 1 del mes anterior -> día 1 de este.
  - RANGE: 00:00 local de from -> 00:00 local del día siguiente a to; si termina en el futuro se corta en now; fechas al revés se ordenan.
  - más de 366 días entre from y to -> { outOfRange: true }.
  - correcto en días de cambio de hora.

AnalyticsService.overview(p: InformePeriodo | { from: Date, to: Date })
AnalyticsService.team(p: InformePeriodo | { from: Date, to: Date })
  - con InformePeriodo se comportan exactamente como hoy.
  - con rango, el periodo de comparación mide lo mismo que el rango.
  - el alcance del asesor no es un parámetro: lo aplican ellos mismos leyendo el rol de TenantContext, como hoy (A5). Con rango se conserva.
  - forma que se usa: overview -> { kpis: { newContacts, conversations, firstResponseMinutes, wonValue: { value, count } }, funnel[], ai | null, redzy | null }; team -> { userId, name, conversations, firstResponseMinutes, wonCount }[].

InboxService.listFiltered({ view?, inbound?: { from, to }, channelId?, assigneeId?, tagId?, order: waiting|recent, take: 1..50, skip }) -> { total, items }
  - sin `inbound`: mismas reglas que list(): alcance del asesor, bloqueados, ocultos y archivados por la persona. Invariante: con solo view, total === counts()[view].
  - con `inbound` (pregunta por un periodo): igual, pero SIN restar lo que la persona archivó (spec, tabla «Qué cuenta en las cifras de un periodo»). No hay cifra de la Bandeja con la que deba coincidir.
  - inbound: existe un mensaje del cliente (INBOUND, tipo distinto de NOTE y de CALL, no importado) con fecha en [from, to). Se filtra antes por lastMessageAt >= from − 5 min, que ya tiene índice. Una llamada no es escribir.
  - order waiting: awaitingSince más antiguo primero; los que no esperan, después, por lastMessageAt descendente.

InboxService.activityInWindow({ from, to, channelId?, assigneeId?, tagId? }) -> { wrote, unanswered, businessOnly, importedOnly }   // personas distintas
  - la referencia de qué cuenta es la tabla de la spec («Qué cuenta en las cifras de un periodo»); si este bloque y la tabla difieren, manda la tabla.
  - base de las cuatro cifras: lo que quien pregunta puede ver (alcance del asesor, sin eliminados ni bloqueados), incluido lo que archivó.
  - importedOnly: personas con algún mensaje del cliente importado en la ventana y ninguno no importado en ella, con los mismos filtros que wrote. Sirve para no decir «no ha escrito nadie» cuando lo único del periodo es historial.
  - wrote: personas con un chat visible con mensaje del cliente en la ventana, con la misma condición de `inbound` de listFiltered (incluye chats ya resueltos).
  - unanswered: de esas personas, las que tienen al menos uno de ESOS MISMOS chats con awaitingSince y sin resolver (la regla de «Sin responder» de la Bandeja). Es de personas, igual que la resta «Ya respondidas»; la lista que se muestra debajo es de chats y puede traer más renglones.
  - businessOnly: personas con un chat visible con mensaje saliente del negocio en la ventana que sí salió (tipo distinto de NOTE y de CALL, no importado, estado distinto de FAILED y de PENDING, clientId que no empieza por «bc:») y que no escribieron en la ventana.
  - «no escribieron» se decide con el conjunto más amplio que quien pregunta puede ver: cualquier mensaje del cliente en la ventana (también importado) en cualquiera de sus chats no ocultos ni bloqueados, incluidos los que archivó. Nunca se mira un chat de otro asesor.
  - a un asesor no se le muestra la nota de businessOnly: no puede saber si la persona le escribió a otro asesor (lo decide quien arma la respuesta).

AuditService.countForAccount(accountId, { actorId?, kind?, type?, from?, to? }) -> number
  - mismos filtros y mismas exclusiones que listForAccount (salen del mismo `where`). `from` y `to` son inclusivos, como en la lista.
  - quien llama nunca pasa `kind: PLATFORM`.
```

```text
redzyService.pedir(text, context?) · redzyService.consultar(query, cursor?)

useConversacionRedzy = { dueno: `${userId}:${accountId}` | null, turnos: Turno[], contexto: ConsultaResuelta | null,
                         agregar, actualizar, nueva(), limpiar() }
  Turno = { id, de: persona, texto }
        | { id, de: redzy, tipo: respuesta|propuesta|pregunta|no-sabe|negada|hecho|error, …, viva: boolean }
  - solo la última propuesta está viva: es la única con «Sí, hazlo» y «Cancelar» y con `redzy-item`. Las anteriores usan `redzy-item-cerrado`.
  - si dueno cambia (cerrar sesión, sesión vencida, cambio de cuenta, entrada de soporte), el almacén se vacía antes de pintar; una respuesta que llega para otro dueno se descarta.
  - contexto = la consulta de la última respuesta; «Nueva conversación» lo borra.
  - un turno de error guarda lo que se preguntó: «Reintentar» lo vuelve a mandar por el mismo camino.
  - mientras hay una pregunta en vuelo, enviar está apagado.

HojaInferior (se amplía sin romper sus otros usos)
  + encabezado?: ReactNode — reemplaza la cabecera visual; `title` sigue dando el nombre accesible. Quien lo pasa pone su botón «Cerrar» (44 px) que llama a `onOpenChange(false)`. Deslizar esa cabecera hacia abajo sigue cerrando la hoja, salvo cuando el toque empieza sobre un control.
  + refContenido?: Ref<HTMLDivElement> — el contenedor que desplaza, para bajar al último turno. Está vacía en el primer efecto justo al abrir: usar una referencia de función o un componente hijo.
  + sinRelleno?: boolean — el contenido llega a los bordes (el escenario oscuro).
  La pantalla completa en celular se pide por `className`.
```

Qué trae cada respuesta:

| Consulta | Frase y cifras | Lista | Si hay más de 10 |
| --- | --- | --- | --- |
| `CONVERSATIONS` con periodo | «{Periodo} te escribieron N personas y M siguen sin respuesta.» Nota si el negocio escribió sin respuesta. Cifras: «Te escribieron», «Siguen sin respuesta», «Ya respondidas» | chats; los que esperan primero; `href` `/bandeja/<id>` | «Ver más» (la Bandeja no filtra por fechas) |
| `CONVERSATIONS` solo con estado | «Hay N chats {estado}.» con el nombre de la Bandeja | chats, el que más espera primero | «Ver los {N} en la Bandeja»: `/bandeja?vista=…&responsable=…&etiqueta=…&canal=…` |
| `REPORT` | cifras con el nombre de Informes | embudo por etapa, completo | no aplica |
| `TEAM` | frase con el total | un renglón por asesor: conversaciones, primera respuesta, ventas | «Ver más» |
| `CONTACTS` | «Tienes N contactos {filtro}.» o «Encontré N con «X».» | contactos; `href` `/contactos/<id>` | «Ver más» (Contactos no filtra por la dirección) |
| `FOLLOWUPS` | cifras «Vencidos», «De hoy», «Próximos» | seguimientos, el más vencido primero | «Ver más» (la pantalla de Seguimientos abre en «Hoy» y no recibe la pestaña por la dirección) |
| `AI_ACTIVITY` | cifras de la IA y de Redzy | — | no aplica |
| `TEAM_ACTIVITY` | «{Periodo} hubo N cambios.»; con una persona, «{Periodo} {persona} hizo N cambios.»; sin datos, «{Periodo} no hubo cambios.» / «{Periodo} {persona} no hizo cambios.» | cambios: texto, quién y cuándo | «Ver más» (la auditoría no filtra por la dirección) |
| `DAY_SUMMARY` | seis cifras: «Te escribieron», «Siguen sin respuesta», «Seguimientos vencidos», «Seguimientos de hoy», «Contactos nuevos», «Ventas» | — | no aplica |

- «Ver el informe completo» (`/informes`) acompaña a `REPORT`, `TEAM` y `AI_ACTIVITY` solo cuando el periodo es uno que Informes tiene: hoy, 7 días o 30 días. En otro periodo no se ofrece, porque Informes mostraría otras cifras.
- Valores de `vista` para el enlace a la Bandeja: `sin-responder`, `no-leidas`, `vencidas`, `sin-asignar`, `requiere-asesor`. `responsable`, `etiqueta` y `canal` llevan ids separados por coma.

Preguntas sugeridas, fijas por rol (cada una lleva su consulta lista):

- `OWNER`, `ADMIN`: «Cómo va el día» (`DAY_SUMMARY`) · «Sin responder» (`CONVERSATIONS`, `UNANSWERED`) · «Esta semana» (`REPORT`, `THIS_WEEK`) · «El equipo hoy» (`TEAM_ACTIVITY`, `TODAY`).
- `MANAGER`: «Cómo va el día» · «Sin responder» · «Esta semana» (`REPORT`, `THIS_WEEK`) · «El equipo esta semana» (`TEAM`, `THIS_WEEK`).
- `ADVISOR`: «Cómo va mi día» (`DAY_SUMMARY`) · «Mis sin responder» (`CONVERSATIONS`, `UNANSWERED`) · «Mi semana» (`REPORT`, `THIS_WEEK`) · «Mis seguimientos» (`FOLLOWUPS`).

## 4. Data model & flow

**Entidades.** Ninguna nueva. No hay tablas, columnas, índices ni migraciones. Todo es lectura sobre lo que ya existe. `RedzyAction` no cambia. El hilo no se guarda en el servidor: vive en la memoria del navegador.

**Flujo principal** («dígame las conversaciones de hoy», A1)

1. La persona escribe; el panel agrega su turno, muestra «Trabajando…» y llama `POST /redzy/pedir { text }`.
2. `RedzyService.pedir` hace una llamada a la IA con la frase y el catálogo. La IA devuelve `query: { type: CONVERSATIONS }`.
3. `RedzyConsultasService.resolver` aplica rol y periodo (hoy) y entrega la consulta resuelta.
4. `ejecutar` pide a Inbox la actividad de la ventana y la lista con total; `redzy-respuestas` arma frase, cifras, lista y atajos.
5. El servidor responde `kind: answer`. El panel agrega el turno de Redzy y guarda la consulta como contexto.

**Seguimiento** («¿y ayer?», A9): el panel manda `{ text, context }`. El servidor escribe la línea `Consulta anterior: …`; la IA devuelve la misma consulta con el periodo cambiado. No viaja ningún resultado (A27).

**Atajo o sugerida** (A32): el panel agrega el turno de la persona con el texto del atajo y llama `POST /redzy/consultar { query }`. No hay IA.

**Acción dentro del hilo** (A39): la IA devuelve `actions`, como hoy. El panel muestra la propuesta como turno vivo. «Sí, hazlo» llama `POST /redzy/ejecutar` por cada acción; lo completado sale de la propuesta y un reintento manda solo lo que falta. «Cancelar» cierra esa propuesta y el hilo queda.

- Coherencia: son lecturas del momento; no hay caché propia ni transacciones. Cada respuesta es una foto de cuando se preguntó.
- Migración: ninguna.

## 5. Testing strategy

| Criterios | Nivel | Qué afirma | Qué se simula |
| --- | --- | --- | --- |
| A9, A10, A11, A12, A24 (fechas) | unidad — `period.spec.ts` | cada tipo de periodo da el rango exacto en `America/Bogota`, `Europe/Madrid` y `America/Santiago`; cambio de hora; 367 días fuera de rango; futuro cortado; `TODAY`, 7 y 30 días idénticos a `rangoDelPeriodo` | el reloj |
| A5, A8, A12, A16, A18 | unidad — `analytics.service.spec.ts` | con rango explícito se consulta ese rango; el asesor sigue limitado a lo suyo; con `7d` todo sigue igual | Prisma |
| A1, A2, A3, A4, A5, A7, A11, A13 (datos) | integración con base real — `backend/test/redzy-datos.e2e-spec.ts` | ventana de mensajes exacta (el de ayer no cuenta hoy); personas distintas; `businessOnly` sin difusiones; `listFiltered(view).total === counts()[view]` en cada vista; el asesor solo ve lo suyo; otra cuenta, nada | nada: base de pruebas |
| A14 | unidad — `audit.service.spec.ts` | el total excluye lo mismo que la lista | Prisma |
| A6, A13, A15, A17, A22, A24 | unidad — `redzy-consultas.service.spec.ts` | tabla de roles completa; dos Camilos dan dos opciones listas para ejecutar; nombre inexistente; 367 días | los servicios de otros módulos |
| A1, A2, A3, A8, A10, A16, A18, A19, A20, A21, A23 (texto) | unidad — `redzy-respuestas.spec.ts` | frase, cifras con los nombres del §0, singular y plural, cero datos, etiqueta del periodo, atajos sin repetir la consulta actual | nada (puro) |
| A9, A25, A44 (IA de prueba) | unidad — `mock-redzy.spec.ts` | cada frase de la spec da la consulta esperada; un seguimiento con la línea `Consulta anterior:` cambia solo lo pedido; un filtro que el tema no tiene da `unsupported` | nada (puro) |
| A9, A25, A26, A27, A39, A44 | unidad — `redzy.service.spec.ts` | con `context` va la línea `Consulta anterior:` sin `search`; lo enviado a la IA no contiene nombres ni teléfonos de una lista sembrada; `unsupported` da ejemplos; `extra` da el aviso; los avisos de tope y de IA caída conservan su texto; las acciones siguen igual | el gateway de IA (espía) |
| A5, A6, A7, A15, A17, A20, A22, A26, A27, A30 | integración con base real — `backend/test/redzy-preguntar.e2e-spec.ts` | pedir → respuesta; seguimiento con `context`; buscar un contacto por nombre y por teléfono; opción de aclaración por `consultar`; `consultar` con cursor; asesor; `VIEWER` 403; otra cuenta no ve nada ni con ids ajenos; el proveedor de prueba nunca recibe un nombre de cliente | la IA (proveedor de prueba) |
| A22, A24, A26, A28–A36, A40, A42, A43, A44, A46 (saluda, trabaja y atiende) | pantalla — `frontend/e2e/redzy-chat.spec.ts` | saludo y sugeridas por rol; tocar una sugerida; tocar una opción de aclaración; dos intercambios a la vista; «Trabajando…» en menos de 400 ms y enviar apagado; reintentar tras un fallo; aviso de la otra pregunta; aviso del máximo y del tope sin cifras; «Abrir» y volver; «Nueva conversación»; «Ver más» y enlace a la Bandeja; imagen de Redzy al abrir, mientras busca y al responder; 360 px sin corte y con 44 px | la IA (proveedor de prueba); un fallo de red para A43 |
| A1, A4, A8, A14, A16, A19, A20, A21, A23, A25 (cifras iguales a su pantalla) | pantalla — `frontend/e2e/redzy-preguntas.spec.ts` | la cifra de Redzy es la misma que devuelve la API de cada pantalla en ese momento | la IA |
| A48, A49, A50, A51 (qué cuenta en un periodo y la frase con filtro) | pantalla — `frontend/e2e/redzy-preguntas.spec.ts` | con los chats de hoy archivados se lee cuántas personas escribieron; con solo historial importado no se lee «no ha escrito nadie» sino la frase del historial; una llamada o un envío fallido no suman | la IA; los datos los crea la prueba por la API |
| A37, A38 | pantalla — `frontend/e2e/redzy-privacidad.spec.ts` | tras cerrar sesión, vencer la sesión, cambiar de cuenta o entrar por soporte, el hilo está vacío y no queda texto de la cuenta anterior | la IA |
| A39, A46 (celebra) | pantalla — `redzy.spec.ts` y `redzy-deshacer.spec.ts` actualizados | acciones, reintento parcial, responderle a Redzy y deshacer, dentro del hilo; `celebra` al terminar | la IA |
| A40, A41, A45, A47 | pantalla — `frontend/e2e/redzy-aspecto.spec.ts` y `recorrido-celular.spec.ts` | tema oscuro: escenario oscuro y contraste ≥ 4,5 con `contraste()`; marca clara: el sello y todo texto sobre `var(--brand)` con contraste ≥ 4,5; con «reducir movimiento» nada se anima; auditoría de celular en 375 y 1366 | la IA |
| Tanda de frases (spec §How it proves it) | guion contra la IA real — `backend/scripts/redzy-frases.ts` | 66 frases o más; ninguna con tema, periodo o filtro equivocado; ≥ 90 % entendidas a la primera | nada: IA real |
| Aspecto (spec §How it proves it) | capturas | pantalla real en 390 y 1440, tema claro y oscuro, junto al boceto | — |

- La línea de pantalla: todo lo que la persona ve o toca. Las cifras se comparan contra la API de la pantalla dueña, no contra números escritos a mano, para que la prueba no dependa de los datos sembrados.
- De dónde salen los datos de las pruebas de pantalla: de la base sembrada de pruebas y de lo que cada prueba crea por la API antes de preguntar (un seguimiento, una etiqueta, un mensaje).
- Debe ser real, no simulado: la base de datos en las dos pruebas de integración del servidor. La ventana de mensajes y la igualdad con `counts()` no se pueden probar con un doble de Prisma.
- Rendimiento: `redzy-datos` mide la consulta de actividad de 366 días sobre la base de pruebas y falla si pasa de 2 segundos. Además, con `REDZY_VOLUMEN=1` la misma prueba crea y borra unas 5.000 personas, 6.000 chats y 200.000 mensajes repartidos en 366 días y mide seis combinaciones de filtros, quedándose con la peor de tres; ese bloque no corre en la batería normal. Medido el 2026-12-28 en la máquina de desarrollo, en tres corridas (dos del ayudante y una de quien orquesta): la peor consulta tardó entre 99 y 120 ms. Sigue **no medido** el servidor de producción, con otros usuarios a la vez y con más de 200.000 mensajes.
- La tanda con la IA real es la única prueba de «con sus palabras». Necesita una llave de IA real: si no hay una disponible, queda en la cola de decisiones, el cierre la reporta como **no ejecutada** y el PR no se abre.

## 6. Sequencing & dependencies

0. Poner la rama al día con `origin/desarrollo`.
1. Fechas: `rangoFlexible` — depende de: 0.
2. Informes con rango y módulo exportado — depende de: 1.
3. Bandeja: `listFiltered`, luego `activityInWindow` — en serie entre sí (mismo archivo).
4. Auditoría: total — depende de: 0.
5. Prueba de datos con base real — depende de: 2, 3, 4.
6. Esquemas de Redzy — depende de: 1 (usan el tipo del periodo).
7. Respuestas (puro) e IA de prueba — dependen de: 6.
8. Resolver y ejecutar consultas — dependen de: 1 a 4, 6, 7.
9. `pedir` ampliado y `consultar` — dependen de: 8.
10. Prueba completa del servidor — depende de: 5, 7, 9.
11. Pruebas rojas de pantalla y pruebas de hoy puestas al día — dependen de: 10.
12. `HojaInferior`, piezas de marca y almacén.
13. Hilo y respuestas; luego acciones en el hilo; luego limpieza por sesión y cuenta; luego tema, marca y movimiento.
14. Tanda con IA real, capturas y cierre.

- Candidatos a paralelo (archivos disjuntos): auditoría frente a fechas; respuestas frente a IA de prueba; `HojaInferior` frente a piezas de marca.
- Orden obligado: el hilo (paso 13) empieza cuando el servidor ya responde, porque sus pruebas corren contra la API real. `HojaInferior` y las piezas de marca no dependen del servidor y pueden adelantarse.

## 7. Risks & open decisions

| Riesgo | Cuándo salta | Efecto | Mitigación |
| --- | --- | --- | --- |
| La IA real no entiende bien las variantes o mezcla acción con consulta | frases poco comunes | respuestas equivocadas con cifras reales | la tanda de 66 frases antes de publicar; lista cerrada; ante la duda, pregunta |
| Contar mensajes en una ventana es lento en cuentas grandes (no hay índice por fecha de mensaje) | periodos de meses en cuentas con muchos chats | respuesta de varios segundos | prefiltro por `lastMessageAt`, que sí tiene índice; tope de 366 días; tope de 2 s en la base de pruebas, medido también con 200.000 mensajes (entre 99 y 120 ms la peor consulta, en la máquina de desarrollo). En producción queda no medido. Si no alcanza, se detiene: un índice es migración y decide una persona |
| Las pruebas de pantalla de hoy fallan por el cambio a hilo | al reorganizar el panel | regresiones escondidas entre fallos esperados | tabla de cambios en T017: cada afirmación antigua tiene su equivalente o su motivo de baja |
| `HojaInferior` la usan otras 11 piezas | al ampliarla | otra pantalla se descuadra | cambios solo aditivos; `recorrido-celular.spec.ts` en T016 y la batería completa en el cierre |
| El esquema de salida supera los topes de Anthropic (medido: `propuestaSchema` ampliado da 27 opcionales, tope 24) | cuentas que usan Anthropic | fallan todas las peticiones a Redzy, también las acciones de hoy; la IA de prueba no lo ve | esquema plano aparte para la IA y una prueba que mide opcionales y uniones del esquema generado y falla si pasan de 20 y 14 |
| Sin llave de IA real en el entorno de trabajo | al llegar a la tanda | la tanda no corre | cola de decisiones; el cierre la marca no ejecutada y el PR no se abre sin ella |
| Dos nombres parecidos de etiqueta o asesor | «Camilo», «Camila» | consulta sobre quien no era | igualdad exacta sin tildes; si hay dos, pregunta con opciones (A22) |
| El PR supera el presupuesto de revisión (400 líneas, 12 archivos) | al abrirlo | revisión larga | revisión dentro de cada tarea y descripción del PR ordenada por tarea; decide la persona responsable |

**Decisiones abiertas**

- Llave de IA real para la tanda — se cierra cuando la persona responsable diga cuál usar.
- Un solo PR de unas 3.000 líneas, o partirlo — la persona responsable pidió PR solo con cambio que se note; se confirma con ella antes de programar.
- En computador, el botón de Redzy entra apagado: aparece solo con «Ayuda» encendida. Está fuera de esta entrega (spec §Non-goals); queda señalado porque Redzy es el diferencial del producto.
- `02-DOCS/wiki/sdd/config.yaml` está atrasado frente a la constitución (dice que Playwright está pendiente y no lista `pnpm test:e2e` de `frontend/`). No se toca aquí: es de la constitución.

## 8. Rollback

Revertir el commit de fusión del PR. No hay migraciones ni datos que deshacer: la entrega solo lee. El panel anterior vuelve completo con el revert.

## Tasks
<!-- generated by tasks on 2026-12-28; IDs are stable, do not renumber -->

Nivel de riesgo calculado con `npx @ericrisco/rsc risk` sobre las rutas esperadas: código, nivel 1; documentos, nivel 0. Ninguna ruta pide aprobación humana. T027 va primero aunque tenga el número más alto: los números no se cambian.

| ID | [P] | Tarea | Done-check | Depende | Criterios | Riesgo |
| --- | --- | --- | --- | --- | --- | --- |
| T027 |  | Poner la rama al día: fusionar `origin/desarrollo` en `feat/redzy-asistente` y dejar instaladas las dependencias | `git merge-base --is-ancestor origin/desarrollo HEAD` devuelve 0; `pnpm install --frozen-lockfile` termina bien en `backend/` y `frontend/`; `pnpm vitest run src/modules/redzy` verde antes de tocar nada; las firmas ajenas de los bloques de Interfaces de T003, T010, T011, T021 y T022 se vuelven a leer contra el código al día y, si alguna cambió, se corrige el bloque antes de seguir | — | constitución, regla 5 | 0 |
| T001 |  | Escribir las pruebas rojas de `rangoFlexible` y luego implementarlo en `analytics/period.ts` | `pnpm vitest run src/modules/analytics/period.spec.ts` verde; antes falló porque `rangoFlexible` no existía; los casos de `rangoDelPeriodo` siguen verdes | T027 | A9 A10 A11 A12 A24 | 1 |
| T002 |  | Hacer que `AnalyticsService.overview` y `team` acepten un rango explícito y que el módulo exporte el servicio (prueba primero) | `pnpm vitest run src/modules/analytics/analytics.service.spec.ts` verde con casos nuevos de rango, uno de ellos como asesor; las pruebas previas de `7d` y `30d` sin tocar y verdes | T001 | A5 A8 A12 A16 A18 | 1 |
| T003 |  | Agregar `InboxService.listFiltered` (lista con total y ventana de mensajes del cliente) con prueba primero | `pnpm vitest run src/modules/inbox` verde con una prueba nueva que antes falló; `pnpm build` limpio | T027 | A4 A5 A13 A29 A30 | 1 |
| T004 |  | Agregar `InboxService.activityInWindow` (personas que escribieron, sin respuesta y solo negocio) con prueba primero | `pnpm vitest run src/modules/inbox` verde con la prueba nueva que antes falló | T003 | A1 A2 A3 A10 A11 A48 A49 A50 | 1 |
| T005 | [P] | Agregar `AuditService.countForAccount` con las exclusiones de la lista (prueba primero) | `pnpm vitest run src/modules/audit` verde con la prueba nueva que antes falló | T027 | A14 | 1 |
| T006 |  | Escribir `backend/test/redzy-datos.e2e-spec.ts` con base real: ventana exacta, personas distintas, difusiones fuera, igualdad con `counts()`, asesor, otra cuenta y tiempo de la consulta de 366 días | `pnpm test:e2e -- redzy-datos` verde contra la base de pruebas (destino impreso antes); cada vista cumple `listFiltered(view).total === counts()[view]`; la consulta de 366 días tarda menos de 2 s | T002 T003 T004 T005 | A1 A2 A3 A4 A5 A7 A11 A13 A48 A49 A50 | 1 |
| T007 |  | Ampliar `redzy.schemas.ts`: esquema del periodo (con el tipo de `analytics/period.ts`), consulta propuesta y resuelta, respuesta, propuesta de la IA (estricta y plana) y tabla de roles por consulta; en el mismo cambio el servicio y la IA de prueba pasan a usar el esquema plano, sin responder consultas todavía (prueba primero) | `pnpm vitest run src/modules/redzy/redzy.schemas.spec.ts` verde: acepta cada forma válida, incluido `LAST_N_DAYS` de 500 días; rechaza tipos y campos fuera de la lista; la tabla de roles coincide con el §0; el esquema plano medido queda en ≤ 20 opcionales y ≤ 14 uniones; `pedir` llama al gateway con `propuestaParaIASchema` y las pruebas de acciones siguen verdes | T001 | A6 A15 A17 A24 A25 | 1 |
| T008 | [P] | Crear `redzy-respuestas.ts` (puro): frase, cifras, lista, atajos y etiqueta del periodo de cada tipo (prueba primero) | `pnpm vitest run src/modules/redzy/redzy-respuestas.spec.ts` verde: un caso por tipo, cero datos, singular y plural, y los nombres de cifra del §0 | T007 | A1 A2 A3 A8 A10 A16 A18 A19 A20 A21 A23 A48 A49 A50 A51 | 1 |
| T009 | [P] | Enseñar a la IA de prueba (`mock-redzy.ts`) las preguntas de la spec, los seguimientos con la línea `Consulta anterior:`, dos preguntas en un mensaje y lo que no sabe (prueba primero, en `mock-redzy.spec.ts`) | `pnpm vitest run src/modules/ai/providers/mock-redzy.spec.ts` verde con las frases de A1, A4, A8, A9, A13, A14, A16, A19, A20, A21, A22, A23, A24, A25 y A44, y una que pide un filtro que el tema no tiene (da `unsupported`); `pnpm vitest run src/modules/redzy/redzy.service.spec.ts -t "IA de prueba"` sigue verde | T007 | A9 A25 A44 | 1 |
| T010 |  | Crear `RedzyConsultasService.resolver`: nombres a ids, rol, periodo, aclaración con opciones y fuera de rango (prueba primero) | `pnpm vitest run src/modules/redzy/redzy-consultas.service.spec.ts -t resolver` verde: tabla de roles completa, dos Camilos, etiqueta inexistente, 367 días | T001 T007 | A6 A13 A15 A17 A22 A24 | 1 |
| T011 |  | Crear `RedzyConsultasService.ejecutar`: cada consulta llama al servicio dueño, arma la respuesta, pagina y revalida ids y rol (prueba primero) | `pnpm vitest run src/modules/redzy/redzy-consultas.service.spec.ts -t ejecutar` verde: un caso por tipo, contactos y seguimientos también como asesor (solo los suyos), «Ver más» con cursor, enlace a la Bandeja con sus filtros, enlace a Informes solo en hoy, 7 y 30 días, id ajeno rechazado | T002 T003 T004 T005 T008 T010 | A1 A2 A3 A4 A5 A8 A12 A13 A14 A16 A18 A19 A20 A21 A23 A29 A30 A48 A49 A50 A51 | 1 |
| T012 |  | Ampliar las indicaciones y `RedzyService.pedir`: consulta, no soportado, pregunta extra y consulta anterior; el resumen del día pasa a consulta (prueba primero) | `pnpm vitest run src/modules/redzy/redzy.service.spec.ts` verde: la línea `Consulta anterior:` va sin `search`; lo enviado a la IA no contiene nombres ni teléfonos sembrados; `extra` da el aviso; `unsupported` da «Eso todavía no lo hago.» con ejemplos; los avisos de tope y de IA caída conservan su texto; las pruebas de acciones siguen verdes | T009 T011 | A9 A23 A25 A26 A27 A39 A44 | 1 |
| T013 |  | Crear `POST /redzy/consultar` y conectar el módulo con Analytics, Users, Channels y Tenancy (prueba primero, en `redzy.controller.spec.ts`) | `pnpm vitest run src/modules/redzy` y `pnpm build` verdes: el controlador rechaza a `VIEWER`, valida el esquema cerrado y entrega la respuesta de `ejecutar`; la API de prueba arranca sin error de dependencias | T011 | A7 A22 A30 A32 | 1 |
| T014 |  | Escribir `backend/test/redzy-preguntar.e2e-spec.ts`: pedir, seguimiento, buscar contacto, opción de aclaración, consultar con cursor, asesor, `VIEWER`, otra cuenta y nada de clientes hacia la IA | `pnpm test:e2e -- redzy-preguntar` verde contra la base de pruebas; `pnpm lint`, `pnpm test` y `pnpm build` limpios en `backend/` | T006 T009 T012 T013 | A5 A6 A7 A15 A17 A20 A22 A26 A27 A30 | 1 |
| T015 |  | Escribir las pruebas rojas de pantalla: `redzy-chat.spec.ts`, `redzy-preguntas.spec.ts`, `redzy-privacidad.spec.ts` y `redzy-aspecto.spec.ts` | `pnpm playwright test e2e/redzy-chat.spec.ts e2e/redzy-preguntas.spec.ts e2e/redzy-privacidad.spec.ts e2e/redzy-aspecto.spec.ts --project=escritorio-1440` falla porque no existe `redzy-hilo`; `pnpm lint` limpio; cada prueba nombra en su título el criterio que cubre | T014 | A1 A4 A8 A14 A16 A19–A26 A28–A38 A40–A51 | 1 |
| T016 | [P] | Ampliar `HojaInferior` sin romper sus otros usos: encabezado propio, referencia al contenedor que desplaza y contenido hasta los bordes | `pnpm lint` y `pnpm build` verdes; `pnpm playwright test e2e/recorrido-celular.spec.ts --project=movil-375` verde | T027 | A40 | 1 |
| T017 |  | Poner al día `redzy.spec.ts` y `redzy-deshacer.spec.ts` para el hilo, con una tabla en `02-DOCS/wiki/sdd/progress/redzy-preguntar.md` que diga en qué se convierte cada afirmación antigua; y agregar a `redzy.spec.ts` la comprobación de `celebra` al terminar una tarea | existe la tabla y ninguna afirmación antigua queda sin equivalente o sin motivo de baja; las dos pruebas fallan porque aún no existe la pestaña «Conversación»; `pnpm lint` limpio | T014 | A39 A46 | 1 |
| T018 | [P] | Crear las piezas de marca del chat: escenario oscuro, logo «Redzy» con sello «IA» y texto legible sobre cualquier color de marca, aro, puntos e indicador de «Trabajando…», con `motion-safe` | `pnpm lint` y `pnpm build` verdes; las piezas quedan exportadas desde `features/redzy` con las formas del bloque de Interfaces | T027 | A31 A41 A45 A47 | 1 |
| T019 |  | Ampliar `redzy.service.ts` (pedir con contexto, consultar, tipos) y crear `useConversacionRedzy` atado a persona y cuenta | `pnpm lint` y `pnpm build` verdes; los tipos de la respuesta son los del §3 | T014 | A33 A35 A36 A42 A43 | 1 |
| T020 |  | Construir el hilo: turnos, respuesta con cifras, lista y atajos, sugeridas por rol, opciones de aclaración, «Trabajando…», reintentar, bajar al último turno, «Nueva», imagen según el momento, y pestañas «Conversación» y «Lo que hizo Redzy» | `pnpm playwright test e2e/redzy-chat.spec.ts e2e/redzy-preguntas.spec.ts` verde en `escritorio-1440` y `movil-360`; la prueba de A34 mide menos de 400 ms | T015 T016 T018 T019 | A1 A4 A8 A14 A16 A19–A26 A28–A36 A40 A42 A43 A44 A46 A48 A49 A50 A51 | 1 |
| T021 |  | Llevar las acciones al hilo: propuesta viva, «Sí, hazlo», «Cancelar», reintento de lo que falta, aviso de deshacer, responderle a Redzy y `celebra` al terminar | `pnpm playwright test e2e/redzy.spec.ts e2e/redzy-deshacer.spec.ts` verde en `escritorio-1366` y `movil-390` | T017 T020 | A39 A46 | 1 |
| T022 |  | Vaciar el hilo al cerrar sesión, vencer la sesión, cambiar de cuenta y entrar por soporte; descartar respuestas que llegan para otra cuenta | `pnpm playwright test e2e/redzy-privacidad.spec.ts` verde en `escritorio-1440` y `movil-390` | T020 | A37 A38 | 1 |
| T023 |  | Ajustar tema oscuro, color de marca claro, «reducir movimiento» y auditoría de celular | `pnpm playwright test e2e/redzy-aspecto.spec.ts` verde en `escritorio-1440` y `movil-390` (contraste ≥ 4,5 en tema oscuro y, con marca clara, en el sello y en todo texto pintado sobre `var(--brand)` dentro del panel; nada se anima con movimiento reducido); `pnpm playwright test e2e/recorrido-celular.spec.ts` verde en `movil-375` y `escritorio-1366` | T021 | A40 A41 A45 A47 | 1 |
| T024 |  | Escribir `backend/scripts/redzy-frases.ts` y su lista de frases con lo esperado, y correrla contra la IA real | lista de 66 frases o más: 5 formas de cada uno de los 6 temas y del resumen del día (35), 2 por cada uno de los 8 tipos de periodo (16), 6 combinaciones de filtros, 5 acciones que no deben confundirse con preguntas y 4 fuera de lo que sabe; la transcripción queda en `02-DOCS/wiki/sdd/verifications/` con 0 respuestas equivocadas y ≥ 90 % entendidas a la primera. Al menos una parte de la tanda pasa por el proveedor de Anthropic con el esquema plano: es la única prueba de que la API lo acepta (sus límites internos no se pueden medir sin llamar). Sin llave real: aparcada en la cola de decisiones y reportada **no ejecutada** | T012 | spec §How it proves it | 1 |
| T025 |  | Tomar capturas de la pantalla real (390 y 1440, tema claro y oscuro), ponerlas junto al boceto y pasar la revisión de diseño con ojos nuevos | capturas guardadas en la verificación; el revisor devuelve `ship` o sus hallazgos quedan corregidos | T023 | A31 A40 A41 · spec §How it proves it | 0 |
| T026 |  | Cierre: los seis comandos de la constitución, las pruebas de servidor con base real y la verificación fechada con plan de reversa | terminan en 0: `pnpm lint`, `pnpm test`, `pnpm build` y `pnpm test:e2e` en `backend/`; `pnpm lint`, `pnpm build` y `pnpm test:e2e` en `frontend/` (la batería completa, por tandas, en los seis anchos); existe `02-DOCS/wiki/sdd/verifications/redzy-preguntar-<fecha>.md`; lo no ejecutado y lo no medido van listados como tales | todas | A1–A53 | — |
| T028 |  | Marcar «sin responder» al cliente al que la IA no le va a contestar, tenga o no responsable, y contarlo igual en el tablero | `inbox.service.sin-responder.spec.ts` y `test/sin-responder.e2e-spec.ts` en verde; antes fallaban porque la espera solo se marcaba con responsable | T001 | A52 | 1 |

**T001 — Interfaces**
- Consume: `startOfDayInZone(timeZone, now?)` y `endOfDayInZone(timeZone, now?)` de `backend/src/common/time/dia-en-zona.ts` (llegaron con `desarrollo`; exactas en cambios de hora).
- Produce, en `analytics/period.ts`: el tipo `Periodo` del §3 (exportado) y `rangoFlexible(p: Periodo, timezone: string, now?: Date) -> { from: Date, to: Date } | { outOfRange: true }`. No importa nada de `redzy`.

**T003 — Interfaces**
- Consume: las reglas de `InboxService.list` (alcance del asesor, bloqueados, ocultos, archivados por la persona) y `InboxService.counts() -> Record<all|unread|unanswered|mine|unassigned|overdue|bot|handoff, number>`.
- Produce: `listFiltered({ view?: InboxView, inbound?: { from: Date, to: Date }, channelId?: string, assigneeId?: string, tagId?: string, order: 'waiting' | 'recent', take: number, skip: number }) -> { total: number, items }`. `channelId`, `assigneeId` y `tagId` son ids separados por coma, como en `list`. `items` tiene la misma forma que los de `list`.

**T004 — Interfaces**
- Consume: las mismas reglas de visibilidad de T003, sin restar lo archivado.
- Produce: `activityInWindow({ from: Date, to: Date, channelId?: string, assigneeId?: string, tagId?: string }) -> { wrote: number, unanswered: number, businessOnly: number, importedOnly: number }`. Cuenta personas distintas.

**T006 — Interfaces**
- Consume: `listFiltered` y `activityInWindow` (T003, T004); `InboxService.counts()`; `AnalyticsService.overview({ from, to })` (T002); `AuditService.countForAccount` (T005). Usa las ayudas de `backend/test/` para iniciar sesión con los usuarios sembrados.
- Produce: solo la prueba.

**T008 — Interfaces**
- Consume: los tipos `ConsultaResuelta` y `RespuestaRedzy` de `redzy.schemas.ts` (T007) y `Periodo` de `analytics/period.ts` (T001).
- Produce: funciones puras, una por tipo de consulta, que reciben los datos ya consultados y devuelven `RespuestaRedzy` (§3). También `etiquetaDelPeriodo(p: Periodo, rango: { from: Date, to: Date }, timezone: string) -> string`, por ejemplo «hoy, martes 15 de diciembre» o «del lunes 14 al martes 15 de diciembre».

**T009 — Interfaces**
- Consume: la forma de `PropuestaDeLaIA` del §3, sin importar nada de `redzy` (como hoy, devuelve un objeto plano que el esquema de `redzy` valida). La consulta anterior, si la hay, llega en las indicaciones como una línea `Consulta anterior: <JSON>` (formato del §0).
- Produce: `proponerComoRedzy(system: string, frase: string) -> { message, needsClarification, actions, query?, unsupported?, extra? }`, con `query`, `unsupported` o `extra` cuando toca. Las frases de acciones devuelven lo mismo que hoy.
- Alcance: es una IA de mentira para pruebas y demostraciones, con reglas cerradas. Una frase es un ENCARGO solo si trae una señal de encargo (una lista cerrada de verbos y de nombres de encargo, escrita en la cabecera de `mock-redzy.ts`); con señal devuelve exactamente lo que devolvía antes de esta tarea. Sin señal, si nombra un tema de consulta es una PREGUNTA. Lo que no reconoce pide aclaración o da `unsupported`. No pretende entender español libre: fuera de las frases de la spec y de las pruebas, sus límites van documentados en esa cabecera.

**T010 — Interfaces**
- Consume: `rangoFlexible(p: Periodo, timezone: string, now?: Date) -> { from: Date, to: Date } | { outOfRange: true }` (T001); `UsersService.listMembers() -> { members: { userId, name, role, isActive }[] }`; `TagsService.list() -> { id, name }[]`; `ChannelsService.list() -> { id, type, name }[]`; `TenancyService.zonaHorariaActual() -> Promise<string>` para la zona horaria de la cuenta.
- Produce: `resolver(propuesta: ConsultaPropuesta) -> ConsultaResuelta | { clarify: string, options: { label: string, query: ConsultaResuelta }[] } | { denied: string } | { outOfRange: string }`.

**T011 — Interfaces**
- Consume: `listFiltered` y `activityInWindow` con las firmas de T003 y T004; `InboxService.counts()`; `AnalyticsService.overview(range)` y `team(range)` con la forma del §3 (T002); `IdentityService.list({ tagIds?: string[], statuses?: string[], search?: string, take: number, cursor?: string }) -> { items, nextCursor, total }` (`total` solo en la primera página); `TasksService.counts() -> { overdue, today, upcoming }` y `TasksService.list({ bucket: 'overdue' | 'today' | 'upcoming' })`; `AuditService.listForAccount(accountId, { actorId?, type?, from?, to?, cursor?, take? }) -> { items: { id, at, text, actor: { name } }[], nextCursor }` y `countForAccount(accountId, { actorId?, type?, from?, to? }) -> Promise<number>` (T005). En las dos, `to` es inclusivo: para una ventana `[from, to)` se les pasa `to` menos un milisegundo. Se les pasa siempre el `accountId` de `TenantContext.current()`; las funciones de `redzy-respuestas.ts` (T008).
- Produce: `ejecutar(q: ConsultaResuelta, cursor?: string) -> RespuestaRedzy`. Enlace a la Bandeja: `/bandeja?vista=<sin-responder|no-leidas|vencidas|sin-asignar|requiere-asesor>&responsable=<ids>&etiqueta=<ids>&canal=<ids>`, sin los parámetros vacíos.
- Reglas que recibe de las tareas ya hechas: (a) `respuestaDe…` de `redzy-respuestas.ts` (T008) arma la respuesta; `actividad` es obligatoria cuando la consulta no trae `state`; equipo recibe la lista entera y la corta de 10 en 10; seguimientos pide a `TasksService.list` solo la página que toca (`skip` y `take`, repartidos entre los grupos según `TasksService.counts()`), para poder recorrer más de 200 por grupo; con un responsable en `TEAM` se pasa solo su fila; `esAsesor` va en verdadero para ese rol. (b) Contactos solo da `total` en la primera página (`null` después): el total viaja en el cursor y nunca se pasa `null`. (c) `DAY_SUMMARY` llega sin `period` y es hoy. (d) Al asesor que no nombra a nadie `resolver` no le agrega `assigneeId`: lo limitan los servicios de datos; hay una prueba por tipo (`CONVERSATIONS`, `FOLLOWUPS`, `CONTACTS`, `TEAM`) que lo demuestra. (e) «Qué hizo el equipo» (`TEAM_ACTIVITY`) cuenta y lista lo mismo que la pantalla de auditoría, sin filtrar por origen (también lo que hicieron la IA, Redzy y las automatizaciones); con una persona, el filtro es `actorId`. (f) Los filtros de la Bandeja usan como mucho 20 ids; `resolver` ya se niega con más de 20 canales de un tipo.

**T012 — Interfaces**
- Consume: `resolver` (T010) y `ejecutar` (T011); `AiGatewayService.run({ accountId, task: 'SUMMARIZE' }, { system, messages, schema, maxTokens })`; la IA de prueba de T009.
- Produce: `pedir({ text: string, context?: ConsultaResuelta }) -> PlanRedzy` (§3). En las indicaciones, la línea `Consulta anterior: <JSON>` del §0.

**T013 — Interfaces**
- Consume: `RedzyConsultasService.ejecutar` (T011); `AnalyticsModule` exportando `AnalyticsService` (T002).
- Produce: `POST /redzy/consultar { query: ConsultaResuelta, cursor?: string } -> { answer: RespuestaRedzy }`.

**T018 — Interfaces**
- Produce: piezas sin estado propio, exportadas desde `features/redzy`: el escenario (recibe la pose y el saludo), la cabecera compacta (recibe la pose y el estado), el logo con sello, y el indicador de «Trabajando…». Llevan `redzy-escenario` con `data-pose` y `redzy-trabajando`.

**T019 — Interfaces**
- Consume: `POST /redzy/pedir { text, context? } -> PlanRedzy` y `POST /redzy/consultar { query, cursor? } -> { answer: RespuestaRedzy }` (§3).
- Produce: `redzyService.pedir(text, context?)`, `redzyService.consultar(query, cursor?)` y `useConversacionRedzy` con la forma del §3: guarda `dueno` y expone `limpiar()`. Cuándo se vacía (sesión y cuenta) lo conecta y lo prueba T022.

**T020 — Interfaces**
- Consume: `useConversacionRedzy` (T019); `HojaInferior` ampliada (T016: `encabezado`, `refContenido`, `sinRelleno`); las piezas de marca (T018: `EscenarioRedzy({ pose, saludo, acciones? })`, `CabeceraRedzy({ pose, estado, acciones? })`, `LogoRedzy`, `TrabajandoRedzy`; `acciones` es el hueco para «Cerrar» y «Nueva», sobre fondo oscuro; se monta el escenario O la cabecera, nunca los dos; sus imágenes llevan `alt=""`); `useActiveAccount().role` y el primer nombre de `useSession`.
- Accesibilidad que es de esta tarea: una región viva permanente en el hilo (`aria-live="polite"`) anuncia «Trabajando…» y la llegada de cada respuesta; `TrabajandoRedzy` es solo visual.
- Pruebas que deja, además de las del §5: en celular, deslizar la cabecera del chat desde el texto cierra el panel; deslizar empezando en «Cerrar» o «Nueva» no lo cierra y el botón responde.
- Produce: en pantalla, los selectores y textos del §0. Rutas de «Abrir»: chat `/bandeja/<conversationId>`, contacto `/contactos/<personId>`.

**T021 — Interfaces**
- Consume: `redzyService.ejecutar(action) -> { ok, changed, message, title, actionId, reversible, undoUntil }` y `AvisoDeshacer`, sin cambios; el hilo de T020.
- Produce: la propuesta como turno vivo con `redzy-item`; al cerrarla, `redzy-item-cerrado`. Lo completado sale de la propuesta; el reintento manda solo lo que falta.

**T022 — Interfaces**
- Consume: `useSession` (usuario y cuenta activa) de `features/auth/store/session.store.ts`; `useConversacionRedzy` (T019).
- Produce: la conexión entre la sesión y el almacén de T019: se vacía cuando cambia `usuario + cuenta`, sin depender de que cada pantalla lo pida, y se descarta la respuesta que llega para otro dueño.

## Review Workload Forecast

| Dimensión | Previsión | Por qué |
| --- | --- | --- |
| Líneas cambiadas | 2.900 a 3.500 | servidor ≈ 1.400 con pruebas; pantalla ≈ 1.700 con pruebas |
| Archivos y áreas | ≈ 36: `analytics`, `inbox`, `audit`, `redzy`, IA de prueba, 2 pruebas de servidor con base real, `features/redzy`, `HojaInferior`, 6 pruebas de pantalla | un tema nuevo que cruza servidor y pantalla |
| Riesgo | nivel máximo 1; 0 tareas de nivel 2 | sin autenticación, cifrado, pagos, migraciones ni webhooks |
| Entrega sugerida | un solo PR al final, con revisión dentro de cada tarea | supera el presupuesto de 400 líneas y 12 archivos por revisión; partirlo daría PR que no se notan al probar. Lo confirma la persona responsable antes de programar |
