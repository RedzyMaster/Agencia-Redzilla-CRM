---
type: analysis
title: "Análisis — Redzy asistente, entrega 1: preguntar, en un chat moderno"
description: "Segunda pasada del cruce en frío de la constitución, la spec, el plan y las tareas de redzy-preguntar. Veredicto, estado de los 25 hallazgos anteriores, hallazgos nuevos y mapa de cobertura."
tags: [sdd, analysis, redzy]
timestamp: 2026-12-28T00:00:00Z
topic: sdd
slug: redzy-preguntar
---

# Análisis de consistencia — Redzy asistente, entrega 1 (segunda pasada)

> Spec: [redzy-preguntar](../specs/redzy-preguntar.md) · Plan y tareas: [redzy-preguntar](../plans/redzy-preguntar.md) · Constitución: [v1.3.0](../constitution.md)
> Fecha: 2026-12-28 · Fase: `analyze` · Este reporte no cambia nada. Solo señala.
> Reemplaza a la primera pasada, que dio `BLOCKED` con 3 HIGH, 13 MEDIUM y 9 LOW.

## Veredicto

`GATE: PASS — 0 CRITICAL · 0 HIGH · 3 MEDIUM · 11 LOW`

**En pocas palabras.** Los tres bloqueos de la primera pasada quedaron resueltos. De los 25 hallazgos, 20 están resueltos, 3 a medias y 2 siguen abiertos a propósito. Los 47 criterios tienen plan, tarea y prueba con nombre. La reescritura trajo 9 hallazgos nuevos: 3 medios y 6 menores. Ninguno bloquea.

Los tres medios se arreglan con una frase cada uno. Conviene hacerlo antes de programar, o aceptarlos a conciencia:

1. Dos partes del plan dicen cosas distintas sobre cómo funciona «Reintentar».
2. Nadie tiene anotado escribir la prueba de que Redzy «celebra» al terminar una tarea.
3. La pieza de fechas y la pieza de Redzy usan un mismo molde, y el plan no dice quién lo fabrica.

Quedan tres decisiones que son de la persona responsable. No son hallazgos: aprobar el plan (sigue en borrador), confirmar un solo PR de unas 3.000 líneas, y decir qué llave de IA real se usa para la tanda.

Nota de registro: no existe `02-DOCS/wiki/harness/user-profile.md` en este worktree. El arnés no ha fijado el nivel técnico de quien lee. Este reporte usa frases cortas y comparaciones.

## Qué se leyó y qué no

- Se leyeron de nuevo, completos: la constitución, la spec (47 criterios), el plan (secciones 0 a 8) y las tareas T001–T027 con sus bloques «Interfaces» y la previsión de revisión.
- Como reglas del proyecto: `REVIEW.md`, `docs/arquitectura.md` («Reglas de dependencia») y `02-DOCS/wiki/sdd/config.yaml`.
- No se leyó código ni el boceto. Cuatro datos del código se tomaron como hechos, porque la fase dueña los comprobó: `zustand` ya está instalado; `AnalyticsService.overview/team` ya limitan al asesor; la Bandeja ya lee `vista`, `responsable`, `etiqueta` y `canal` de la dirección; Contactos y la auditoría no reciben filtros por la dirección.

## 1. Qué pasó con los 25 hallazgos anteriores

| # | Antes | Estado | Dónde se ve |
| --- | --- | --- | --- |
| 1 | HIGH | Resuelto | Spec A47; Plan §0 «Contraste (regla 13)»; §5 fila `redzy-aspecto.spec.ts`; T018 y T023 («con marca clara»). La fila de riesgo del §7 ya no existe |
| 2 | HIGH | Resuelto | Spec «What it must respect» («Te escribieron», «Siguen sin respuesta», «Ya respondidas»; «Sin responder» solo para la Bandeja); Plan §0 «Nombres de las cifras»; §3 tabla, filas 1 y `DAY_SUMMARY`; T008 |
| 3 | HIGH | Resuelto | T026 (`pnpm test:e2e` de `frontend/` completo, en los seis anchos); §0 «Anchos de Playwright»; §7 fila `HojaInferior` alineada con T016 |
| 4 | MEDIUM | Resuelto | Plan §3 `Periodo` (`days: 1..3660` y su nota); `rangoFlexible` («más de 366 días → FueraDeRango»); T007 («LAST_N_DAYS de 500 días»); §5 `redzy-chat` con A24 |
| 5 | MEDIUM | Resuelto | Plan §5: A22 en `redzy-preguntar.e2e-spec.ts` y `redzy-chat.spec.ts`; A20 en `redzy-preguntar.e2e-spec.ts` («por nombre y por teléfono»); T009, T014, T015 y T020 los listan |
| 6 | MEDIUM | Resuelto | Plan §1 y §3 `AnalyticsService` («lo aplican ellos mismos leyendo el rol de TenantContext»); T002 (caso «como asesor», A5); §5 fila `analytics.service.spec.ts` |
| 7 | MEDIUM | Resuelto | Bloques nuevos en T003, T006, T009, T012, T013, T018, T021 y T022; T011 con firmas y formato del enlace; §1 (la Bandeja ya lee los filtros). Queda T001 sin bloque: hallazgo 28 |
| 8 | MEDIUM | Resuelto | Plan §0 «Consulta anterior, formato exacto»; T009 (bloque y prueba propia en `mock-redzy.spec.ts`); T012 depende de T009 |
| 9 | MEDIUM | Resuelto | Plan §0: contraste, 400 ms, seis anchos, «Abrir», enlaces, «Reintentar», frase sin datos, nombres de cifras y ejemplos de tarea; §3: cada sugerida con su consulta. Restos menores: hallazgos 29 y 30 |
| 10 | MEDIUM | Resuelto | Plan §1 («Contactos y la auditoría no reciben filtros por la dirección»); §3 tabla, columna «Si hay más de 10», con su motivo; «Ver el informe completo» solo en hoy, 7 y 30 días; T011 lo comprueba |
| 11 | MEDIUM | Resuelto | Plan §0 («`search` nunca va en esa línea»); §3 `ConsultaResuelta`; T012 y §5 fila `redzy.service.spec.ts` |
| 12 | MEDIUM | Resuelto | Spec A42 a A46, A37 y A45; Plan §0 «Imagen de Redzy según el momento»; §3 almacén (enviar apagado, reintentar); §5 filas `redzy-chat`, `redzy-aspecto` y `redzy-privacidad`; T019 a T023. Resto: hallazgo 27 |
| 13 | MEDIUM | Resuelto | Spec A34 (400 ms); Plan §0 «Respuesta percibida»; T020 («la prueba de A34 mide menos de 400 ms»); §5 «Rendimiento» y T006 (2 segundos; volumen real «no medido») |
| 14 | MEDIUM | Resuelto | Tema oscuro pasó a `redzy-aspecto.spec.ts` (T023); T017 y T018 con comprobación ejecutable; §7 alineado con T016; §5 dice de dónde salen los datos. Aparece un caso nuevo del mismo tipo: hallazgo 27 |
| 15 | MEDIUM | Resuelto | T024 (66 frases: 35 + 16 + 6 + 5 + 4); §5 fila «Tanda». La llave sigue como decisión abierta en el §7 |
| 16 | MEDIUM | Resuelto | Plan §0: la regla 1 ya no lista `zustand`; «ya está en `frontend/package.json`» |
| 17 | LOW | Resuelto | Spec, última suposición («Pedirle otra cosa» y «Ver lo que hice» desaparecen) |
| 18 | LOW | Resuelto | Spec «What it must respect» («Ya respondidas», la resta) y A38 (entrada de soporte); Plan §3 usa «Te escribieron» |
| 19 | LOW | Resuelto | Spec «Behaviour» («no responde a medias»); Plan §3 `ConsultaPropuesta`; T007 («campos fuera de la lista»). La prueba del caso no tiene nombre: hallazgo 33 |
| 20 | LOW | Resuelto | T001 ya no es `[P]`; T002 depende de T001 y su comprobación corre solo `analytics.service.spec.ts` |
| 21 | LOW | Resuelto a medias | T006 ya lista A7 y A13. Siguen: A2 está en §5 `redzy-datos` y no en T006; T009 lista A32; la fila «cifras iguales a su pantalla» incluye A25 y A1; §6 («la pantalla empieza cuando el servidor ya responde») frente a T016 y T018; §4 («¿y ayer?», A9). Nuevos del mismo tipo: `mock-redzy.spec.ts` (T009) no está en §5; §6 paso 2 dice «depende de: 0» y T002 depende de T001 |
| 22 | LOW | Sigue abierto, ahora declarado | Plan, frontmatter y encabezado: `draft (falta la aprobación de la persona responsable)` |
| 23 | LOW | Sigue abierto, ahora declarado | `config.yaml` sigue igual; Plan §7 «Decisiones abiertas» lo anota y lo deja a la constitución |
| 24 | LOW | Resuelto a medias | Plan §7: riesgo y decisión abierta («Un solo PR… se confirma con ella antes de programar»). Falta la respuesta de la persona |
| 25 | LOW | Resuelto a medias | Spec A1 y «Points to clarify» ya dicen «sin que ellas hayan escrito en el periodo». El ejemplo de «What result they get» sigue con «y no han contestado», y el §0 del plan no fija el texto de esa nota |

Resumen: 20 resueltos, 3 a medias (21, 24, 25) y 2 abiertos a propósito (22, 23).

## 2. Hallazgos abiertos

Los números 21 a 25 vienen de la primera pasada. Los números 26 a 34 son nuevos.

| # | Severidad | Tipo | Artefacto A (ubicación) | Artefacto B (ubicación) | Conflicto | Se resuelve en |
| --- | --- | --- | --- | --- | --- | --- |
| 26 | MEDIUM | Contradicción | Plan §0 «Sin IA» («Reintentar»… van por `POST /redzy/consultar`, que no llama a la IA) | Plan §3 `useConversacionRedzy` («Reintentar» lo vuelve a mandar por el mismo camino); T019 Interfaces (forma del §3) frente a T020 Interfaces (textos del §0); Spec A43 | Dos reglas para «Reintentar»: siempre sin IA, o por el camino por donde falló | plan |
| 27 | MEDIUM | Ambigüedad | Plan §5, fila `redzy-chat.spec.ts` (A46: «imagen de Redzy en cada momento») y fila `redzy.spec.ts` (A46: «`celebra` al terminar») | T015 (escribe A46 en los archivos nuevos); T017 (pone al día `redzy.spec.ts`, solo A39); T020 (exige `redzy-chat.spec.ts` entero en verde); T021 (construye `celebra`) | Nadie tiene anotado escribir la prueba de `celebra`, y si va en `redzy-chat.spec.ts`, T020 no puede cerrar | tasks |
| 28 | MEDIUM | Dependencia · regla 4 | T001 (sin bloque «Interfaces»; depende solo de T027); Plan §3 `rangoFlexible(p: Periodo, …) -> … \| FueraDeRango` en `analytics/period.ts` | T008 Interfaces («`Periodo` de `redzy.schemas.ts` (T007)»); T010 Interfaces (`{ outOfRange: true }`); T009 (archivo en `ai/providers/` que consume `PropuestaDeLaIA` de `redzy.schemas.ts`); T013 (`redzy` usa Analytics); Constitución regla 4 | T001 usa un tipo que hace T007, que va después, y la salida «fuera de rango» está escrita de dos formas | tasks |
| 29 | LOW | Contradicción de texto | Spec «Más de 10», «Behaviour» y A29 («Ver todos») | Plan §0 «Textos exactos nuevos» («Ver los {N} en la Bandeja», «Ver todos en Seguimientos») | El botón que la spec llama «Ver todos» lleva otro texto en el plan | clarify o plan |
| 30 | LOW | Ambigüedad | Plan §0 «Nombres de las cifras» y estados | Plan §3 tabla, fila `DAY_SUMMARY` («Seguimientos vencidos», «Seguimientos de hoy»); §3 `overview` (`wonValue: { value, count }`); §0 «Imagen de Redzy según el momento» (`celebra`); T008 («nombres de cifra del §0») | Tres valores que el §0 no fija: dos nombres del resumen del día, si «Ventas» es valor o cantidad, y el texto de estado al celebrar | plan |
| 31 | LOW | Duplicación | T019 (produce `useConversacionRedzy` «con la forma del §3», que ya vacía al cambiar el dueño) | T022 Interfaces («el almacén se vacía cuando cambia usuario + cuenta») | Dos tareas son dueñas de la misma conducta | tasks |
| 32 | LOW | Ambigüedad | Plan §0 «Ejemplos de «O pedirme una tarea»» («Etiqueta como interesados a los que preguntaron por precio esta semana»; «Programa un mensaje para Ana en una hora») | Spec «Non-goals» («Leer o resumir lo que dicen los mensajes», «algo nuevo»); «Las acciones que Redzy ya hace siguen igual» | El plan no dice que esos dos ejemplos sean tareas que Redzy ya hace hoy | plan |
| 33 | LOW | Cobertura | Spec A47 («y todo texto sobre ese color»); «Behaviour» (filtro que el tema no tiene); «What it must respect» (el asesor: contactos y seguimientos) | Plan §5 fila `redzy-aspecto` («sello»); §3 `pedir` («400 si la IA devuelve algo fuera de la lista»); §0 tabla de roles («solo lo suyo»); T009, T011 | Tres pruebas afirman menos de lo que dice la spec | tasks |
| 34 | LOW | Dependencia | T027 (comprobación: solo `src/modules/redzy`); Plan §6 paso 0 («61 cambios atrás; ninguno toca las piezas de Redzy») | Bloques de T003, T010, T011, T021 y T022 (firmas de otros módulos); Plan §1 (`fix/seguimientos-hoy` en curso) | Tras poner la rama al día, nadie vuelve a mirar las firmas ajenas que el plan da por ciertas | tasks |
| 21 | LOW | Redacción | Plan §5, §6 y §4 | T006, T009, T002, T016, T018; Spec A9 | Listas de criterios y órdenes que no coinciden del todo | tasks |
| 22 | LOW | Redacción | Plan, frontmatter (`status: draft`) | Tasks ya generadas | El plan espera la aprobación de la persona | plan (decide la persona) |
| 23 | LOW | Redacción | `config.yaml` (`playwright-pendiente`; `verify` sin `pnpm test:e2e` de `frontend/`) | Constitución regla 2 | La configuración está atrasada | constitution |
| 24 | LOW | Regla del proyecto | `config.yaml` `review_budget` (400 líneas, 12 archivos) | Plan «Review Workload Forecast» (2.900 a 3.500 líneas, unos 36 archivos) | Un solo PR supera el presupuesto; falta la confirmación | plan (decide la persona) |
| 25 | LOW | Duplicación | Spec «What result they get», ejemplo («y no han contestado») | Spec A1 («sin que ellas hayan escrito en el periodo»); Plan §3 («Nota si el negocio escribió sin respuesta») | La frase de ejemplo aún usa la redacción vieja, y el plan no fija el texto de la nota | clarify y plan |

## 3. Los tres MEDIUM, uno por uno

### 26. «Reintentar» tiene dos reglas

- El §0 pone «Reintentar» en la lista de cosas que nunca usan la IA y van por `POST /redzy/consultar`.
- El §3 dice que «Reintentar» vuelve a mandar la pregunta «por el mismo camino».
- Si la pregunta fue escrita, su camino es `pedir`, que sí usa la IA. Y si falló antes de entenderse, no hay consulta lista para mandar por `consultar`.
- T019 construye el almacén con la forma del §3. T020 construye la pantalla con los textos del §0. Cada una lee una regla distinta.
- Tampoco se dice si el aviso de tope agotado (A26) trae «Reintentar» o no.

**Comparación.** Son dos letreros en la misma puerta: uno dice «salga por donde entró» y el otro «salga siempre por la puerta lateral».

**Dónde se resuelve.** En `plan`: una sola regla en el §0 y el §3.

**Si se deja.** La prueba de A43 pasa con cualquiera de las dos. Pero reintentar una pregunta escrita puede fallar siempre, o gastar un uso de IA que el plan dice que no gasta.

### 27. La prueba de «celebra» no tiene dueño

- A46 pide cuatro imágenes: saluda, trabaja, atiende y celebra.
- El §5 reparte A46 en dos archivos: `redzy-chat.spec.ts` («en cada momento») y `redzy.spec.ts` («`celebra` al terminar»).
- T015 escribe las pruebas de A46 en los archivos nuevos. T017 pone al día `redzy.spec.ts`, pero solo lista A39.
- T020 debe dejar `redzy-chat.spec.ts` entero en verde. `celebra` lo construye T021, que va después.

**Comparación.** Es una revisión que nadie tiene en su lista. O frena a quien no le toca, o no la hace nadie.

**Dónde se resuelve.** En `tasks`: decir en qué archivo vive la prueba de `celebra` y qué tarea la escribe.

**Si se deja.** O T020 no puede cerrar, o `celebra` llega sin prueba y A46 queda probado a medias.

### 28. Un molde compartido sin fabricante

- `rangoFlexible` vive en `analytics/period.ts` y recibe un `Periodo`. La hace T001, que solo depende de T027.
- El bloque de T008 dice que `Periodo` es de `redzy.schemas.ts`, que hace T007. T001 no depende de T007.
- La salida «fuera de rango» aparece como `FueraDeRango` en el §3 y como `{ outOfRange: true }` en el bloque de T010. T001 no tiene bloque y no ve ninguno de los dos.
- Si `analytics` toma el tipo de `redzy`, y `redzy` usa `analytics` (T013), las dos piezas dependen una de la otra. La regla 4 pide que no haya ciclos.
- Mismo patrón en T009: un archivo de `ai/providers/` consume un tipo de `redzy.schemas.ts`. *No comprobado:* puede que ese cruce ya exista hoy.

**Comparación.** Dos talleres hacen piezas que deben encajar, cada uno con su molde y sin un plano común.

**Dónde se resuelve.** En `tasks`: un bloque «Interfaces» para T001 que diga dónde vive `Periodo` y la forma exacta de la salida.

**Si se deja.** Lo más probable es un error de compilación en T010 y un rato de ajuste. Lo peor es un cruce entre módulos que la regla 4 prohíbe.

## 4. Detalle de los LOW

- **29.** La spec llama «Ver todos» al botón que lleva a otra pantalla, y A29 lo cita así. El plan lo escribe «Ver los {N} en la Bandeja». La spec dice que en nombres y frases manda ella. *Si se deja:* la prueba de A29 buscará el texto del plan, no el de la spec.
- **30.** El §0 lista «Vencidos» y «De hoy». El resumen del día usa «Seguimientos vencidos» y «Seguimientos de hoy». T008 debe usar «los nombres del §0». Tampoco se dice si «Ventas» muestra el valor o la cantidad, ni qué texto de estado acompaña a `celebra`. *Si se deja:* quien programe T008 elige, y la prueba de pantalla puede esperar otra cosa.
- **31.** El almacén del §3 ya se vacía cuando cambia la persona o la cuenta, y lo hace T019. T022 dice producir lo mismo. *Si se deja:* trabajo repetido o un «ya estaba hecho» en T022. No rompe nada.
- **32.** «Etiqueta como interesados a los que preguntaron por precio» supone saber qué dijo cada cliente. Leer mensajes está fuera de esta entrega. *No comprobado:* puede que Redzy ya haga las dos tareas hoy. *Si se deja:* la persona toca el ejemplo y Redzy responde «eso todavía no lo hago».
- **33.** A47 habla del sello y de «todo texto sobre ese color»; el §5 solo nombra el sello. La regla del filtro que el tema no tiene no trae prueba con nombre, y si la IA manda ese campo, el plan responde con un error y no con «Eso todavía no lo hago». El alcance del asesor en contactos y seguimientos está en la tabla de roles, sin prueba que lo nombre. *No comprobado:* esos servicios son los de sus pantallas y deberían limitar igual.
- **34.** T027 trae 61 cambios de `desarrollo`. El plan dice que ninguno toca Redzy, pero sus bloques dan por ciertas firmas de Bandeja, Informes, Contactos, Seguimientos, auditoría y sesión. Además `fix/seguimientos-hoy` está en curso. *Si se deja:* una firma cambiada se descubre a mitad de una tarea.
- **21 a 25.** Ver la tabla de la sección 1.

## 5. Mapa de cobertura

Estados: `covered` (traza limpia), `GAP` (no se construirá), `DRIFT` (nadie lo pidió), `AMBIGUOUS` (está, pero no se podrá comprobar bien).

| ID | Requisito (corto) | Plan | Tarea(s) | Estado | Nota |
| --- | --- | --- | --- | --- | --- |
| A1 | Conversaciones de hoy: escribieron, sin respuesta, negocio, lista | §3 `activityInWindow`, tabla fila 1; §5 | T004 T006 T008 T011 T015 T020 | covered | |
| A2 | Hoy no ha escrito nadie | §0 frase sin datos; §5 | T004 T008 T011 | covered | |
| A3 | Chat viejo con mensaje hoy; informe con el nombre de Informes | §3 fila `REPORT`; §5 | T004 T006 T008 T011 | covered | |
| A4 | «Las sin responder» igual a la Bandeja | §3 `listFiltered`; §5 | T003 T006 T011 T015 T020 | covered | |
| A5 | El asesor solo ve lo suyo | §0 roles; §3 `AnalyticsService` y `listFiltered`; §5 | T002 T003 T006 T011 T014 | covered | |
| A6 | Asesor pide cifras de otro: su rol no lo permite | §0 roles; §3 `resolver` | T007 T010 T014 | covered | |
| A7 | Otra cuenta no ve nada | §0 aislamiento; §3 `ejecutar` | T006 T013 T014 | covered | |
| A8 | Informe de 7 días igual a Informes | §3 `overview`; §5 | T002 T008 T011 T015 T020 | covered | |
| A9 | «¿y en 7 días?» hereda el tema | §0 «Consulta anterior»; §4 | T001 T009 T012 | covered | |
| A10 | «Esta semana»: lunes a hoy, y lo nombra | §3 `rangoFlexible`, `periodLabel` | T001 T004 T008 | covered | |
| A11 | «Ayer» en la zona horaria de la cuenta | §3 `rangoFlexible`; §5 | T001 T004 T006 | covered | |
| A12 | Informe entre dos fechas | §3 `RANGE`, `overview(rango)` | T001 T002 T011 | covered | |
| A13 | Semana + Camilo + sin responder | §3 `listFiltered`, `resolver` | T003 T006 T010 T011 | covered | |
| A14 | Dueño: qué hizo el equipo | §3 `TEAM_ACTIVITY`, `countForAccount` | T005 T011 T015 T020 | covered | |
| A15 | Gerente o asesor: su rol no lo permite | §0 roles | T007 T010 T014 | covered | |
| A16 | IA y Redzy en 7 días igual a Informes | §3 `AI_ACTIVITY` | T002 T008 T011 T015 T020 | covered | |
| A17 | Asesor: su rol no lo permite | §0 roles | T007 T010 T014 | covered | |
| A18 | Equipo de esta semana, por asesor | §3 `TEAM` | T002 T008 T011 | covered | |
| A19 | Contactos con etiqueta igual a Contactos | §3 `CONTACTS` | T008 T011 T015 T020 | covered | |
| A20 | Buscar contacto por nombre o teléfono | §3 `CONTACTS.search`; §5 | T008 T009 T011 T014 T015 T020 | covered | |
| A21 | Seguimientos en tres grupos | §3 `FOLLOWUPS` | T008 T011 T015 T020 | covered | |
| A22 | Dos Camilos: opciones, y tocar una | §3 `resolver`, `options`; §5 | T010 T013 T014 T015 T020 | covered | |
| A23 | «¿Cómo va el día?»: seis cifras | §3 `DAY_SUMMARY` | T008 T011 T012 T015 T020 | covered | nombres: hallazgo 30 |
| A24 | Más de 12 meses: dice el máximo | §3 `Periodo`, `resolver` | T001 T007 T010 T015 T020 | covered | |
| A25 | No lo sabe hacer: lo dice con ejemplos | §3 `unsupported` | T007 T009 T012 T015 T020 | covered | |
| A26 | Sin IA o tope agotado: aviso de hoy | §3 `pedir`, errores | T012 T014 T015 T020 | covered | |
| A27 | La IA no recibe nombres ni teléfonos | §0 IA y «Consulta anterior» | T012 T014 | covered | |
| A28 | «Abrir» lleva al chat o contacto | §0 «Abrir»; T020 Interfaces | T015 T020 | covered | |
| A29 | «Ver todos» lleva a la pantalla | §3 «Ver los {N} en la Bandeja» | T003 T011 T015 T020 | covered | texto distinto: hallazgo 29 |
| A30 | «Ver más» sigue en el chat | §3 «Ver más», `cursor` | T003 T011 T013 T014 T015 T020 | covered | |
| A31 | Saludo y sugeridas por rol | §0 saludo; §3 sugeridas | T015 T018 T020 T025 | covered | |
| A32 | Tocar una sugerida la envía | §4 «Atajo o sugerida» | T013 T015 T020 | covered | |
| A33 | Dos intercambios a la vista | §3 almacén | T015 T019 T020 | covered | |
| A34 | Señal de que trabaja en menos de 400 ms | §0 «Respuesta percibida» | T015 T020 | covered | |
| A35 | Volver de «Abrir»: la charla sigue | §2 segunda decisión | T015 T019 T020 | covered | |
| A36 | «Nueva conversación» limpia | §3 `nueva()` | T015 T019 T020 | covered | |
| A37 | Cerrar sesión o sesión vencida: chat vacío | §3 `dueno` | T015 T022 | covered | |
| A38 | Cambiar de cuenta o entrada de soporte: chat vacío | §3 `dueno` | T015 T022 | covered | |
| A39 | Acciones y «Deshacer» igual, dentro del chat | §4 «Acción dentro del hilo» | T012 T017 T021 | covered | |
| A40 | 360 px sin corte y botones de 44 px | §0 Interfaz | T015 T016 T020 T023 T025 | covered | |
| A41 | Tema oscuro y contraste AA | §0 Contraste | T015 T018 T023 T025 | covered | |
| A42 | Enviar apagado mientras busca | §3 almacén | T015 T019 T020 | covered | |
| A43 | Falla: la charla sigue y «Reintentar» | §3 almacén; §0 «Reintentar» | T015 T019 T020 | covered | camino del reintento: hallazgo 26 |
| A44 | Dos preguntas: responde una y avisa | §3 `extra`, `notice` | T009 T012 T015 T020 | covered | |
| A45 | Reducir movimiento | §0 `motion-safe:` | T015 T018 T023 | covered | |
| A46 | Imagen según el momento | §0 «Imagen de Redzy según el momento»; §5, dos filas | T015 T020 T021 | AMBIGUOUS | prueba de `celebra` sin dueño: hallazgo 27 |
| A47 | Contraste con marca clara | §0 Contraste | T015 T018 T023 | covered | la prueba nombra solo el sello: hallazgo 33 |
| P1 | Tanda de frases con IA real | §5 fila «Tanda»; §7 | T024 | covered | espera la llave |
| P2 | Capturas junto al boceto | §5 fila «Aspecto» | T025 | covered | |

Resumen: 46 de 47 criterios trazan limpio. Uno queda `AMBIGUOUS` (A46). Ninguno es `GAP`. Las dos promesas de «How it proves it» trazan limpio.

Trabajo del plan que la spec no pide: ninguno. T027 (poner la rama al día) responde a la regla 5. El tope de 2 segundos del §5 es una mitigación de riesgo. Ningún «Non-goal» invadido.

## 6. Resultado de cada uno de los seis análisis

1. **Constitución.** Sin violaciones. Un aviso sobre la regla 4 (hallazgo 28). Reglas 2, 13 y 14 ya tienen tarea y prueba. `config.yaml` sigue atrasado (23).
2. **Cobertura.** 47 criterios con plan, tarea y prueba con nombre. Uno ambiguo (27). Tres pruebas que afirman menos que la spec (33).
3. **Desvío.** Sin hallazgos.
4. **Contradicción.** Dos: 26 (dentro del plan) y 29 (texto, spec frente a plan).
5. **Duplicación.** Dos menores: 31 (dos tareas, una conducta) y 25 (redacción en la spec).
6. **Ambigüedad.** Tres: 27, 30 y 32. Portadores: el §0 lleva los valores exactos, con los tres faltantes del hallazgo 30. Los bloques «Interfaces» cubren 14 de 27 tareas; falta el de T001 (28). Las 27 tareas tienen comprobación ejecutable.

## 7. Dependencias entre tareas

- Una tarea usa algo que una anterior no produce: T001 y el tipo `Periodo` de T007 (hallazgo 28).
- Una comprobación depende de una tarea posterior: T020 y `celebra` de T021, según dónde se escriba la prueba (hallazgo 27).
- Tareas `[P]` que arrancan a la vez: T005, T016 y T018 tras T027; T008 y T009 tras T007. Ninguna pareja declara el mismo archivo. Sin hallazgos.
- T027 va primero y T026 depende de todas. El orden del §6 coincide con la columna «Depende», salvo el detalle del hallazgo 21.
- Textos y selectores del §0 frente a la spec: un solo choque de texto (hallazgo 29).

## 8. Ruta recomendada

La compuerta abre. Antes de `implement` conviene cerrar los tres MEDIUM o aceptarlos a conciencia.

| Fase | Hallazgos | Qué se decide ahí |
| --- | --- | --- |
| `plan` | 26, 30, 32, y parte de 25 y 29 | Una sola regla para «Reintentar». Los tres valores que faltan en el §0. Si los dos ejemplos de tarea son cosas que Redzy ya hace. El texto de la nota del negocio. |
| `tasks` | 27, 28, 31, 33, 34, 21 | Quién escribe la prueba de `celebra` y dónde. Bloque «Interfaces» de T001. Quién es dueño del vaciado. Pruebas que nombren lo que falta. Repaso de firmas tras T027. |
| `clarify` | 29, 25 | Si el botón se llama «Ver todos» o como dice el plan. La frase de ejemplo. |
| `constitution` | 23 | Poner `config.yaml` al día. |

Decisiones de la persona responsable, antes de programar:

- Aprobar el plan, que sigue en borrador (22).
- Confirmar un solo PR de unas 3.000 líneas, o partirlo (24).
- Decir qué llave de IA real se usa para la tanda. Sin ella T024 queda «no ejecutada» y el plan dice que el PR no se abre.

```json result-envelope
{
  "status": "complete",
  "executive_summary": "Segunda pasada del cruce de spec, plan y tareas de redzy-preguntar contra la constitución. Los 3 HIGH quedaron resueltos; 47 criterios con plan, tarea y prueba; 1 ambiguo (A46). GATE: PASS con 3 MEDIUM y 11 LOW abiertos.",
  "artifact": "02-DOCS/wiki/sdd/analysis/redzy-preguntar.md",
  "next_recommended": "implement",
  "risk": "medium",
  "skill_resolution": {
    "used": ["analyze"],
    "missing": [],
    "fallback": [],
    "compact_rules": ["Read adversarially across artifacts, not inside one.", "A finding without a location is an opinion."]
  },
  "evidence": ["report path exists", "previous 25 findings re-checked with location", "no CRITICAL or HIGH open", "constitution conflicts named"]
}
```
