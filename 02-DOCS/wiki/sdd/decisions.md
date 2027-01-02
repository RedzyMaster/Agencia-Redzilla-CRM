# SDD decisions (append-only)

## 2026-12-01 — Base técnica: seguir con NestJS + Next.js, sin fork de Chatwoot
- Opciones: migrar a un fork de Chatwoot (lo que recomienda el PDF) o completar lo ya construido.
- Decisión de la persona responsable: seguir con lo construido y crear lo que haga falta.
- Motivo: el MVP núcleo ya funciona; rehacer la bandeja no aporta.

## 2026-12-01 — Constitución v1.0.0 ratificada
- Nivel de pruebas: pruebas en todo lo nuevo.
- Ramas: `desarrollo` integra (corregido el 2026-12-21: también es producción, ver S1 abajo).
- Las PR van a `desarrollo`; rsc no tiene ajuste para elegir la rama destino, se aplica por regla 5.

## 2026-12-01 — Primera funcionalidad: canal WhatsApp, Entrega A
- Alcance: firma de webhook obligatoria, user_changed_number / user_changed_user_id, adjuntos entrantes y salientes, otros tipos de mensaje.
- Entrega B (alta guiada, multi-número, plantillas, salud del número) queda para después.

## 2026-12-01 — Spec whatsapp-entrega-a aclarada
- Almacenamiento de archivos: Cloudinary (decisión de la persona responsable), entrega privada obligatoria; si el plan no lo permite, se detiene y se pregunta.
- Enviar botones y listas entra en la Entrega A (asesores y agente de IA).
- Ritmo: autopiloto, con pregunta de rama antes de escribir código.
- La firma de webhook falla cerrado en producción; única excepción: desarrollo/pruebas sin secreto (A5).

## 2026-12-01 — Plan whatsapp-entrega-a
- Descarga de archivos de Meta en cola propia (no dentro del guardado del mensaje): el mensaje del cliente nunca se pierde si falla Cloudinary.
- Archivos salientes: se suben a Meta por contenido, sin URL pública, para respetar la privacidad.
- Lectura de archivos: la interfaz pide un enlace firmado de vida corta (el token vive solo en memoria y una etiqueta de imagen no puede enviarlo).
- Identificadores retirados (cambio de número o usuario): siguen reconociendo a la persona, no se usan para enviar.
- Riesgo principal: formato de avisos user_changed_* no verificado; se verifica con la documentación oficial antes de escribir el parser.

## 2026-12-01 — Constitución v1.1.0
- Pruebas de la interfaz con Playwright (decisión de la persona responsable); nueva tarea T020. Resuelve el hallazgo crítico 1 del análisis.
- Primera PR (firma del webhook) en rama nueva desde desarrollo.

## 2026-12-01 — Firma de webhook: opt-in explícito (T002, ronda 2)
- El revisor de seguridad halló que NODE_ENV vale development por defecto: un despliegue que lo omitiera aceptaría webhooks sin firma. Ahora hace falta ALLOW_UNSIGNED_WEBHOOKS=true explícito (solo fuera de producción) y un secreto en blanco cuenta como vacío.
- Cambia el texto de A5 respecto a la spec original ('desarrollo sin secreto acepta'). La persona responsable debe confirmarlo (entrada review-after Q5).

## 2026-12-01 — Formatos reales de los avisos de Meta (T003, riesgo 1 del plan)
- Fuente: https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/ (páginas text, image, audio, video, document, sticker, location, reaction, interactive, button, unsupported, system) y .../business-phone-numbers/media.md; consultadas el 2026-12-01. Los fixtures están en backend/test/fixtures/whatsapp/, cada uno con su fuente.
- user_changed_number y user_changed_user_id llegan DENTRO de messages[] con type 'system' y el objeto system (wa_id nuevo, user_id nuevo, previous_user_id). No hay un campo user_id_update ni array contacts. En user_changed_number, from es el número anterior (inferido del ejemplo oficial, no definido de forma explícita).
- Reacción quitada: el objeto reaction trae solo message_id; la clave emoji se omite (no viene vacía). Esto corrige el supuesto de la spec A21.
- Medios: el webhook trae el id (la url puede no venir). La url de descarga caduca a los 5 minutos y el id a los 7 días: conviene pedir la url de nuevo en cada reintento. Tamaño máximo entrante: 100 MB.
- No verificado: la nota del 5 de noviembre de 2026 de la página de BSUID (business-scoped-user-ids) no se leyó; puede haber cambios posteriores.

## 2026-12-01 — Cambios de identidad: orden, carrera y unicidad (T006, ronda 1)
- Un aviso se descarta si el identificador nuevo se retiró después de la hora del aviso (occurredAt del mensaje de sistema de Meta). Cubre reenvíos tardíos y el caso A->B, B->A.
- Si el aviso toca a dos personas distintas, solo se sugiere la unión (resultado Suggested, siempre el mismo). Tras añadir el identificador se vuelve a comprobar que sigue sin dueño ajeno antes de retirar el anterior.
- Las listas de bandeja, contactos y oportunidades muestran solo identificadores vigentes (el más reciente primero); el detalle de la persona conserva el historial.

## 2026-12-01 — applyChange: contrato final (T006, ronda 3)
- occurredAt es obligatorio y se recorta al presente; si no se encuentra a la persona el resultado es Unmatched (el llamador reintenta); si solo uno de los dos identificadores nuevos lo toma otro proceso, se deshace el alta del otro.
- Con la misma hora (Meta da segundos) gana el primer aviso en llegar: decisión consciente (nit del revisor).

## 2026-12-02 — API pública: primer corte (spec api-publica-llaves)
- La API pública se parte en 4 PR: llaves y lectura de personas; idempotencia, límites y registro de llamadas; más recursos; OpenAPI y OAuth.
- Las llaves se guardan como prefijo público más SHA-256 del secreto (secreto aleatorio de alta entropía, sin hash lento); el secreto se muestra una sola vez.
- Las rutas /v1 se saltan el guard JWT global con @Public() y llevan su propio guard de llave, que llena TenantContext con el rol VIEWER para reutilizar los servicios sin cambios.
- Pendiente de la persona responsable: formato de llave (Q1), vencimiento por defecto (Q2) y límite interino (Q3).

## 2026-12-02 — API pública: segundo corte (spec api-publica-limites)
- La idempotencia de escrituras se mueve al PR que añada la primera ruta de escritura: hoy /v1 es solo lectura y no hay nada que repetir. El PR 2 queda en límites por llave y registro de llamadas.
- Límite por llave en ventana fija de 60 s con contador en Redis (INCR y TTL en una ida y vuelta). Falla abierta si Redis cae, con aviso en el registro del servidor. Se acepta la ráfaga de hasta el doble en el cambio de ventana.
- Solo consume cupo lo que se habría atendido (llave válida, cuenta activa y con permiso); lo rechazado antes no cuenta.
- Registro de llamadas al terminar la respuesta, con la ruta como patrón y sin llave, cabeceras, cuerpo, consulta ni IP; se conserva 30 días.
- Pendiente de la persona responsable: tope por defecto de 120 por minuto (Q1), falla abierta (Q2) y ventana fija frente a deslizante (Q3).

## 2026-12-02 — API pública PR 2: decisiones de la persona responsable (Q1–Q3) y cambio de algoritmo
- Q1: tope inicial de 120 por minuto por llave, ajustable con API_RATE_LIMIT_PER_MINUTE. Q2: si Redis cae, se deja pasar con aviso en el registro del servidor.
- Q3: ventana DESLIZANTE, no fija. Sustituye lo anotado arriba sobre la ventana fija y su ráfaga doble. Motivo: que una llave no pase del tope en ningún intervalo de 60 s.
- Implementación: conjunto ordenado en Redis con script Lua atómico y reloj de Redis; las rechazadas no se anotan, así la memoria por llave queda acotada por el tope. Costo asumido: con topes muy altos cada llave activa guarda tantas entradas como su tope.
- Se corrigió además que dos peticiones simultáneas al arrancar intentaran conectar a Redis a la vez, y API_RATE_LIMIT_PER_MINUTE ahora llega al contenedor desde el compose de producción. La migración no requiere acción manual: el contenedor ejecuta prisma migrate deploy al arrancar.

## 2026-12-02 — API pública PR 3: primera escritura, idempotencia y etiquetas (spec api-publica-escritura)
- POST /v1/people crea la persona sin dueño: la creación manual de la plataforma asigna la persona al usuario que la crea y una llave de API no es un usuario, así que se añadió IdentityService.createUnowned (createManual ahora la usa y sigue asignando dueño). Un teléfono que no se puede normalizar se rechaza con 400 en vez de descartarse en silencio.
- Idempotencia obligatoria en toda escritura, por llave de API (no por cuenta), con vigencia de 24 h y huella SHA-256 de método, ruta y cuerpo con las claves ordenadas. Solo se guardan respuestas exitosas: un fallo libera la llave. Una petición en curso de más de 2 minutos se considera abandonada.
- Se guarda el cuerpo de la respuesta durante 24 h para poder repetirla (son los mismos datos que la API ya devuelve a esa llave, con borrado automático).
- Permisos nuevos people:write y tags:read; escribir no implica leer.
- Pendiente de la persona responsable: idempotencia obligatoria (Q1), vigencia de 24 h (Q2), guardar el cuerpo de la respuesta (Q3) y repetir con el estado original (Q4).

## 2026-12-02 — API pública PR 3: decisiones de la persona responsable (Q1–Q4)
- Q1: la Idempotency-Key es obligatoria en toda escritura (400 si falta). Q2: vigencia de 24 horas. Q3: se guarda el cuerpo de la respuesta 24 h, con borrado automático, para poder repetirla. Q4: una repetición devuelve el estado original (201), distinguible por Idempotent-Replayed.
- Las cuatro se aprobaron tal como estaban implementadas; no hubo cambios de código.

## 2026-12-02 — API pública PR 4: lectura de oportunidades y conversaciones (spec api-publica-lectura)
- Se añadieron métodos de lectura propios a PipelineService e InboxService (listPage, findOne) en vez de reutilizar los listados de las pantallas: el de oportunidades no pagina ni busca por id y el de conversaciones ordena por una prioridad interna que cambia y rompería el cursor. Los listados existentes no cambian.
- Contratos acotados armados campo por campo: no se exponen ids de usuarios, puntaje, resumen de IA, vista previa ni contenido de los mensajes, referral, nota de pérdida ni atribución.
- Sin migración ni esquema nuevos. Permisos nuevos: opportunities:read y conversations:read, separados de people:read.
- Pendiente de la persona responsable: contenido de los mensajes fuera de este corte (Q1), ids internos de usuarios omitidos (Q2) y atribución fuera de este corte (Q3).

## 2026-12-02 — API pública PR 4: decisiones de la persona responsable (Q1–Q3), contra la recomendación en las tres
- Q1: el contenido de los mensajes se incluye ya (GET /v1/conversations/:id/messages), con el permiso conversations:read, sin permiso propio ni política de retención. Riesgo asumido: datos personales sensibles del cliente final salen por una llave de lectura de conversaciones, y separar luego un messages:read quitaría acceso a las llaves ya emitidas.
- Q2: se incluyen los ids de usuario (ownerId, assigneeId y, por coherencia, senderUserId de cada mensaje).
- Q3: la atribución se incluye en la oportunidad.
- Salvaguardas añadidas sin que fueran parte de la pregunta: las notas internas y del sistema (mensajes de tipo NOTE) nunca salen, y la atribución, que es un JSON libre, sale con una lista cerrada de claves (ctwa_clid, ad_id, headline, gclid, visit_id) y solo con valores de texto o número. Quedan registradas en la spec para que la persona responsable las revise.

## 2026-12-02 — Avisos push de la PWA, MB-4 (spec avisos-push)
- Se avisa solo cuando se asigna una conversación y cuando se vence una respuesta; no por cada mensaje, para no saturar. Los demás eventos (seguimientos vencidos, aviso antes del vencimiento, escalamiento REP-6) quedan para después.
- El texto del aviso es genérico, sin nombre ni mensaje del contacto, porque aparece en la pantalla bloqueada.
- Las claves VAPID son por entorno y van las tres o ninguna; sin ellas los avisos quedan apagados y el backend arranca igual. Las de producción son distintas de las de desarrollo. `VAPID_SUBJECT` usa la dirección del sitio y no un correo personal, porque viaja a Google y Apple en cada aviso.
- Las claves de cada dispositivo se guardan cifradas; la dirección del dispositivo va en claro porque hace falta para consultar y borrar. La dirección es única en todo el sistema: si otra persona activa los avisos en el mismo navegador, el dispositivo pasa a ser suyo.
- Al cerrar sesión el servidor deja de avisar a ese dispositivo, pero la suscripción del navegador se conserva y se vuelve a vincular al entrar.
- Los avisos se activan desde el menú de usuario y no desde Ajustes, que solo ven dueño y administrador. El celular recibe un sexto botón «Perfil» porque no tenía menú de usuario (tampoco permitía cerrar sesión).
- La invitación a activar los avisos se ofrece una sola vez a cualquier navegador compatible; en iPhone, fuera de la app instalada, no se ofrece porque iOS no lo permite.
- El service worker solo recibe avisos, sin caché; la cola sin conexión es MB-5.
- `web-push` 4 es solo ESM y se importa con `import * as webpush`. Se añadió una prueba con Node real porque Vitest no detecta ese fallo.
- La migración se renombró a `20261202160000_push_subscriptions` antes de unirla, para ordenarse después de `api_keys`; su contenido no cambió.
- Pendiente de la persona responsable: ratificar estas decisiones, que tomó quien implementó durante el trabajo (la spec se escribió después de implementar).
- Hallazgo fuera de este trabajo: `api-keys.controller.ts` declara `expiresAt` con `z.coerce.date()` y Swagger no puede describirlo; el backend no arranca fuera de producción. Dueño: la API pública.

## 2026-12-02 — API pública PR 5: documentación OpenAPI de /v1 (spec api-publica-openapi)
- Decisión de la persona responsable, como se recomendó: la documentación de la API pública (solo las rutas /v1) se publica también en producción, con página interactiva (Swagger UI en /api/v1/docs) y archivo JSON (/api/v1/openapi.json). Es una excepción deliberada a la regla de no publicar documentación en producción, que sigue valiendo para la API interna (/api/docs). Se apaga con PUBLIC_API_DOCS=false.
- El documento se construye desde el código en vez de escribirse aparte: parámetros y cuerpo salen de los esquemas de zod, y los enums, el formato de Idempotency-Key y las claves de atribución de sus fuentes. Pruebas de la propia documentación comprueban que coincide con las rutas, los permisos y los contratos reales, y la e2e la contrasta con la API viva.
- Sin validador OpenAPI externo para no añadir una dependencia (regla 1): la estructura se valida con una prueba propia.
- Swagger UI incrusta el documento completo en su script de arranque; la página no depende de la URL del JSON.
- Pendiente: entorno de pruebas (sandbox) con datos de ejemplo, y OAuth.

## 2026-12-02 — Plantillas de Meta: alcance en dos partes (spec plantillas-meta)
- Decisión de la persona responsable: las plantillas también se crearán desde Redzy, con botones, y se podrán editar y borrar. Se entrega en dos partes; la 1 trae las aprobadas y las envía con vista previa; la 2 crea, edita y borra.
- Enviar plantillas aprobadas: todos los asesores. Crearlas: propietario y administrador, que pueden habilitar a asesores (parte 2).
- Primera versión solo de texto; actualización con botón; las bajas («baja»/«stop») quedan para después.

## 2026-12-02 — Avisos configurables y más eventos de aviso (spec avisos-configurables)
- Decisión de la persona responsable: la primera entrega añade tres avisos (mensaje nuevo, contacto nuevo y paso de la IA a una persona) a los dos que ya había. Quedan fuera por ahora: conversación sin asignar, seguimiento vencido, canal desconectado y tope de IA.
- Las preferencias de avisos se eligen por persona, no por dispositivo.
- Mensaje nuevo: cada usuario elige entre apagado, solo los chats asignados a él, o todos los chats (esto último solo dueño, administrador y gerente), en lugar de fijarlo una sola vez para todos.
- «Usuario nuevo» para gerencia es un contacto que escribe por primera vez, no cada conversación nueva.
- Propuestas por quien redactó la spec, pendientes de ratificar: «Solo mis chats» por defecto en el mensaje nuevo, tope de un aviso por conversación cada 2 minutos y «Contacto nuevo» encendido por defecto para quien ve todo.

## 2026-12-02 — Avisos configurables: ratificación y datos del contacto en el aviso (spec avisos-configurables)
- Ratificadas por la persona responsable las tres propuestas de la spec: «Solo mis chats» por defecto para el mensaje nuevo; un aviso de mensaje por conversación y persona cada 2 minutos como máximo; y «Contacto nuevo» **apagado** por defecto (se había propuesto encendido para quien ve todo).
- Un mismo hecho no genera dos avisos: si llega un contacto nuevo y escribe, solo se avisa «Contacto nuevo», no también «Mensaje nuevo».
- **Cambia una decisión anterior** (`avisos-push`, «texto genérico, sin nombre ni mensaje del contacto»): ahora los avisos incluyen el nombre y teléfono del contacto y, en mensaje nuevo y contacto nuevo, el texto del mensaje, recortado a 100 caracteres. Motivo dado por la persona responsable: poder identificar el contacto sin abrir Redzy. Riesgo asumido: el contenido aparece en la pantalla bloqueada; viaja cifrado hasta el dispositivo y no se escribe en los registros.

## 2026-12-02 — Avisos configurables: acumulación estilo WhatsApp, emojis y sin botón de respuesta (spec avisos-configurables)
- Decisión de la persona responsable: los mensajes sin atender de una conversación se acumulan en un solo aviso que se actualiza («María López · 3 mensajes» con las últimas líneas), como WhatsApp. Reemplaza el tope de «un aviso por conversación cada 2 minutos» ratificado antes: el primer mensaje suena y los siguientes actualizan el aviso sin sonar.
- Las fotos, videos, audios, documentos y ubicaciones se muestran con un emoji y un texto corto. Los audios van sin duración (WhatsApp no la envía con el mensaje y medirla exigiría descargar cada audio). Los stickers dependen de que el canal de WhatsApp los reconozca como tipo propio: hoy llegan como texto vacío.
- Sin botón «Responder» en el aviso: el iPhone no admite botones en avisos web y escribir la respuesta dentro del aviso no funciona de forma fiable en ninguna plataforma. Tocar el aviso ya abre la conversación. Queda como idea para más adelante.
- El aviso se cierra al abrir la conversación en ese dispositivo. No se sabe aún cómo se comporta iOS al reemplazar un aviso con la misma etiqueta: se comprueba a mano al implementar.

## 2026-12-03 — Avisos: número de «sin leer» sobre el icono de la app (spec avisos-configurables)
- Decisión de la persona responsable: la app instalada muestra sobre su icono cuántas conversaciones tiene la persona sin leer, como WhatsApp. Es el mismo número de la vista «No leídas» de la bandeja (personal y con el alcance de su rol).
- Se mantiene al día dentro de la app y, con la app cerrada, cada aviso de mensaje nuevo lleva el número actual y el service worker lo pone. Los avisos de asignación, respuesta vencida y contacto nuevo no lo actualizan: el número se corrige al abrir la app o con el siguiente mensaje.
- Funciona donde el navegador admite el número sobre el icono (Chrome y Edge de escritorio, Android y iPhone con la app instalada). Donde no, no pasa nada. No se cambia el título de la pestaña del navegador.
- Al salir de la sesión el número se quita.
- Se descartan por ahora: horario de silencio, aviso de prueba, icono pequeño para Android, sonidos por tipo y aviso por mención.

## 2026-12-04 — Sonido, silenciar y favoritos en la Bandeja (spec bandeja-sonido-silenciar-favoritos)
- Decisión de la persona responsable: suena un tono al llegar un mensaje, y se puede silenciar todo, activar todo o silenciar un chat a la vez.
- Un chat silenciado no suena ni envía push, pero sigue en la lista con su número de no leídos. Opciones consideradas: solo apagar el tono (descartada: el push seguiría llegando y confunde).
- El interruptor general apaga tono y push de todos los chats de esa persona, y al activar todo los silencios por chat se conservan. Opción considerada: solo el tono dentro de la app (descartada).
- Favoritos: estrella por chat y «Favoritos» como opción del botón Listas, con contador; son de cada persona, distintos de Fijar.
- Propuestas por quien redactó la spec, pendientes de ratificar: duraciones 8 horas / 1 semana / siempre, tope de un tono por chat cada 5 s y uno general cada 2 s, tono único sin elegir.

## 2026-12-04 — Plan de sonido, silenciar y favoritos (plan bandeja-sonido-silenciar-favoritos)
- El silencio por chat y los favoritos viven en `ConversationUserState` (tres columnas nuevas: `favoritedAt`, `mutedUntil`, `mutedForever`), no en una tabla nueva. Se descartó guardar el silencio en el navegador: no acompaña a otro equipo ni puede frenar el push.
- El interruptor general es una clave más del catálogo de avisos (`silencio`, por defecto No), no una tabla ni una columna de vista. Así el servidor la lee con el mismo servicio de preferencias y la interfaz la muestra con las demás.
- El tono se genera en el navegador (sin archivo de sonido); la decisión de si suena es una función pura con tiempo inyectable para probarla.
- Si el detalle del chat no se puede pedir al decidir el tono, no suena (mejor callar que sonar sobre un chat que podría estar silenciado).
- La migración es aditiva (nivel 2 de `rsc risk`): requiere aprobación humana del merge.

## 2026-12-04 — Plantillas de Meta, parte 2 (spec plantillas-gestion)
- Permiso para gestionar plantillas: persona por persona, lo da el propietario o administrador en Equipo.
- Alcance: texto, pie, botones y encabezado con imagen, video o documento.
- Sin aviso automático de Meta: el estado se actualiza con el botón.
- Suposición a confirmar al aprobar la spec: la copia del archivo se guarda en la base de datos hasta que exista almacenamiento de adjuntos.

## 2026-12-04 — Plantillas: el archivo del encabezado se elige en cada envío

La persona responsable pidió que la imagen, el video o el documento de una plantilla no quede atado a ella. Meta lo permite: la muestra solo sirve para la revisión. Decisión: archivo fijo opcional por plantilla (se pone y se quita en Ajustes); sin él, se pide en cada envío; con él, se puede cambiar solo para un envío. Las automatizaciones y los recordatorios exigen archivo fijo. El archivo de un envío no se guarda en Redzy: se sube a WhatsApp y queda como adjunto del mensaje. Detalle en la [spec](specs/plantillas-gestion.md), criterios B27–B33.

## 2026-12-04 — Plantillas y canales más fáciles de usar (spec plantillas-canales-ux)
- Alcance elegido por la persona responsable: rediseño ordenado (mismo estilo visual, mejor organización), en tres entregas con base `desarrollo`.
- Plantillas se queda dentro de la pestaña Canales de Ajustes; no tiene pestaña propia.
- Las plantillas se muestran con su nombre en palabras normales («Seguimiento general») y el nombre de Meta en pequeño. Los datos se llaman «Dato 1», sin llaves.
- Las pruebas de navegador del selector simulan abierta la ventana de 24 h: los datos de demostración envejecen y, sin eso, fallan solas con el paso de los días.

## 2026-12-05 — Spec para las pruebas inestables del servidor (spec pruebas-inestables)
- La guarda de publicación marca la rama como riesgo 2 al compararla con `main` y exige spec. La persona responsable pidió escribirla; no se desactiva ni se rodea la guarda.

## 2026-12-05 — Difusiones: versión 2, envío masivo sencillo (spec difusiones)
- La persona responsable dejó la versión 1 (horario legal, cupo, tandas, pausas, bajas por palabra, costo): demasiado grande para ver un primer envío. Opciones vistas: seguir con la versión 1, recortarla a tres entregas, o reescribir el requerimiento. Eligió reescribirlo.
- Redzy no pone horarios ni restricciones a los envíos masivos: cada cliente responde por los suyos y lo confirma con una casilla obligatoria en cada envío. Cambia lo que piden DIF-2, DIF-3, DIF-4 y DIF-7 del PRD. Riesgos anotados en la spec: cupo diario de Meta, calidad del número y leyes 2300 y 1581.
- Los contactos de baja o bloqueados sí quedan fuera: es una marca que el cliente ya puso.
- El informe es un resumen general por fila (destinatarios, enviados, entregados, vistos, fallidos, respondieron). Sin lista por persona ni motivos en pantalla. Exportar la información de un masivo será una función aparte; el estado y el error de cada destinatario se guardan desde ya.
- Del código de la versión 1 se recupera el permiso y las tablas base; lo demás se quita en vez de dejarlo apagado (plan difusiones, §1).

## 2026-12-05 — Difusiones: asistente de cuatro pasos (T14)
- Plantillas por número: no hay una ruta que las liste por canal fuera de un chat, así que la pantalla usa `GET /api/templates` y deja las aprobadas, sin `unsupported`, de la cuenta de WhatsApp del número elegido (simulados: las de ejemplo; reales: las de su `wabaId`), la misma regla del servidor. El servidor vuelve a comprobarlo al enviar.
- El archivo de la cabecera sale de la biblioteca de la cuenta (`GET /api/library`, `POST /api/library` para subir uno nuevo), porque la difusión guarda un `mediaFileId`; el chat, en cambio, sube un archivo suelto.
- Fechas de los filtros: «antes de» = antes de que empiece ese día en Colombia; «después de» = desde que termina ese día. Programar manda `AAAA-MM-DDTHH:mm:00-05:00` (Colombia no tiene horario de verano), sin importar la zona del navegador.
- Sin borradores: el asistente solo guarda en memoria de la pantalla. Al salir con datos se avisa (botón Cancelar y `beforeunload`); los enlaces del menú no se interceptan.
- Llave de envío (`requestKey`): una por definición exacta (definición + hora); se repite en reintentos iguales y cambia si algo cambia o si el servidor dijo que la llave ya se usó.
- `ApiError` ahora trae el cuerpo de la respuesta (`body`) para leer cifras como el tope; nunca se muestra tal cual.

## 2026-12-06 — Difusiones: ronda de arreglos de la T14
- Una fecha de filtro escrita pero inválida (año de 5 cifras, antes de 2000, después de 2100, día que no existe) nunca se descarta en silencio: se avisa junto al campo («Revisa esta fecha») y el paso 3 no avanza. Los campos están acotados de 2000-01-01 a 2100-12-31.
- El resumen del último paso dice a quién va: «Audiencia: todos los contactos» (resaltado) o los filtros en palabras.
- Un filtro guardado que ya no existe (etiqueta borrada, responsable desactivado) se quita al ver la lista nueva y se avisa («Quitamos un filtro que ya no existe»). Al cambiar de cuenta activa el asistente empieza de cero (se remonta con la cuenta como clave).
- La casilla de responsabilidad vale solo para la difusión que se tenía a la vista al marcarla: si cambia cualquier dato de la definición, se desmarca.
- Errores: un 400 de validación nunca muestra el texto del servidor; un 404 o 422 de negocio sí, salvo que traiga claves internas (`body.2`, `header.x`, `variables`…), y entonces se usa una frase fija. Un 401 sin renovar dice «Tu sesión se cerró. Vuelve a entrar.».
- Reintento del mismo envío programado: si la firma coincide con la llave guardada, la pantalla no dice «ya pasó» por su cuenta; decide el servidor. «No se enviará dos veces» solo se promete si no se cambia nada.
- Cambiar de número reinicia siempre plantilla, datos y archivo.
- NO se hizo: avisar al salir por un enlace del menú. Next 16 solo da `onNavigate` en `<Link>`; no alcanza a `router.push` (paleta Ctrl K), al botón Atrás del navegador ni a los enlaces del celular (`mobile-nav.tsx`, `user-menu.tsx`, archivos de otra entrega). Un aviso a medias sería peor que ninguno; se dejó como está (Cancelar y cerrar o recargar sí avisan).

## 2026-12-06 — Difusiones v2, T16: carga de contactos por archivo (decisiones técnicas)
- **Teléfonos de un archivo.** País por defecto 57 (un móvil de 10 dígitos que empieza por 3 recibe el 57). Un fijo de 10 dígitos que empieza por 6 NO lo recibe: queda tal cual, sin país. Se acepta `3001234567.0` (Excel lo guardó como decimal) y la notación científica exacta (`3.001234567E9`); si perdiera dígitos, es inválido. Se quitan `+` del inicio, espacios (también duros), guiones, puntos y paréntesis; si queda algo que no es un dígito (letras, «ext 12», un `+` en medio, un decimal real como `.5`) el teléfono es inválido: nunca se inventa un número juntando dígitos sueltos. La regla vive en `classifyImportedPhone` y solo la usa la carga: la bandeja y WhatsApp siguen con `normalizePhone`.
- **Motivo de una celda inválida.** Un teléfono con letras o ilegible sale `NOT_LOADED` («no se pudo cargar»), igual que un contacto que el asesor no puede ver (M18). `NO_PHONE` es solo la celda vacía.
- **La carga NO emite `lead.tagged`.** Etiquetar a las 5 000 personas de una carga no debe lanzar 5 000 automatizaciones ni 5 000 avisos. La etiqueta se guarda por lotes (`personTag.createMany`). Sí se publica `contact.created` por cada contacto nuevo, en un solo lote (`EventsService.publishMany`).
- **Forma guardada de una fila.** `ContactImportRow.data` es un arreglo de textos por posición; los títulos viven una sola vez en `ContactImport.columns` (tope de 120 caracteres por título, sin repetidos). Evita que cada fila repita los títulos (200 títulos × 1 000 caracteres × 5 000 filas) y que un título como `__proto__` sea llave de nada. Tope del total guardado: 20 MB de texto; si pasa, 422 `IMPORT_TOO_MUCH_CONTENT`.
- **Confirmar.** Una sola confirmación a la vez por carga (candado de la base por carga); lo que escribe en la carga (personas de las filas, columnas, `confirmedAt`, auditoría) va en una transacción. Una segunda confirmación devuelve lo guardado (con las columnas que de verdad se usaron). La auditoría no lleva `created`: tras un reintento a medias no se puede saber cuántos contactos se crearon en el primer intento.
- **Vencimiento.** Las filas de una carga se borran a los 30 días (R24) salvo que una difusión programada la use (R41); las cargas nunca confirmadas de más de 30 días se borran enteras. El barrido corre una vez por hora. Confirmar una carga sin filas da 422 `IMPORT_EXPIRED`.
- **Pendiente de la persona responsable (M18).** Hoy los contactos nuevos se aceptan y los ajenos a un asesor salen `NOT_LOADED`; no se cambió.
- **Rol de quien subió.** `ContactImport` no guarda el rol de quien subió la carga; la restricción de un asesor se decide con su rol al confirmar. Si ascendió entre subir y confirmar, la restricción se pierde. Para cerrarlo haría falta una columna (migración); se deja propuesto.

## 2026-12-06 — Difusiones v2, T18: ronda final de la carga por archivo
- **Las cargas sin confirmar vencen a las 24 horas** (antes 30 días). Una carga que se leyó y nunca se confirmó se borra entera (ficha y filas) a las 24 h; el barrido corre cada hora, así que viven entre 24 y 25 h. Las filas de las cargas confirmadas siguen a 30 días (R24) y ninguna se toca si una difusión programada la usa (R41). Motivo: con 30 días, quitar el archivo antes de confirmar dejaba la carga contando en las 20 sin confirmar por persona durante un mes, sin ruta para liberarla. La constante se llama `UNCONFIRMED_IMPORT_TTL_HOURS`. El borrado repite `confirmedAt: null`: si una confirmación termina entre buscar y borrar, esa carga ya no es abandonada y se conserva. El texto de `IMPORT_TOO_MANY_PENDING` dice ahora «Se liberan solos en un día; si necesitas subir ya, avisa a soporte.»
- **Fila de espera de confirmaciones: 3 en total y 2 por cuenta.** `ImportQueue.run(accountId, tarea)`. Una cuenta con muchas cargas no deja afuera a las demás: quien espera de otra cuenta adelanta a los de una cuenta que ya tiene sus 2 lugares (por orden de llegada entre los que pueden entrar). Quien espera más de 60 s recibe 503 `IMPORT_BUSY`. La fila vive en cada proceso (no se comparte entre procesos); es un freno de conexiones de la base, no una cuota.
- **Descartar una carga pasa por el mismo ritmo que confirmar** (10 por minuto por persona, mismo cupo) antes de abrir ninguna transacción, y **no espera al candado**: usa `pg_try_advisory_xact_lock` y, si la carga se está confirmando, responde 409 `IMPORT_BUSY_CONFIRMING` al momento. Esperar retenía una conexión hasta el final de una confirmación que puede durar minutos. La pantalla ignora los errores del descarte, así que un 429 o un 409 no se le muestran a nadie; la carga se libera sola a las 24 h.
- **Las pruebas de tiempo del lector son relativas, no absolutas.** Un umbral de 1 000 ms falla en una máquina ocupada aunque el lector esté bien. Ahora cada ataque se mide a un tamaño y a otro 10 veces mayor (mejor de 3 corridas) y se exige que el tiempo suba menos de 40 veces (lineal ≈ 10×, cuadrático ≈ 100×); un techo de 10 s queda solo como red. La prueba de «cede el control al servidor» exige una respiración por cada 32 ms de trabajo, no un número fijo. Una prueba de la propia comparación comprueba que detecta un coste cuadrático y deja pasar uno lineal.
- **Las pruebas contra el servidor real de la carga usan teléfonos fijos** (rango inventado 57300000xxxx), así que los contactos se reutilizan entre corridas, y borran en `finally` la etiqueta «Carga e2e-…» con `DELETE /api/tags/:id`. No hay ruta para borrar contactos ni una carga confirmada: esas fichas quedan hasta que el barrido borre sus filas a los 30 días.

## 2026-12-06 — Difusiones v2, cierre de la entrega 5
- **M18 se queda como está** (decisión de la persona responsable). Un asesor que sube el teléfono de un contacto de otro asesor sigue viendo «no se pudo cargar», igual que un teléfono ilegible; las filas rechazadas siguen visibles para el asesor. *Por qué:* decir «ese contacto es de otro» revelaría quién es cliente de quién.
- **Solo se lee la primera hoja visible** de un `.xlsx`, y el lector no usa bibliotecas externas (menos superficie de ataque; los topes viven en un solo sitio).
- **El nombre del archivo se vuelve el nombre de la etiqueta** de la carga, visible para toda la cuenta.
- **La ficha de una carga confirmada se conserva** (cantidades y etiqueta); solo sus filas vencen a los 30 días.
- **Un gerente puede confirmar o descartar la carga de otra persona de su cuenta.** Pendiente de confirmar con la persona responsable.
- **Deuda de la entrega 3, ya aplicada y ahora escrita:** no hay borradores (se envía ahora o se programa; una programada solo se cancela); la difusión de un asesor llega solo a sus contactos; no se cambia el rol de una persona con difusiones programadas o enviándose; una difusión enviándose termina aunque se desactive a quien la creó; el tope de destinatarios es el límite de Meta, máximo 10 000, y 5 000 si no se puede leer.

## 2026-12-11 — Bandeja: siguiente mensaje programado (plan)
- **Se reutiliza `ScheduledReminder`** con un tipo nuevo `TEXT` y una columna `body`, en vez de una tabla nueva: un solo programador por minuto, mismo reclamo atómico y misma recuperación de envíos interrumpidos. Un índice único parcial garantiza un solo texto activo por conversación.
- **Tope de la hora:** cierre de la ventana de 24 h menos 2 minutos; el envío vuelve a revisar la ventana y que el cliente no haya escrito, y falla con nota si no se cumple.
- **El envío programado se comporta como una respuesta humana** (a nombre de quien lo programó, `clientId` `sm:<id>`, prefijo reservado).
- **La IA y las tareas viejas no cambian:** la tarea sugerida por la IA se muestra como borrador («Usar este texto») y las tareas abiertas siguen visibles; no se migra nada.

## 2026-12-11 — Bandeja: siguiente mensaje programado (programación)
- **La sugerencia de la IA no se copia como texto del cliente.** El resumen de la IA trae una «siguiente acción» escrita como instrucción para el asesor («Dar seguimiento con información de precios»). Copiarla al formulario sería mandarle al cliente una instrucción interna. La franja la sigue mostrando como la tarea sugerida, con el botón «Escribir el mensaje» que abre el formulario vacío. Cambia la redacción del plan («Usar este texto»); no cambia el criterio de la spec (la IA no programa nada por su cuenta). Pendiente de la persona responsable: si prefiere que la IA redacte un texto dirigido al cliente (otro cambio).
- **La cancelación por respuesta del cliente usa el evento `message.received`** (ya existente) en vez de una llamada directa desde Inbox: Reminders ya depende de Inbox y la regla 4 de la constitución prohíbe ciclos. El envío revisa `lastInboundAt` justo antes de mandar; esa revisión es la garantía y el evento solo hace que se vea al instante.
- **El envío programado reutiliza `sendFromUser`** con el alcance de quien lo programó (rol leído de su membresía activa), así hereda las mismas reglas de canal, ventana y efectos que una respuesta a mano, y el `clientId` `sm:<id>` evita el doble envío.
- **Quien programó y ya no está activo:** el mensaje no sale y queda como fallido con nota (no «cancelado»); el resultado es el mismo y así se ve.

## 2026-12-11 — Llamadas de WhatsApp, fase 1 (plan)
- **El audio va en el navegador, sin servidor de medios.** Meta manda su oferta de audio, el navegador arma la respuesta y el audio va directo entre ambos; el servidor del CRM solo pasa las órdenes (contestar, rechazar, colgar). Se descartó un servidor de audio propio: más control, pero otro servicio que operar en el VPS. Costo: la grabación de la fase 2 probablemente use la que ofrece Meta.
- **Contestar en dos pasos (`pre_accept`, luego `accept`)** con el mismo SDP, para no perder las primeras palabras, como recomienda Meta. Si en la prueba real da problemas, se contesta solo con `accept`.
- **El horario de llamadas vive en Meta**, por cuenta; el CRM lo lee y lo escribe en los ajustes del número. Evita dos copias que se desfasen.
- **La fila de la llamada en el chat es un `Message` de tipo `CALL`** y la tabla `Call` guarda el estado. Migración aditiva; es de nivel 2 y necesita aprobación humana.
- **Las llamadas que entran se asumen sin costo**, según la documentación de Meta y lo dicho por la persona responsable; se revisa en la cuenta de Meta tras la primera llamada real.

## 2026-12-11 — IA que aprende de las correcciones (plan)  (feature: ia-entrenamiento)
- **El producto es un ARM** (CRM con IA operativa bajo supervisión humana). Esta entrega es el paso 1 y 2 del orden aprobado: registro de correcciones y modo entrenamiento; la IA operativa revisora, los módulos operativos y la cadena de varios proveedores gratis (con Nemotron) son entregas aparte.
- **La sugerencia se enlaza al envío por conversación, no por un id en el cuerpo del envío.** Hay a lo sumo una pendiente por chat (índice único parcial). El módulo de IA se entera de lo enviado escuchando `message.sent` y leyendo el texto con `InboxService.messageForSystem`. Así Inbox no conoce a la IA (regla 4) y no cambia el contrato de envío. Costo: un texto sin relación se detecta por parecido bajo (umbral 0.3).
- **El parecido se mide con coeficiente de Dice sobre bigramas de caracteres** del texto normalizado: barato, sin dependencia nueva, tolera ediciones pequeñas.
- **Limitación aceptada:** al responder una persona, la IA se pausa en ese chat (ya existe), así que el entrenamiento mide la primera respuesta de cada chat y el botón «Sugerir».
- **Cambiar el modo = dueño y administración** (la ruta de configuración que ya existe); la gerencia lo ve.

## 2026-12-11 — Reintentos al guardar propuestas simultáneas  (feature: ia-entrenamiento, task: T004)
Context   — Una prueba con la base real mostró que 3 propuestas a la vez en el mismo chat chocaban con el índice de «una pendiente por chat» y fallaban con un solo reintento.
Options    — Un reintento; hasta 4 intentos; bloqueo explícito por chat.
Decision   — Hasta 4 intentos antes de dejar subir el error.
Why        — Cada choque deja pasar a otra petición; es lo más simple y la prueba real lo cubre.

## 2026-12-12 — Llamadas de WhatsApp, fase 1 (análisis)
- **No hay acceso por chat en el CRM:** solo cuenta y rol. El criterio «chat sin acceso» pasó a «persona de otra cuenta»; si algún día hay acceso por chat, el reparto del aviso lo respeta.
- **El aviso de llamada sin nadie conectado respeta «Silenciar todos los avisos»** y no tiene ajuste propio en la fase 1.
- **3 PR en vez de 6:** núcleo y horario, pantalla y registro, cierre y prueba real; cada uno se nota al probar.

## 2026-12-11 — Reparto del aviso, SDP reenviado y horario en Meta  (feature: llamadas-fase-1-entrantes, tasks: T010, T014, T018)
Context   — Al implementar la parte 1 hubo tres puntos que el plan dejaba abiertos.
Options    — (a) `destinatarios` devuelve un booleano de push o la lista de quién; (b) guardar el SDP de respuesta en el servidor o que el cliente lo reenvíe en `audio-conectado`; (c) guardar el horario en la base del CRM o leerlo y escribirlo en Meta.
Decision   — (a) lista `pushA`; (b) el cliente reenvía el SDP; (c) el horario vive en Meta para números reales (en los de prueba, en `settings.llamadas`).
Why        — (a) la parte 3 necesita saber a quién avisar; (b) no se guarda audio ni respuestas de más en el servidor; (c) Meta es quien decide si la llamada suena, una copia local podría contradecirla.

## 2026-12-11 — Qué se arregla ya y qué se deja a la parte 3 tras la revisión  (feature: llamadas-fase-1-entrantes, tasks: T021)
Context   — Los tres revisores de la parte 1 no hallaron bloqueantes pero sí defectos reales de reintentos, orden de avisos y cierres por tiempo.
Options    — (a) arreglar todo ahora, incluido el barrido de llamadas conectadas y el push sin nadie conectado; (b) arreglar lo que rompe la parte 1 y dejar a la parte 3 lo que ya estaba planeado allí.
Decision   — (b). Se arreglan los defectos propios de la parte 1. El barrido de 4 h, el corte por desconexión y el push sin nadie conectado siguen en T029–T031.
Why        — Esas piezas ya tienen tarea y prueba prevista en el plan; adelantarlas mezcla partes y agranda esta PR sin hacerla más visible.

## 2026-12-12 — El asesor y las llamadas: ver lo suyo, contestar como el aviso  (feature: llamadas-fase-1-entrantes, task: T021)
Context   — El revisor de seguridad notó que un asesor podía listar las llamadas de una persona que su ficha le niega, y contestar una llamada asignada a otro.
Options    — (a) limitar todo por asesor asignado; (b) limitar solo lo que se ve (la lista) y dejar contestar igual que el aviso (asignada si está conectada, si no todo el equipo).
Decision   — (b). `GET /calls/persona/:id` usa la misma regla de la ficha; contestar/rechazar siguen abiertos al equipo que escribe.
Why        — La especificación manda que, sin la persona asignada conectada, el aviso (y por tanto el poder contestar) sea de todo el equipo; limitar la API lo rompería. Mostrar historial sí debe respetar «el asesor ve solo lo suyo».

## 2026-12-13 — Seguimientos: descarte con aprobación, historial y festivos
Context   — La responsable pidió motivo y aprobación al descartar, historial de cambios, avisos de festivos y horario, y tarea fijada.
Options    — (a) historial en una tabla aparte o en la misma tarea; (b) aprobación para todos o solo para el asesor; (c) horario configurable por empresa o fijo por ahora.
Decision   — (a) columna `history` en la tarea, con los últimos 50 cambios; (b) solo el asesor pide aprobación: gerencia y administración descartan directo; (c) festivos de Colombia y horario fijo (lunes a viernes 8–18, sábado 8–13), que avisa pero no impide agendar. La tarea fijada es igual para todo el equipo.
Why        — Es lo más simple que cumple lo pedido; `businessHours` de la cuenta aún no tiene pantalla donde llenarse.

## 2026-12-13 — Etapa 01, plan Básico: IA por cuenta, cobro y aprobación de Meta
Context   — Al planear la etapa 01 (vender el plan Básico sin intervención del equipo) había que cerrar cómo arranca la IA de una cuenta nueva, cómo se cobra y qué depende de terceros. Documentos: [PRD](../producto/etapa-01-prd.md) y [Tareas](../producto/etapa-01-tareas.md).
Options    — IA: (a) solo llave de la plataforma para todas las cuentas; (b) solo llave propia de cada cliente; (c) IA de arranque de la plataforma con tope diario más llave propia opcional. Cobro: renovación con enlace manual cada mes o cobro recurrente de Bold.
Decision   — (c) para la IA: la cuenta nueva responde con la IA de arranque y el cliente puede conectar hasta tres llaves gratuitas propias. El plan cuesta 80.000 pesos al mes, con prueba de 5 días, cobro recurrente de Bold y bloqueo automático al vencer. La aprobación de Redzy en Meta (tarea B0, con video) se envía antes que todo lo demás.
Why        — Una sola llave gratuita de plataforma no alcanza para cien cuentas porque el cupo se reparte; solo llave propia deja la prueba de 5 días sin IA hasta que el cliente la configure. La persona responsable confirmó que Bold permite cobro recurrente y que Meta exige el video.
Coexistencia — La tarea B2 (coexistencia con la app del teléfono) chocaba con la regla 12 de la constitución («sin coexistencia»). La persona responsable aprobó permitirla el 2026-12-13 y la regla se enmendó (v1.2.0): solo la coexistencia oficial de Meta, nunca Baileys ni WhatsApp Web.
Pendiente  — Si la IA incluida pasa a llave de pago se decide con el uso de las primeras 10 cuentas.

## 2026-12-13 — Etapa 01: acompañamiento, soporte y documentos por módulos
Context   — La persona responsable pidió que el cliente nunca quede solo y que los documentos de la etapa fueran largos, didácticos y por módulos. Documentos: [PRD](../producto/etapa-01-prd.md) y [Tareas](../producto/etapa-01-tareas.md).
Decision   — Redzy, la mascota, da un tour de bienvenida opcional; hay videos de capacitación y un tutorial dentro de «Conectar WhatsApp»; un WhatsApp de asistencia del equipo está siempre a la vista, y al pagar el equipo crea un grupo de WhatsApp de soporte dedicado. Tareas nuevas: C4, C5, C6 y A7. Redzy asistente ejecuta solo lo que la plataforma ya permite hacer a mano. Cada tarea lleva su criterio de celular y toda pantalla cumple un estándar común (375 px y 1366 px).
Why        — El plan se vende sin intervención del equipo, así que la guía y el soporte tienen que estar dentro del producto. El grupo de soporte se crea a mano porque no se ha comprobado que WhatsApp permita crearlo de forma automática.
Fuente     — Los dos documentos y sus páginas se generan desde `02-DOCS/wiki/producto/etapa-01/datos.mjs` con `generar.mjs`; se edita ese archivo, no los generados.

## 2026-12-13 — Etapa 01: ingreso con Google y Facebook, y Meta en un solo frente
Context   — La página de ingreso ya muestra los botones de Google y Facebook, pero no están conectados (el propio código lo anota como «aún sin conexión»). La persona responsable pidió que funcionen y que todo lo de Meta lo lleve una sola persona.
Decision   — Tareas nuevas A8 (ingresar con Google) y A9 (ingresar con Facebook), en la tanda 2. Edwin lleva todo lo de Meta: aprobación de la aplicación (B0), conexión guiada de WhatsApp (B1) e ingreso con Facebook (A9). Para emparejar la carga, la auditoría (G2, G3), el administrador en celular (U8) y el botón web (E4) pasan a Diego; las llaves de IA de la plataforma (D6) a Juan Pablo; el soporte dedicado (A7) a Fabián.
Why        — El ingreso con Facebook y la conexión de WhatsApp usan la misma aplicación de Meta y la misma aprobación: repartirlos entre dos personas duplicaría el trámite.

## 2026-12-13 — C3: el flujo de primer contacto se lanza al momento
Context   — A quien nunca escribió solo se le puede escribir con una plantilla; un flujo con texto libre fallaría. Hasta ahora los flujos solo se podían programar desde el chat.
Options   — Lanzar al momento, ofreciendo solo flujos que empiezan con plantilla; o reutilizar «Programar».
Decision   — La persona responsable eligió «Lanzar ya». Solo se ofrecen flujos en los que todos los caminos llegan a una plantilla (que se pueda enviar sola por ese canal) sin texto libre ni esperas antes. Si la plantilla sale y un paso posterior falla, cuenta como iniciado y se avisa en el chat.
Why        — «Iniciar» significa ahora, y así no se ofrece un flujo que WhatsApp vaya a rechazar.

## 2026-12-13 — C6: cómo se muestra la ayuda por WhatsApp  (feature: c6-whatsapp-asistencia)
Context   — La ficha pide un botón fijo que abra WhatsApp y además un texto sobre el grupo de soporte.
Options    — (a) el botón salta directo a WhatsApp y el texto va en otra pantalla; (b) el botón abre un cuadrito con el enlace y el texto.
Decision   — (b). En celular sube desde abajo. El número se incrusta al compilar (`NEXT_PUBLIC_SOPORTE_WHATSAPP`) hasta que A7 lo deje cambiar desde el administrador.
Why        — El texto y el enlace del grupo quedan donde la persona pide ayuda, con un toque más.

## 2026-12-13 — U11: etapas de la ficha en celular  (feature: u11-etapas-ficha-celular)
Context   — En celular las etapas con nombre no caben en una fila y los textos se montan. La tarea pide ver «la etapa actual y el número de las demás».
Options    — (a) círculos numerados sin nombre; (b) un contador «+N». En el panel del Embudo en computador (angosto): solo círculos, o conservar los nombres.
Decision   — (a), elegido por la persona. En computador el panel conserva los nombres mientras quepan sin montarse (variante `con-nombres`); la persona dejó esa parte a criterio («como quede mejor»).
Why        — Con círculos se puede seguir moviendo de etapa de un toque. Como el número no dice el nombre, al mover sale un aviso con la etapa y en computador el nombre aparece al pasar el mouse.

## 2026-12-14 — D5: IA de arranque (tope por plan, cuenta interna, entrenamiento)
Context   — La IA de arranque usaba un tope único para todas las cuentas, caía a la IA de prueba si faltaban llaves en el servidor, no distinguía «tope agotado» de «IA caída» y la cuenta nueva nacía respondiendo sola.
Decision   — (1) La cuenta nueva nace en modo entrenamiento: la IA propone y una persona envía. (2) Tabla `PlanAiCap` (plan → tope diario) con un tope por plan; un plan sin fila usa `AI_PLATFORM_DAILY_CAP`. Plan Básico: 400 llamadas al día (decidido por la persona responsable; cálculo: máx. 50 chats al día, unas 6 a 8 respuestas por chat más etiquetas y resúmenes; se revisa con las primeras 10 cuentas). (3) Campo `Account.internalTeam`: solo esas cuentas pueden responder con la IA de prueba; a un cliente sin IA disponible se le avisa. (4) Si fallan los pasos propios de una cuenta, responde la IA de arranque. (5) El día del tope se cuenta con la zona horaria de la cuenta. (6) Al agotarse el tope el chat pasa a una persona con un aviso y el botón «Conectar mi IA». (7) Etiquetar y resumir un chat que atiende una persona no gasta tope (`AiUsage.countsForCap`); responder y sugerir sí.
Why        — El PRD (M10) pide IA real desde el primer chat, tope diario por plan, respaldo con la de arranque y que la IA de prueba nunca responda a un cliente real.
Pendiente  — Acordar con Edwin (A6) que `PlanAiCap` sea la tabla única que él hará editable; falta que el cliente vea y acepte que Gemini y OpenRouter gratis pueden usar sus conversaciones.

## 2026-12-14 — U1: sin IA de prueba en cuentas de clientes  (feature: u1-sin-ia-de-prueba)
Context   — D5 ya dejó la cadena vacía para una cuenta de cliente cuando el servidor no tiene llaves, pero quedaban puertas abiertas: se podía probar o guardar la IA de prueba a mano, la pantalla no decía nada con la cadena vacía y «Sugerir», «Resumir» y «Probar el agente» devolvían un error genérico.
Options    — (a) borrar la IA de prueba; (b) limitarla a cuentas internas y a pruebas; (c) dejarla y solo avisar.
Decision   — (b). La IA de prueba (`mock`) existe solo para cuentas internas: `probe()` y guardar pasos la rechazan en cuentas de cliente. Sin IA, la vista trae `noAiAvailable` y la pantalla dice «No hay IA disponible en esta cuenta»; las tres acciones del asesor responden 503 con un mensaje claro; el chat pasa a una persona y el análisis en segundo plano se omite sin fallar.
Why        — El PRD (M10) pide que la IA de prueba nunca responda a un cliente real y que, si no hay IA, la app lo diga con claridad en vez de responder mal.
Pendiente  — Acordar con Edwin (U2, D1) que ninguno de los dos borre `mock`: solo se limita a cuentas internas.

## 2026-12-14 — D6: llaves de IA de la plataforma desde el panel  (feature: d6-llaves-plataforma)
Context   — Las llaves de la IA de arranque solo se leían de variables del servidor; cambiarlas exigía tocar el servidor. Los proveedores preguntan por la llave sin esperar (`hasPlatformKey`).
Options    — (a) leer la base en cada llamada; (b) guardar en la base y mantener una copia descifrada en memoria; (c) dejar solo las variables del servidor.
Decision   — (b). Tabla `PlatformAiKey` (una fila por proveedor y puesto: principal o respaldo; cifrada AES-256-GCM; solo se guarda a la vista el final) y `PlatformAiKeyChange` (quién puso, quitó o probó cada llave; nunca guarda la llave). Orden de uso decidido por la persona responsable: llave principal del panel, respaldo del panel y, al final, la del servidor. La pausa por fallo ahora distingue la llave. Los topes por plan siguen en `PlanAiCap` (D5); D6 los edita desde `admin/ai/platform/plan-caps`.
Why        — El PRD (M15) pide que el equipo ponga, pruebe y cambie las llaves sin tocar el servidor, y que nunca se muestren completas (reglas 7 y 10).
Pendiente  — Acordar con Fabián (A7) que no cree otra tabla de ajustes de plataforma; con Edwin (A6) que los topes sigan en `PlanAiCap`; con Diego (U8, G3) la entrada en el menú del celular y el uso de `PlatformAiKeyChange` en la auditoría.

## 2026-12-14 — U7: un solo nombre, «Redzy»  (feature: u7-un-solo-nombre)
Context    — Convivían «Bot», «IA», «Agente» y «Redzy» para lo mismo. Las agencias pueden tener marca propia y cada cuenta puede ponerle nombre a su agente.
Options    — (a) las agencias con marca propia ven su marca; (b) todas ven «Redzy». Alcance: (c) solo bandeja, menú y pantalla de IA; (d) todo el producto.
Decision   — (b) y (d), elegidas por la persona responsable. No cambian: el nombre que la cuenta puso a su agente, «Bot» de los flujos automáticos, «IA» como tecnología (proveedores, llaves, gasto), el panel interno ni las páginas de ingreso y privacidad. Las notas ya guardadas conservan el texto viejo.
Why        — La tarea se da por hecha cuando la IA se llama Redzy en todo el producto.
Pendiente  — D1 y U9 (asistente Redzy con sitio fijo) deben decidir cómo conviven con la entrada «Redzy» del menú, que hoy abre la configuración de la IA.

## 2026-12-14 — D3: Conecta tu IA (guía de tres pasos, hasta tres llaves)  (feature: d3-conecta-tu-ia)
Context   — La pantalla de proveedores ya permitía elegir, pegar y probar llaves y encadenar hasta 5 pasos, pero una persona no técnica no sabía de dónde sacar la llave, el aviso de datos desaparecía al pegar una llave propia y la pantalla hablaba de modelos.
Options    — La guía cubre (a) solo los tres proveedores gratuitos (Groq, Gemini, OpenRouter) o (b) también OpenAI y Claude de pago.
Decision   — (a), elegido por la persona responsable; OpenAI y Claude siguen disponibles en la pantalla técnica, sin guía. La cadena pasa de 5 a 3 pasos (servidor y pantalla). La guía solo configura la cadena de atención al cliente: pone las llaves propias primero (con su id, para que el servidor conserve las ya guardadas), deja la gratuita de la plataforma de respaldo y nunca pasa de tres; la cadena de trabajo interno no se toca. Una llave propia de Gemini u OpenRouter también muestra el aviso de privacidad (no se sabe si la llave es gratuita) y la guía pide aceptarlo antes de guardar. «Volver a la IA incluida» deja la cadena gratuita de la plataforma. Sin migración ni cambio de cifrado.
Why        — El PRD (M10) pide que un cliente no técnico conecte hasta tres llaves gratuitas con una guía, las pruebe y vea su consumo sin términos técnicos; la regla 10 se mantiene (llaves cifradas y con máscara).
Pendiente  — Cambiar las ilustraciones de `frontend/public/guia-ia/` por capturas reales de cada proveedor; U6 pliega lo técnico en «Avanzado» y pasa el consumo a porcentaje del plan; las cuentas con más de 3 pasos guardados deben quitar los que sobran para volver a guardar.

## 2026-12-14 — A1: registro público y recuperación de contraseña  (feature: a1-registro-publico)
Context   — Las cuentas las creaba el operador a mano y no había servicio de correo. Abrir el registro a internet también abre a desconocidos todo lo que antes solo usaban cuentas creadas por el equipo.
Options    — Cuenta sin verificar en la tabla de usuarios, o registro pendiente aparte. Cuentas nuevas en la agencia Redzilla, o en una agencia propia. Verificar con un toque, o pidiendo la contraseña.
Decision   — (1) Correo por SMTP de Google Workspace con `@nestjs/mail`; `MailService` es el único camino de envío (A3 lo reutiliza). (2) Agencia «Redzy · Registro público»: los miembros de la agencia Redzilla no entran a esas cuentas. (3) Tabla `PendingSignup`: la cuenta no existe hasta verificar; la tabla de usuarios no se toca. (4) Verificar pide la contraseña elegida, para que nadie cree una cuenta con el correo de otro. (5) Aceptar una invitación con un usuario existente pide su contraseña (antes abría su sesión solo con el enlace). (6) Cambiar la contraseña borra todas las sesiones. (7) La cuenta, su dueño y sus valores por defecto se crean en una sola transacción. (8) En las cuentas registradas solas la invitación se envía por correo a la persona invitada y no se le muestra a quien invita (elegido por la persona responsable).
Why        — Lo confirmó la persona responsable (correo, agencia aparte, migración); (4), (5) y (7) salen de la revisión de seguridad y corrección.
Pendiente  — Los webhooks de automatizaciones aceptan cualquier dirección, también internas (ya existía; ahora lo puede configurar cualquiera). No hay tope global de correos ni de cuentas nuevas, y cada cuenta nueva puede gastar su tope diario de IA de la plataforma. El token de acceso ya emitido sigue hasta 15 minutos tras cambiar la contraseña. La cuenta nace en la prueba de 5 días de A2. C1 engancha la bienvenida en `entrarACuentaNueva`.

## 2026-12-14 — Etapa 01: Ayuda, nombre del asistente y barra del celular
Context   — Tres puntos que comparten varias tareas: dónde vive la ayuda (C1, C4, C5, C6, A7), cómo se llama la IA (U7, D3, U6) y qué hay en la barra del celular (D1, U9). Documento: [Tareas](../producto/etapa-01-tareas.md).
Decision   — Ayuda es una sección de la app, la crea C1, y el botón «Ayuda» de las barras es el acceso rápido que lleva a ella. En la app el asistente se llama «Redzy»; «IA incluida» y «Mi propia IA» solo se usan al elegir el motor. La barra del celular queda: Bandeja, Contactos, Redzy, Ayuda y Más. D1 pone el botón de Redzy en el puesto de Resumen, que se abre desde «Más»; U9 cambia «Perfil» por «Más».
Why        — Una sola sección de ayuda para todo lo que la llena, un nombre estable para el asistente, y la ayuda siempre a la vista en el celular.
Detalle    — No se borra el nombre que cada cuenta puso a su agente. Si las fichas de Tareas o el PRD dicen otra cosa, vale esta entrada.

## 2026-12-15 — U6: Pantalla de IA en lenguaje simple (consumo en porcentaje, lo técnico en «Avanzado»)  (feature: u6-ia-lenguaje-simple)
Context   — La pantalla de IA mostraba dólares, tokens, modelos y «Tope mensual (USD)» en el resumen, en «Probar el agente» y en el consumo. El servidor no daba el tope diario ni las llamadas de hoy.
Options    — Porcentaje (a) del tope diario de la IA incluida, calculado con llamadas, o (b) del mes, o (c) calculado con dólares. Con «Mi propia IA»: (1) sin barra y solo respuestas, (2) barra solo de la respaldo, (3) texto fijo.
Decision   — (a) y (1), elegidos por la persona responsable. Endpoint nuevo `GET /ai/daily-use` (dueño, administrador y gerente; solo de la cuenta activa) con llamadas de hoy, tope del plan, porcentaje y si hay llave propia; nunca usa dólares (un modelo sin precio cuesta 0 y el tope mensual puede estar vacío). Con llave propia dice «Sin tope de Redzy» y, si la IA incluida respondió de respaldo, lo avisa. Las pestañas conservan sus direcciones (`?pestana=proveedores` y `?pestana=consumo`) pero se llaman «Tu IA» y «Consumo». Proveedores, modelos, tokens y el tope mensual en dólares (que las cuentas ya fijadas conservan, sin migración) pasan a la sección plegable «Avanzado»; en celular se abre hacia abajo en la misma pantalla. El «Consumo IA» del administrador no cambia.
Why        — El PRD (M10) pide consumo en porcentaje del plan y lo técnico en «Avanzado», y el cliente no técnico no debe ver dólares ni tokens.
Pendiente  — Acordar con Fabián (U7) los nombres de las pestañas si cambian en `origin/desarrollo`.

## 2026-12-15 — D4: Preguntas sin respuesta (la IA guarda lo que no supo y la respuesta se vuelve lección por aprobar)  (feature: d4-preguntas-sin-respuesta)
Context   — La IA ya pasaba a una persona cuando no estaba segura, pero no guardaba qué preguntó el cliente ni había lista; `handoff` también salta por compra o queja, así que no sirve para saber cuándo «no supo».
Options    — Dictado: (a) el micrófono del teclado del celular o (b) un botón propio. Respuesta: (1) sin tope propio o (2) con un tope menor que el de una lección.
Decision   — (a) y (2), elegidos por la persona responsable (a) y por límite técnico (2). Campo nuevo y opcional `notSure` en la salida de la IA (los modelos gratis no fallan si no lo mandan), aparte de `handoff`; solo se guarda al responderle al cliente (modo «reply»), nunca en «analyze». Tabla nueva `AiUnansweredQuestion` (con `accountId`; una pendiente por chat y sin repetir la misma pregunta; hasta 200 pendientes por cuenta). Endpoints `GET /ai/questions`, `POST /ai/questions/:id/answer` y `/discard` (dueño, administrador y gerente; solo de la cuenta activa). La respuesta tiene hasta 180 caracteres: con la pregunta resumida («Si preguntan «…»: respuesta», sin correos ni teléfonos del cliente) cabe en los 300 de una lección; la lección nace «por aprobar» con origen nuevo `QUESTION` y no entra a la IA hasta que se apruebe. Migración `20261226090000_ia_preguntas_sin_respuesta` (aprobada por la persona responsable).
Why        — El PRD (M10) pide la lista de preguntas sin respuesta; las lecciones tienen tope de 300 caracteres, 20 activas y 2.000 en total, y las preguntas traen datos de clientes (regla 7).
Pendiente  — La pestaña no avisa con un número cuántas preguntas hay por responder; las preguntas resueltas solo se ven las últimas 20.

## 2026-12-15 — A3: Cobro de la suscripción con Bold  (feature: a3-cobro-bold)
Context   — «Pagar» abría WhatsApp, el precio estaba vacío y no había forma de confirmar un pago sin que una persona lo anotara.
Options    — Datos de pago (a) al terminar la prueba o (b) al registrarse. Recibo por correo (1) con el servicio que entregue A1 o (2) contratar uno ya.
Decision   — (a) y (1), elegidos por la persona responsable. Precio fijo de 80.000 COP al mes en el servidor (`billing.constants.ts`) y en la pantalla. Tabla nueva `SubscriptionPayment` (migración `20261227090000_a3_pagos_de_suscripcion`): un renglón por intento, con `reference` única que viaja a Bold y `boldEventId` único para no sumar dos meses por un aviso repetido. `POST /webhooks/bold` es público y sin límite como el de Meta; verifica `x-bold-signature` (HMAC-SHA256 del cuerpo en base64, sobre el cuerpo sin modificar) y falla cerrado sin `BOLD_SECRET_KEY` (obligatoria en producción; `BOLD_SANDBOX` solo fuera de producción). Solo el aviso verificado activa la cuenta: la vuelta del navegador solo muestra el estado. La activación pasa por `TenancyService.extendSubscription` (la demo pasa a «Básico»; un plan al día se renueva desde su fecha de corte). Un monto distinto no activa y queda en estado MISMATCH. Punto único para quien reaccione al pago: evento `billing.payment_confirmed` (con `primerPago`, para A7) y `billing.payment_failed`. El recibo por correo queda tras el token `RECEIPT_SENDER`, sin implementación hasta A1.
Why        — Regla 9 (verificar el origen), regla 11 (una sola vez por aviso) y regla 4 (el módulo de cobro no toca la tabla de cuentas).
Pendiente  — Confirmar con la documentación de Bold y llaves de pruebas: el formato exacto de la firma y del link de pago, y si el cobro recurrente existe en el producto contratado (hoy cada mes se paga con «Pagar»). Reintento automático y aviso por correo de un cobro fallido, con A1. A6 lista `SubscriptionPayment`; A7 escucha `billing.payment_confirmed`.

## 2026-12-15 — E1: Secuencias de seguimiento  (feature: e1-secuencias)
Context   — No había secuencias. Los flujos ya esperan y envían, pero no se detienen cuando el contacto responde, no miran la ventana de 24 h ni a quien pidió no recibir más, y apagar o editar uno afecta las esperas ya en cola.
Options    — Fuera de las 24 h cada paso: (a) lleva texto con una plantilla de respaldo o (b) usa solo plantillas. Guardado: (1) como flujos o (2) en tablas propias.
Decision   — (a) y (2), elegidos por la persona responsable (a) y por seguridad (2). Tablas nuevas `Sequence`, `SequenceStep` y `SequenceEnrollment` (migración `20261228090000_e1_secuencias`, solo tablas nuevas; índice único parcial: una inscripción activa por persona y secuencia). Sin trabajos en cola: un reloj de cada minuto (`SEQUENCES_CLOCK_ENABLED`) lee el estado de cada inscripción al momento de enviar, así que apagar o editar una secuencia nunca deja esperas viejas. Antes de cada envío revisa: secuencia encendida, que el contacto no haya escrito después de entrar (la parada segura; el aviso `message.received` la hace al instante), `optedOutAt`, bloqueado y `TenancyService.canSendAutomatically` (cuenta suspendida: se pausa y se reintenta cada hora, no se saca a nadie; es el punto donde engancha la revisión de A4). Entra a mano, por etiqueta (el reloj revisa quién la recibió después de encender, también en lote o al importar, que no emiten `lead.tagged`) o desde un flujo con el paso nuevo «Iniciar secuencia». No aparecen en «Iniciar con un flujo» ni en «Programar» del chat porque no son flujos. `chatForSequence` crea el chat sin ruido si el contacto no tiene. Rutas `/sequences` (dueño, administrador y gerente; solo de la cuenta activa).
Why        — Reglas 7 (cada cuenta ve lo suyo) y 4 (el módulo no toca tablas ajenas); la regla del PRD M8: una secuencia se detiene sola si el contacto responde y fuera de 24 h se usan plantillas aprobadas.
Pendiente  — Enganchar la revisión de «cuenta bloqueada» de A4 en `canSendAutomatically` cuando se fusione. Las plantillas con más de un dato o con archivo por elegir no se aceptan: la lista solo ofrece las válidas, y si una deja de serlo la inscripción falla con su motivo. Un contacto que escribe justo mientras sale un paso puede recibir ese mensaje.

## 2026-12-15 — E3 · Llaves de API y webhooks
- Eventos que el cliente puede elegir (decisión de la persona responsable: lista corta): mensaje recibido, contacto nuevo, cambio de etapa y, por ser del mismo tipo, oportunidad ganada y perdida. Los demás eventos internos no salen de Redzy.
- Cada webhook recibe su propio trabajo en la cola: si uno falla se reintenta solo ese y los demás no reciben el evento repetido.
- El secreto de firma de los webhooks nuevos se guarda cifrado (AES-256-GCM, regla 10) y se muestra una sola vez; los anteriores, que están en claro, se siguen leyendo igual y no se tocan.
- Las direcciones de los webhooks (y la acción «webhook» de los flujos) no pueden apuntar a redes internas: se revisa al guardar y otra vez al conectar, y no se siguen redirecciones.
- Un webhook se marca «fallando» tras 5 intentos fallidos seguidos y queda en la auditoría; no se apaga solo. Además llega un aviso push al propietario y a los administradores (respeta su silencio general; sin ajuste propio para no ampliar el catálogo de avisos), una sola vez por marca. Encenderlo de nuevo o cambiarle la dirección quita la marca.
- Migración nueva: tabla WebhookDelivery (registro de entregas, 30 días) y campos de salud en WebhookSubscription.

## 2026-12-15 — E2: Preguntas con botones en los flujos  (feature: e2-preguntas-botones)
Context   — Los flujos solo tenían salidas «sí» y «no», `OutboundMessage` no sabía enviar botones y el adaptador de WhatsApp leía el toque de un botón (`chosenId`) pero nada lo usaba. La respuesta también es un mensaje recibido: puede disparar otros flujos o hacer que la IA conteste encima.
Options    — Si el cliente escribe otra cosa en vez de tocar un botón: (a) sigue como «no respondió», (b) se repite la pregunta o (c) pasa a una persona.
Decision   — (a), elegida por la persona responsable. Paso nuevo «Preguntar» (`kind: 'question'`): texto, de 1 a 3 botones, dato del contacto donde se guarda y tiempo límite (1 a 1.440 minutos). Salidas: una por botón («btn:<id>») y «timeout». Límites de WhatsApp (botones de respuesta, confirmados en la documentación de Meta): 3 botones, título de hasta 20 caracteres y distinto en cada uno, texto de hasta 1024. Solo sale por WhatsApp y con la ventana de 24 h abierta (la de lo último que escribió la persona en cualquiera de sus chats); si no puede enviarse, el flujo sigue por «no respondió» y lo anota en el registro. Mensaje guardado como `INTERACTIVE` con `payload.kind = 'question'`. Migración `20261230090000_e2_preguntas_botones` (aprobada por la persona responsable): dos columnas nulas en `AutomationRun` (`awaitingNodeId`, `pending`) y un índice. Primero se anota la espera y después se envía, para que un toque rapidísimo ya encuentre dónde caer. Un solo camino: el toque, el texto libre y el tiempo límite cierran la espera con una sola actualización condicionada a `awaitingNodeId`; quien la gana sigue el flujo y los demás no hacen nada. Cada botón sale con el id `rz:q:<ejecución>:<paso>:<botón>`, así un toque tardío o de otra pregunta no mueve nada. Quién atiende la respuesta: si el flujo la esperaba, la atiende la pregunta y no corre ningún otro flujo con ella; la IA no contesta encima de ningún toque de botón de una pregunta (se reconoce por el prefijo del id, sin depender de qué evento llegue primero). Guardar: `IdentityService.setCustomField(accountId, personId, nombre, valor)` suma un solo dato con una instrucción SQL (no reemplaza el objeto, con la cuenta explícita y tope de 30 datos). «Iniciar con un flujo» (`primer-contacto.ts`) no ofrece un flujo con «Preguntar» antes de la plantilla; uno justo después de la plantilla se salta solo (sin ventana, sigue por «no respondió»). El simulador (`/dev/simulate/inbound`) acepta `buttonReply`. Lienzo y lista de pasos de U4 muestran una salida por botón y «No respondió».
Why        — PRD M8 (preguntas con botones), regla 7 (la cuenta va explícita en cada consulta y en el cierre de la espera), regla 4 (el motor guarda por `identity`, no por la tabla de personas) y regla 11 (un solo camino aunque lleguen dos eventos).
Pendiente  — Un toque tardío (después del tiempo límite) queda en el chat sin que la IA lo conteste: lo ve el equipo como cualquier mensaje. Si el servidor se apaga justo entre cerrar la espera y seguir el flujo, esa ejecución queda en «en curso» sin terminar. Los botones aún no existen en Instagram ni Messenger.
## 2026-12-16 — U12: Nombres sin repetir en automatizaciones  (feature: u12-nombres-automatizaciones)
Context   — «Usar plantilla» creaba el flujo con el nombre fijo de la plantilla y el servidor no miraba nombres repetidos, así que usarla dos veces dejaba dos flujos iguales. Las cuentas ya pueden tener nombres repetidos.
Options    — (a) La regla solo para las plantillas. (b) La regla para todo: crear y renombrar, con número al repetir. (c) Rechazar el repetido con un error. (d) Regla única en la base de datos.
Decision   — (b), elegida por la persona responsable. El servidor le agrega « (2)», « (3)»… al nombre que ya existe en la misma cuenta, al crear y al renombrar, sin importar mayúsculas ni espacios de los bordes, y recortando el nombre para no pasar de 80 caracteres. Al renombrar solo se comprueba si el nombre cambió: los flujos que ya estaban repetidos se siguen editando. «Usar plantilla» abre una hoja inferior (la de U4) con un nombre libre ya propuesto, para cambiarlo antes de crear.
Why        — Regla 7 (solo se miran los flujos de la misma cuenta). Se descartó (d) porque una regla única en la base fallaría al migrar cuentas que ya tienen nombres repetidos; se descartó (c) porque obliga a reintentar a una persona no técnica. Sin migración.
Pendiente  — Dos creaciones al mismo tiempo con el mismo nombre podrían, en teoría, quedar repetidas: no hay regla en la base que lo impida, y el costo (dos nombres iguales) es el mismo que ya existía.
## 2026-12-16 — A4: Bloqueo automático por falta de pago  (feature: a4-bloqueo-automatico)
Context   — El «suspendido» solo se calculaba en el navegador, con 3 días de gracia en planes de pago. El servidor no miraba la fecha: IA, flujos, secuencias, difusiones y recordatorios seguían activos con la cuenta vencida. `status = SUSPENDED` cierra todo, también pagar y desconectar, y dice «Contacta a tu agencia».
Options    — Mensajes que llegan a una cuenta bloqueada: (a) se guardan, (b) se descartan. Forma del bloqueo: (c) por fecha, calculado al momento, (d) una marca en la base que pone un reloj.
Decision   — (a) y (c), elegidas por la persona responsable (mensajes) y por el diseño (fecha). Una sola regla en `backend/src/modules/tenancy/cuenta-bloqueada.ts`: bloqueada si `planVenceEl` es igual o anterior a ahora, el mismo día, sin gracia ni en demo ni en planes de pago; sin fecha nunca; el administrador de plataforma nunca. `AccountGuard` responde 403 con código `CUENTA_BLOQUEADA` salvo en las rutas con `@PermitidoBloqueada()` (cuenta, suscripción, comprobantes, pagar, lista de canales y `PATCH channels/:id`). Con la cuenta bloqueada ese `PATCH` solo admite `{ status: 'DISCONNECTED' }` y sigue siendo de dueño y administrador. Se frenan en el servidor: la IA antes de llamar al modelo (`AiGatewayService.run` y el disparador de `AgentService`), los flujos (no arrancan y sus pasos en espera se posponen una hora sin perderse), las secuencias (misma `canSendAutomatically`), las difusiones (el motor se detiene sin dar filas por fallidas y las programadas esperan), los recordatorios y textos programados, la API pública, el tiempo real (el socket de una cuenta bloqueada no entra a la sala de la cuenta), los webhooks salientes (no salen datos a terceros y esos eventos no se reenvían al pagar) y, como último seguro, `ChannelsService.send`. En el cliente, el aviso del servidor (`CUENTA_BLOQUEADA`) y el reloj de la pestaña abierta también muestran la pantalla de bloqueo, sin esperar a recargar. La pantalla del cliente es una sola con Redzy: Pagar, Desconectar mi WhatsApp y Escribir a asistencia (`enlaceDeAyuda`). Al pagar, A3 deja una fecha nueva y la cuenta vuelve sola: no hay nada que reactivar.
Why        — Constitución 7 (el bloqueo se mira por cuenta) y el PRD M3 (bloquear el mismo día, sin tocar datos). Se descartó (d) porque necesita un proceso que falle o se retrase y una marca que desincronizar. Se descartó usar `SUSPENDED` porque cierra también pagar y desconectar. Los mensajes entrantes se siguen guardando para no perder clientes mientras la cuenta está en pausa.
Pendiente  — (1) Cuánto tiempo se guardan los datos de una cuenta bloqueada: sigue «por decidir» en el PRD; no hay borrado automático. (2) Una difusión programada cuya hora pasó durante el bloqueo sale cuando la cuenta paga, aunque sea tarde; hay que decidir si debe cancelarse. (3) «Desconectar» solo marca el canal; Meta sigue enviando mensajes a la dirección registrada, y se guardan. (4) La hora de corte es la de `planVenceEl` (mediodía UTC, 7:00 a. m. en Colombia): el «mismo día» empieza a esa hora. (5) Al desplegar, las cuentas con fecha vencida quedan bloqueadas de golpe y las sin fecha nunca; hay consultas para revisarlas en `deploy/README.md`. (6) Una difusión detenida por el bloqueo no se da por fallida al pagar: pagar toca la cuenta y se le da un día completo antes del cierre por falta de avance. (7) Si la cuenta vence justo en mitad de un grupo de envíos ya reclamado, esas filas fallan en vez de quedar pendientes (ventana de un instante). (8) Un mensaje que la IA no pudo contestar por el bloqueo no se reencola ni pasa a una persona al pagar; el cliente tiene que volver a escribir. (9) Las secuencias de E1 ya usan esta misma regla; si A2 (Edwin) agrega otras formas de seguimiento, deben preguntar a `canSendAutomatically`.
## 2026-12-16 — A5: Límites del plan  (feature: a5-limites-plan)
Context   — El plan Básico solo tenía tope diario de IA (`PlanAiCap`). Nada impedía conectar más números, invitar más personas ni crear más contactos, y la pantalla «Suscripción» no mostraba el uso.
Options    — Contacto activo: (a) todo contacto que existe, (b) con actividad en los últimos 90 días. Al llegar al tope de contactos: (c) bloquear también al que escribe, (d) dejar entrar su mensaje y frenar solo el alta a mano, la importación y la API. Dónde guardar los topes: (e) en el código o en variables, (f) tabla `PlanLimit` junto a `PlanAiCap`.
Decision   — (b), (d) y (f), elegidas por la persona responsable el 2026-12-16. Básico: 1 número, 3 personas, 5.000 contactos activos. Un contacto activo no está fusionado y se creó o tuvo conversación en los últimos 90 días. Personas = miembros activos + invitaciones pendientes y vigentes; los canales simulados no cuentan como número. `PlanLimitsService` (módulo `plan-limits`) cuenta, impide y avisa; lo llaman `ChannelsService.create`, `UsersService.invite` y `updateMember` (reactivar), y `IdentityService` en el alta manual, `POST v1/people` (ambos con `conTope`) y la importación (carga entera o nada). `resolvePerson` por un mensaje entrante nunca se frena. Reconectar un número existente va por `PATCH channels/:id` y no pide cupo. El error es 403 con `code: 'PLAN_LIMIT'`, el límite y un mensaje que dice qué se alcanzó y cómo seguir. `GET billing/limits` entrega el uso a las barras. Al 80 % se emite una vez `plan.limit_warning` (registro `PlanLimitAlert`, se reinicia cuando el uso baja) y `PushListener` avisa a propietario y administradores. Migración `20261231100000_a5_limites_del_plan`.
Why        — Regla 7 (todo se cuenta por cuenta), regla 4 (los demás módulos usan el servicio exportado) y PRD M2. Se descartó (c) porque perder la conversación de un cliente cuesta más que pasarse del tope; se descartó (e) porque A6 necesita una tabla para editarlos desde el administrador. Una cuenta que ya supera un tope no pierde nada: solo no puede agregar más.
Revisión   — Panel de 3 revisores (corrección, seguridad, pruebas) sobre 570d01d: sin bloqueantes. Corregido: el aviso del 80 % se reinicia al cruzar de nuevo el 80 % aunque nadie abra «Suscripción»; un correo invitado dos veces cuenta una persona y reenviar su invitación no pide cupo; el mensaje de tope de personas ya no promete cancelar invitaciones (no existe); un tope de 0 se ve lleno; pruebas más estrictas (contacto activo, invitaciones vigentes, reactivar, importar con filas ya existentes, mensaje entrante).
Pendiente  — (1) A6 (Edwin) debe editar `PlanLimit` (mismos nombres de columna); mientras no exista, se cambian en la base. Las cuentas «Demo» y cualquier plan sin fila usan los topes del Básico (confirmado por la persona responsable el 2026-12-16, junto con la aprobación de la migración). No hay cómo cancelar una invitación pendiente (vence a los 7 días). (2) El tope se revisa antes de crear, sin bloqueo entre dos altas simultáneas: puede pasarse por una o dos unidades. (3) Los mensajes entrantes pueden llevar la cuenta por encima del tope de contactos; el aviso del 80 % y la barra lo muestran. (4) El conteo de contactos activos consulta la base en cada alta cerca del tope; si pesa con muchas cuentas habrá que cachearlo. (5) Los avisos de nivel 100 % comparten el del 80 %: no hay un segundo aviso al llegar al tope.
## 2026-12-17 — C1: Ventana de bienvenida y sección «Ayuda»  (feature: c1-bienvenida)
Context   — Una cuenta nueva no sabía por dónde empezar y no había sección «Ayuda»: el botón de las barras abría una ventana. El aviso de instalar la app salía en el primer ingreso sin nada antes.
Options    — Cuándo sale la bienvenida: (a) una vez por cuenta, (b) una vez por persona. Dónde llevar «Agendar llamada gratis»: (c) a WhatsApp, (d) a un calendario de Google Meet. Cómo saber el primer ingreso: (e) con `lastLoginAt`, (f) con una marca propia.
Decision   — (b), (d) y (f), elegidas por la persona responsable el 2026-12-17. Columna `User.bienvenidaVistaAt` (migración `20270102100000_c1_bienvenida`, que da por vista a quien ya existe al desplegar). `POST /ayuda/bienvenida/vista` es de la persona (sin cuenta activa), solo toca su fila y no mueve la primera fecha; `GET /auth/me` informa `bienvenidaVista`. La ventana sale antes que el aviso de instalar (que espera a que se cierre), cerrarla de cualquier forma cuenta como «explorar», y no sale ni se da por vista con la cuenta bloqueada ni en `/suscripcion`. El asesor invitado ve una bienvenida más corta (sin llamada). El enlace de la llamada es `NEXT_PUBLIC_LLAMADA_URL` (https, se incrusta al compilar); sin él, el botón escribe por WhatsApp. «Hacer el tour» queda oculto (`TOUR_DISPONIBLE` en `frontend/src/features/bienvenida/tour.ts`) hasta C4. «Ayuda» es la página `/ayuda` (sigue abierta con la cuenta bloqueada); los botones de las barras son un enlace a ella y «Aprende» (C5) se movió allí.
Why        — Regla 7 (la marca es de la persona y ningún endpoint toca la de otra) y PRD M4 (la bienvenida sale una vez, antes del aviso de instalar). Se descartó (a) porque el asesor invitado nunca la vería; se descartó (e) porque `lastLoginAt` cambia en cada ingreso y no distingue el primero.
Pendiente  — (1) C4 debe poner `TOUR_DISPONIBLE = true` y conectar el botón. (2) Falta definir el enlace real del calendario en `NEXT_PUBLIC_LLAMADA_URL` al desplegar. (3) La prueba «Prueba vencida» de `prueba-de-5-dias.spec.ts` espera un redirect a `/suscripcion` que ya no existe desde A4: falla antes de C1.

## 2026-12-17 — B1: Conexión guiada de WhatsApp  (feature: b1-conexion-guiada)
Context   — Conectar un número pedía pegar a mano el ID del número y un token, y el servidor guardaba el token sin comprobarlo con Meta: se podía ver «Conectado» sin recibir mensajes. No había asistente de Meta, ni intercambio de código, ni registro del número, ni suscripción de la app a la cuenta de WhatsApp.
Options    — Quién paga los mensajes a Meta: (a) cada cliente con su medio de pago, (b) Redzy los factura con una línea de crédito. Números que ya usa la app del teléfono: (c) esperar a B2, (d) admitirlos ya con la coexistencia oficial.
Decision   — (a) y (d), elegidas por la persona responsable el 2026-12-17. Hoja «Conectar WhatsApp» (Ajustes → Canales) que abre el asistente oficial de Meta (SDK de Meta, `response_type: code`). El navegador solo recibe el código de un solo uso y la cuenta/número que Meta avisa; el servidor (`POST channels/whatsapp/guiada`, propietario y administrador) cambia el código por el token por POST (el secreto va en el cuerpo, nunca en una dirección), comprueba que el número es de esa cuenta de WhatsApp, lo registra con un PIN que genera Redzy (no en coexistencia, donde ya está registrado), suscribe la app a la cuenta (`subscribed_apps`) y solo entonces guarda. Si cualquier paso falla no se guarda nada. Token, cuenta y PIN van cifrados (regla 10) en `credentials`; el navegador nunca los recibe ni se muestran. El número visible se guarda solo con dígitos en `displayIdentifier` y el modo en `settings.mode` (`API` o `COEXISTENCE`, lo que diga Meta con `is_on_biz_app`) para B2, B3 y E4. Reconectar actualiza la misma fila y no pide cupo; un número que ya es de otra cuenta da 409 `NUMERO_EN_USO` sin decir cuál. `GET channels/whatsapp/guiada` entrega solo App ID, configuración y versión (públicos): la web no necesita variables nuevas al compilar. Sin migración. El formulario técnico queda igual hasta U3.
Why        — Reglas 7 (cada cuenta ve solo lo suyo), 9 y 10 (tokens cifrados, secreto fuera del navegador y de los registros) y 12 (solo API oficial, coexistencia oficial). El código de Meta dura minutos y vale una vez, así que el intercambio no puede ir en el navegador. Se descartó (b) porque obliga a Redzy a financiar y compartir su línea de crédito con cada cuenta; se descartó (c) porque separar a quien ya usa la app del teléfono deja a casi toda la gente fuera de la conexión guiada.
Revisión   — Panel de 3 revisores (corrección, seguridad, pruebas): sin bloqueantes de seguridad. Corregido: el PIN con que se registra el número es estable por número (derivado del secreto de la app) y se reutiliza el guardado al reconectar, para que un reintento tras un fallo no choque con el PIN ya puesto en Meta (código 133005); el dueño del número y el cupo se miran antes de registrar o suscribir; la coexistencia la decide solo Meta (`is_on_biz_app`), no el navegador; un número sin número visible no se guarda; el PIN no se borra al editar credenciales; el SDK de Meta se precarga para que el navegador no bloquee la ventana.
Pendiente  — (1) No se probó contra el Meta real: las pruebas usan un Meta de mentira. Hay que probarlo una vez con la app real (número nuevo y número en coexistencia) antes de anunciarlo. (2) La coexistencia no trae el historial ni los mensajes enviados desde el teléfono: es B2 (`smb_message_echoes`, `history`, `smb_app_state_sync`). (3) Meta marca v2 y v3 del asistente como retiradas (oct. 2026): la hoja manda `sessionInfoVersion: 3`; si Meta la rechaza hay que subirla. (4) El servidor no guarda cuándo vence el token; si Meta lo vence habrá que pedir reconectar. (5) Con varios números en una misma cuenta de WhatsApp y sin saber cuál, pide elegir con asistencia. (6) No hay «desconectar de Meta»: «Desconectar» solo marca el canal (A4).
## 2026-12-17 — A7: Soporte dedicado  (feature: a7-soporte-dedicado)
Context   — La ventana «Ayuda» ya mostraba «Abrir mi grupo de soporte» si la cuenta traía `grupoSoporteUrl`, pero el servidor no lo guardaba ni lo enviaba. El número de asistencia se fijaba al compilar y no había dónde cargar los videos de «Aprende» (C5).
Options    — Dónde guardar el grupo: (a) columna en `Account`, (b) tabla propia `SupportGroup` en un módulo nuevo `soporte`. Cuándo nace el pendiente: (c) al activarse la cuenta, (d) al confirmarse el primer pago (`primerPago` del evento `billing.payment_confirmed`). A quién se avisa: (e) a los miembros de una cuenta, (f) a cada administrador de plataforma, por usuario y a todos sus dispositivos.
Decision   — (b), (d) y (f). Migración `20270102090000_a7_soporte_dedicado` (aprobada por la persona responsable el 2026-12-17): `SupportGroup` (una fila por cuenta, PENDING/CREATED, enlace, quién y cuándo), `PlatformSetting` (hoy solo `soporte.whatsapp`) y `TrainingVideo` (título, tema, enlace, orden; sin cuenta). `SoporteModule` es una hoja (solo depende de Cuentas); el aviso vive en `SoporteAvisoListener` dentro de Notificaciones para no crear ciclos. `PushService.sendToUserEverywhere` avisa por usuario sin filtrar por cuenta, solo para el equipo de plataforma. El enlace de cada cuenta viaja en `/auth/me` como `grupoSoporteUrl` (solo el suyo y solo si el grupo está creado). Rutas: `/admin/soporte/*` (solo administradores de plataforma), `GET /soporte/asistencia` (pública: la usa el ingreso), `GET /ayuda/videos` (cualquier miembro, también con la cuenta bloqueada). El enlace debe empezar por `https://chat.whatsapp.com/`, el número tiene de 8 a 15 dígitos y los videos van por `https` (YouTube y Vimeo se ven dentro de la app; otros se abren como enlace). Todo cambio del equipo queda en auditoría con quién lo hizo (`AuditService.logPlatform`). El número del panel manda sobre `NEXT_PUBLIC_SOPORTE_WHATSAPP`, que queda de respaldo.
Why        — Regla 4 (el módulo no toca tablas de otro), regla 7 (el cliente solo recibe lo suyo) y PRD M15. Se descartó (a) porque mezcla un dato de soporte con la tabla de cuentas y A7 no debe tocar ese módulo; se descartó (c) porque el grupo es parte de lo que se paga, no de la activación.
Pendiente  — (1) Las cuentas que pagaron antes de A7 no tienen pendiente: se pueden crear a mano en la base o con un `INSERT` en `SupportGroup`. (2) El aviso al celular del equipo exige que cada persona haya activado los avisos desde el celular (en cualquier cuenta) y que el servidor tenga las llaves VAPID. (3) El aviso no respeta «Silenciar» de cada cuenta porque es una tarea de operación, no un chat. (4) La sección «Ayuda» de C1 debe mover el enlace y «Aprende» tal como están hoy en `BotonAyuda`; el contrato (`grupoSoporteUrl`, `GET /ayuda/videos`) no cambia.

## 2026-12-17 — A6: Control de cuentas y pagos  (feature: a6-control-cuentas)
Context   — «Empresas» solo cambiaba plan, periodo y fecha, y activaba o suspendía con un interruptor sin dejar motivo ni autor. El estado (demo, vence, suspendido) se calculaba solo en la web.
Options    — «Activar» a mano: (a) un mes fijo, (b) hasta la fecha que escriba la persona. Qué es «bloqueada»: (c) `SUSPENDED`, (d) la cuenta vencida de A4.
Decision   — (b), elegida por la persona responsable el 2026-12-17, y (d): `SUSPENDED` corta la app y la API pública y no deja pagar. Estados que muestra el panel: en prueba, activa, vencida (la bloqueada por falta de pago) y suspendida (a mano). Las tres acciones (`POST admin/accounts/:id/suspender | extender-prueba | activar`) piden motivo (mínimo 5 letras) y guardan en `AuditLog`, con `logPlatform`, quién, qué cuenta y por qué. Se retiró `PATCH admin/accounts/:id/status`: dejaba suspender sin motivo ni autor. Los pagos salen de `SubscriptionPayment`; los límites, de `PlanLimit` (A5); el tope de IA sigue en `PlanAiCap`.
Why        — Regla 7 (toda ruta nueva prueba que otra cuenta no entra) y la auditoría que leerá G3. Se descartó (a) porque no sirve para pagos de varios meses ni cortesías, y (c) porque cortaría el pago.
Precio y límites — Migración `20270103090000_a6_precio_del_plan` (aprobada por la persona responsable el 2026-12-17): `PlanLimit.monthlyPriceCop` (entero, vacío = por definir) y el Básico queda en 80.000, el valor que ya se cobraba. `PlanCatalogService` (módulo de límites) lista y guarda planes (`GET admin/plans`, `PUT admin/plans/:plan`, solo operador, con auditoría de antes y después); la Demo no se edita y paga el precio del Básico. «Pagar» y «Suscripción» leen el precio de ahí; un plan sin precio no se cobra (409), en vez de cobrar un valor inventado.
Pendiente  — (1) Las rutas `plan`, `plan-vence` y `plan-periodo` siguen sin autor ni motivo en la auditoría. (2) El precio del Profesional sigue por definir hasta que el equipo lo escriba.

## 2026-12-17 — D1: Asistente Redzy, versión 1  (feature: d1-asistente-redzy)

Decisión   — Redzy (el asistente) propone una lista cerrada de acciones y el servidor las resuelve, muestra la vista previa y solo tras el «Sí, hazlo» las ejecuta con los servicios y los roles de quien pide. (1) Difusión en borrador: Redzy deja el asistente de difusión ya lleno (nombre y etiqueta de audiencia); no hay borradores reales ni tabla nueva. (2) Voz: dictado del navegador o del teclado del celular; no se transcribe audio en el servidor. (3) Consumo: reusa la tarea de IA «Resumir» (papel interno), sin migración; su gasto se mezcla con el de los resúmenes. (4) Botón de Redzy: en la barra de arriba (computador y tableta), en el puesto de Resumen de la barra del celular (Resumen queda dentro de «Perfil») y como botón redondo de 44 px en la cabecera del chat en celular. (5) Poses: se reusan las que ya existen (saluda, trabaja, celebra, atiende); no se generan nuevas. (6) Quién elige a quiénes etiquetar: una etiqueta que ya existe (la búsqueda solo mira nombre y teléfono, nunca lo que dijo el cliente); sin filtro avisa «son todos tus contactos».
Opciones   — Borradores reales de difusión (tabla y migración), transcribir el audio en el servidor, tarea de IA nueva para medir el consumo (migración): descartadas para esta versión por salirse de «usar solo funciones que ya existen» y por pedir migración.
Why        — Ficha D1 y módulo M9 del PRD: Redzy no crea funciones nuevas y actúa con los permisos de quien se lo pide. Regla 7: toda ruta nueva prueba que otra cuenta no entra.
Pendiente  — (1) Confirmar con Juan Pablo que lo que gasta Redzy cuente contra el tope diario del plan (hoy cuenta). (2) Programar un mensaje (a un solo chat, texto libre, ventana abierta) y sugerir plantilla entran en una segunda entrega de la misma tarea; el texto libre a quien no ha escrito se rechaza y se pide plantilla. (3) La cabecera del chat a 375 px ya recortaba el teléfono; con el botón de Redzy recorta más: lo resuelven quienes tocan esa barra (C4, U9). (4) Registro y deshacer son D2.

## 2026-12-17 — A8: Ingresar con Google  (feature: a8-ingreso-google)

Context    — El botón «Google» del ingreso solo avisaba «muy pronto» y `User.passwordHash` era obligatorio.
Options    — Dónde guardar con qué cuenta de Google entra cada persona: (a) una columna `googleSub` en `User`, (b) tabla `AuthIdentity` (proveedor + identificador), que Facebook (A9) reusa. Cuenta nueva: (c) usar el nombre de la persona como nombre del negocio, (d) pedir el nombre del negocio en un paso corto. Contraseña después: (e) fijarla directo desde el Perfil, (f) reusar el enlace por correo de «Crear contraseña nueva». Verificación del token: (g) validar la firma con las llaves públicas de Google, (h) validar sus datos (emisor, destinatario, vencimiento, nonce, correo verificado), porque llega directo desde Google por una conexión segura.
Decision   — (b), (d) —aprobado por la persona responsable el 2026-12-17: «lo recomendado y luego se pueda cambiar el nombre», que ya existe en Ajustes—, (f) y (h) (OpenID Connect Core, 3.1.3.7). Migración `20270103100000_a8_ingreso_google` (aprobada el 2026-12-17): `User.passwordHash` opcional, `AuthIdentity` y `PendingGoogleSignup` (de un solo uso, 15 minutos). Rutas: `GET /auth/google/start`, `GET /auth/google/callback`, `POST /auth/google/pending`, `POST /auth/google/complete`. La vuelta usa `state`, `nonce` y PKCE guardados en una cookie `httpOnly` de 10 minutos, y termina siempre en pantallas fijas de Redzy (`/ingreso/google`, `/registro/google`, `/login`, `/registro`), nunca en una dirección recibida. Se une por el identificador de Google y, la primera vez, por el correo en minúsculas y solo si Google lo da por verificado; un registro pendiente por correo y contraseña con ese correo se descarta. Si el correo ya está unido a otra cuenta de Google no se da acceso (`otra-cuenta`). `/auth/me` suma `tienePassword` y `conGoogle`. Fuera de producción, `GOOGLE_OAUTH_BASE_URL` apunta a un Google falso para las pruebas; en producción se ignora.
Why        — Regla 5 (autenticación y migración: aprobación humana), regla 7 (cada endpoint nuevo prueba que otra cuenta no entra) y regla 9 (nada entra sin verificar su origen). Se descartó (a) porque cada proveedor nuevo pediría otra columna; se descartó (e) porque una sesión robada podría fijar una contraseña.
Pendiente  — (1) La persona responsable crea el cliente OAuth en Google Cloud y carga `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` en Dokploy (ver `deploy/README.md`); sin ellos el botón avisa «no disponible». (2) Pasar la app de Google de «Pruebas» a «En producción» antes de abrirla al público. (3) Quien tiene una cuenta de Google de un dominio de trabajo entra con el correo que ese dominio le dio por verificado: es el riesgo habitual del ingreso con Google. (4) El selector de cuentas del teléfono es de Google y no se prueba en automático.

## 2026-12-18 — A9: Ingresar con Facebook  (feature: a9-ingreso-facebook)

Context    — El botón «Facebook» solo avisaba «muy pronto». Facebook no dice si el correo que entrega está verificado, y puede no entregar ninguno.
Options    — Primer ingreso: (a) unir o crear por el correo de Facebook, como Google; (b) pedir el correo y confirmarlo con un enlace al buzón; (c) pedir el correo y confirmarlo con un código de 6 números que se escribe en la misma pantalla. Dónde guardar el ingreso pendiente: (d) en un token firmado sin tabla, (e) tabla propia.
Decision   — (c) y (e), aprobados por la persona responsable el 2026-12-18. Migración `20270104090000_a9_ingreso_facebook`: tabla `PendingFacebookSignup` (15 minutos, un solo uso; código con 10 minutos, 3 envíos y 5 intentos). La identidad se guarda en `AuthIdentity` con `provider='facebook'` (sin cambios de tabla). Los topes de códigos e intentos cuentan por correo y sobreviven a volver a entrar (hallazgo de la revisión de seguridad: antes se reiniciaban). Rutas: `GET /auth/facebook/start`, `GET /auth/facebook/callback`, `POST /auth/facebook/pending`, `/code`, `/confirm`. Pide solo `public_profile,email` con la misma aplicación de Meta que WhatsApp (`META_APP_ID`, `META_APP_SECRET`); sin variables nuevas en producción. Fuera de producción, `FACEBOOK_OAUTH_BASE_URL` apunta a un Facebook falso. «Dar permiso una sola vez» no es posible: ingreso y conexión de WhatsApp son dos permisos distintos de Meta.
Why        — Reglas 5, 7 y 9. Se descartó (a) porque permite crear o tomar la cuenta de otra persona con un correo sin verificar; (b) porque quien abra el enlace de otro uniría sin saberlo la cuenta de Facebook del atacante a la suya; (d) porque no permite contar intentos ni gastar el código.
Pendiente  — (1) Activar «Inicio de sesión con Facebook» en la app de Meta y registrar `<APP_URL>/api/auth/facebook/callback`, la política de privacidad y las instrucciones de eliminación (ver `deploy/README.md`). (2) Pasar la app de Meta a «Activo» para abrirla al público. (3) Meta también acepta un aviso automático de eliminación de datos; hoy hay instrucciones por correo en `/privacidad#eliminacion`, que Meta acepta. (4) La pantalla de permiso y abrir la app de Facebook en el teléfono no se prueban en automático. (5) El código sale por correo: en producción necesita el SMTP configurado.

## 2026-12-18 — D2: Registro y deshacer de Redzy  (feature: d2-registro-deshacer)

Contexto   — Redzy ya ejecutaba acciones (D1), pero solo dejaba una línea suelta en la auditoría (tipo, cuántos, quién), sin a quiénes tocó ni cómo estaban, así que nada se podía deshacer. Las acciones en lote devuelven solo cuántos cambiaron, y mover en lote borra además el motivo de pérdida y la fecha de cierre.
Opciones   — Quién deshace: (a) solo quien la aprobó, (b) quien la aprobó o el dueño/administrador, (c) cualquiera con el mismo cargo. Plazo: (d) 24 horas, (e) 7 días, (f) sin límite. Dónde guardar: (g) ampliar `AuditLog`, (h) tabla propia `RedzyAction`.
Decisión   — (b) y (e), elegidas por la persona responsable el 2026-12-17, y (h). Migración `20270104090000_d2_registro_de_redzy` (aprobada por la persona responsable el 2026-12-17): tabla nueva `RedzyAction` (cuenta, tipo, título en pasado, a cuántos afectó, quién aprobó, si es reversible, estado, quién y cuándo la deshizo, cuántos volvieron y lo necesario para deshacer). Es el único registro de acciones de Redzy: lo leen la lista «Lo que hizo Redzy», la auditoría (G2) y los informes (G1); cada acción además deja su línea de siempre en `AuditLog` (`redzy.action.executed` y `redzy.action.undone`, con el id de la acción como entidad). Deshacer solo devuelve lo que sigue como Redzy lo dejó: etiquetas puestas por esa persona desde esa acción; oportunidades que siguen en la etapa a la que Redzy las llevó con la misma marca de entrada (se restauran fecha de entrada, fecha de cierre y motivo de pérdida); seguimiento todavía pendiente; mensaje programado todavía pendiente. Lo que alguien cambió después se queda como lo dejó y se avisa («volvieron 2 de 3»); si no queda nada por devolver, responde 409 y la acción sigue como estaba. Al deshacer un mensaje programado vuelven el programado que había reemplazado (si su hora no ha pasado) y la «siguiente acción» del chat que se había descartado (si nadie abrió otra).
Why        — Regla 7 (toda ruta nueva prueba que otra cuenta no entra) y la regla del PRD M9: toda acción queda anotada con quién la aprobó y lo que no se puede deshacer se avisa antes. Se descartó (g) porque `AuditLog` no guarda ids de a quiénes se tocó ni su estado anterior y G2 necesita leer un registro limpio; (a) porque el dueño necesita poder corregir lo de su equipo; (f) para no pisar cambios muy posteriores.
No se deshace — Un mensaje que ya salió (la vista previa de «programar un mensaje» lo avisa antes del «sí»). Acciones de más de 5.000 oportunidades (quedan anotadas sin botón). Etiquetar y mover desde Redzy usan el lote, que no dispara flujos; si más adelante se hace de a uno, lo que un flujo ya envió no se podrá recoger y habrá que avisarlo.
Pendiente  — (1) Diego (G2) y Juan Pablo (G1) deben confirmar que los campos de `RedzyAction` les alcanzan: otro campo es una migración pequeña. (2) «Programar» una difusión y armar un flujo solo abren una pantalla ya llena (D1): no tienen nada que deshacer. (3) Borradores: Redzy no los crea todavía, así que el «Deshacer» de borradores de la ficha no aplica hasta que existan.

## 2026-12-18 — C2: Primeros pasos  (feature: c2-primeros-pasos)

Contexto   — El Resumen no decía a una cuenta nueva por dónde empezar. Cuatro de los cinco pasos se pueden calcular con datos que ya existen; «revisar la IA» y «conocer a Redzy» no dejan huella, y el tour (C4) aún no existe.
Opciones   — «Conocer a Redzy» mientras no haya tour: (a) al abrir la pantalla de IA, (b) dejarlo fuera de la lista hasta C4. Dónde guardar lo que no se calcula: (c) un campo de fecha por paso, (d) un solo campo.
Decisión   — (a) y (d), aprobadas por la persona responsable el 2026-12-18. Migración `20270105090000_c2_primeros_pasos` (aprobada el mismo día): `Account.primerosPasosActivos` (falso por defecto; se enciende al crear la cuenta, así las actuales no ven la lista) y `Account.iaRevisadaAt`. Rutas `GET /ayuda/primeros-pasos` y `POST /ayuda/primeros-pasos/ia`. Solo propietario y administrador ven y cumplen los pasos.
Why        — Evita mostrar a cuentas ya configuradas una lista que no les toca (PRD M4) y no pone un paso que nadie puede cumplir. Un solo campo porque los dos pasos se cumplen con el mismo gesto.
Segunda decisión (2026-12-18) — Qué pasa si, ya completa, un paso deja de cumplirse (p. ej. se desconecta el WhatsApp): (e) la lista reaparece, (f) no vuelve a salir. Elegida (f) por la persona responsable, porque la ficha dice que desaparece al completarse. Migración `20270105100000_c2_primeros_pasos_completados` (aprobada el mismo día): `Account.primerosPasosCompletadosAt`, que el servidor anota la primera vez que están los cinco pasos.
Pendiente  — Con C4: «conocer a Redzy» pasa a cumplirse al terminar o saltar el tour, con su propio campo.

## 2026-12-19 — G2: Auditoría de la cuenta  (feature: g2-auditoria-cuenta)

Contexto   — `AuditLog` solo guardaba quién (si había sesión) y qué; sin sesión quedaba sin cuenta ni autor, y lo que etiqueta la IA o hace un flujo (etiquetas, cambio de etapa) no se anotaba. Las etiquetas de los flujos se guardan como puestas por la IA (`TagSource.AI`), así que mirar la etiqueta no sirve para distinguir una de otra. Saber si fue persona, IA, Redzy o automático necesita un dato nuevo.
Opciones   — (a) Deducirlo del nombre de la acción y de un marcador dentro de `diff`; (b) columnas nuevas en `AuditLog`. Para Redzy: (c) leer `RedzyAction`; (d) leer su línea de `AuditLog`.
Decisión   — (b) y (d), aprobadas por la persona responsable el 2026-12-19. Migración `20270106090000_g2_auditoria_cuenta`: `AuditLog.actorKind` (`USER`, `AI`, `REDZY`, `AUTOMATION`, `PLATFORM`; por defecto `USER`), `sourceId` y `sourceName` (el flujo o la difusión que originó una acción automática, con su nombre al hacerla, para no cruzar módulos al nombrarlo) e índice `(accountId, actorId, createdAt)`. Lo ya guardado se rellena: sin autor y con cuenta = `AUTOMATION`; `redzy.action.executed` = `REDZY`; lo del equipo de la plataforma = `PLATFORM`. No se crea otro registro para Redzy: su línea de `AuditLog` ahora lleva el título de la acción y `actorId` es quien la aprobó (D2 sigue siendo la fuente de «Deshacer»). `GET /audit` (dueño y administrador): por cuenta, páginas con cursor `(createdAt, id)`, filtros por persona, quién, tipo de acción y fechas; devuelve frases ya hechas, nunca el `diff` (puede traer datos personales o ajustes completos). Lo del equipo de la plataforma (`PLATFORM`) no aparece: es de G3. La IA (etiquetas del agente y precalificación) y los flujos (etiquetar, cambiar de etapa) se anotan con `logFor` y su origen.
Why        — Reglas 5 (migración aprobada), 7 (cada consulta filtra por cuenta y trae su prueba de que otra no entra) y 15. Se descartó (a) porque filtrar por quién o por tipo sobre un campo dentro de JSON no usa índice y ensucia el `diff`; (c) porque el registro de Redzy ya vive en `AuditLog` y se vería dos veces.
Pendiente  — (1) No se anotan aún otras acciones de la IA (respuestas, resúmenes) ni los cambios de chat (`AssignmentLog`). (2) Las filas antiguas sin `diff` útil se muestran en genérico («hizo un cambio»). (3) El «motivo» y el «aprobó» de G3 (equipo de Redzy sobre cada cuenta) usarán `PLATFORM`.

## 2026-12-19 — G3: Auditoría del administrador  (feature: g3-auditoria-admin)

Contexto   — El equipo de Redzy ya anotaba suspender, activar y extender prueba, pero crear cuenta y los cambios de plan, fecha y periodo se anotaban sin autor (las rutas /admin no abren cuenta), el estado de la agencia no se anotaba y «Entrar» solo cambiaba de cuenta en el navegador. No había dónde consultarlo.
Opciones   — ¿El dueño de la cuenta ve lo que hizo el equipo? (a) sí, todo; (b) sí, solo lo que cambia su servicio; (c) no, es del panel interno. Cómo exigir el motivo al entrar: (d) solo la web; (e) el servidor, con una entrada anotada reciente (8 horas). Dónde distinguir lo del equipo: (f) campo nuevo (migración); (g) guardar sin `accountId` y reconocer por la lista de acciones.
Decisión   — (c), (e) y (g), elegidas por la persona responsable el 2026-12-19 (la primera). Las acciones del equipo se guardan con autor y SIN `accountId` (la cuenta queda en `entityId`), así la auditoría de la cuenta (G2) no las ve; las anotaciones viejas que sí traen `accountId` se reconocen con `ACCIONES_DEL_EQUIPO` y G2 debe dejarlas fuera. Sin migración. `AccountGuard` y el tiempo real no dejan pasar al operador que no es miembro sin un `account.entered` suyo de las últimas 8 horas (`ENTRADA_SIN_MOTIVO`); el selector de la barra lateral y «Entrar» piden el motivo. `/me` marca `porOperador` en las cuentas a las que entra por ser del equipo. Las llaves de IA se leen de `PlatformAiKeyChange` (no se anotan dos veces).
Why        — Reglas 5 y 7 y el PRD M15 («el equipo no entra a los chats de una cuenta sin que quede registro»). Un campo nuevo habría pedido migración sin ganar nada: la lista de acciones basta.
Pendiente  — (1) G2 debe excluir `ACCIONES_DEL_EQUIPO` de su consulta por cuenta. (2) El tope por plan (`plan-caps`) y las llaves propias de cada cuenta siguen sin anotarse (el módulo `ai` no usa la auditoría). (3) Edwin y Fabián: toda acción nueva de administrador debe pasar su autor a `logPlatform`.

## 2026-12-19 — B3: Comprobar recepción  (feature: b3-comprobar-recepcion)

Contexto   — El cliente no tenía forma de saber si su número recibe mensajes ni un enlace o QR para compartirlo. El «hola» de prueba, si entrara como cualquier mensaje, crearía contacto, chat y venta en el embudo y podría despertar a la IA y a los flujos.
Opciones   — El «hola» de prueba: (a) entra normal; (b) queda en silencio. Dónde se guarda la prueba en curso: (c) tabla nueva, (d) los ajustes del canal. Dónde se dibuja el QR: (e) en el servidor, (f) en el navegador, (g) un servicio externo.
Decisión   — (b), elegida por la persona responsable el 2026-12-19; (d) para no tocar la base; (f) con la librería `qrcode` (nueva dependencia del frontend, aprobada con la tarea). «Probar mi número» da un código de cuatro cifras («hola 4821») y espera hasta 3 minutos. El mensaje solo cuenta si es de texto, de esa cuenta, de ese canal, con ese código y posterior al botón (se perdonan 5 s de diferencia de reloj). El procesador de entrantes lo descarta antes de reconocer a la persona: no hay contacto, chat ni venta, y no corren IA ni flujos. Rutas nuevas, solo propietario, administrador y gerente de esa cuenta (otra cuenta recibe 404): `GET /channels/:id/compartir`, `POST` y `GET /channels/:id/prueba-recepcion`. El número del enlace sale de `displayIdentifier` limpio (solo cifras, 8 a 15); si falta o no sirve no hay enlace ni QR y la pantalla lo dice.
Why        — Reglas 7 y 11 (un reenvío del aviso de Meta no se cuela como mensaje de un cliente) y 13. Se descartó (a) porque ensucia la bandeja de la cuenta con un chat de prueba y dispara automatismos; (g) porque el número del cliente saldría de Redzy.
Pendiente  — (1) Edwin debe guardar el número del canal limpio y confiable (`displayIdentifier`): de él salen el enlace y el QR. (2) Un cliente real que escribiera justo «hola» más ese mismo código de cuatro cifras durante una prueba en curso (3 minutos) quedaría sin chat: probabilidad de 1 en 10.000 por prueba; se acepta. (3) El «hola» desde un número real de Meta no se prueba en automático: se prueba por el simulador.

## 2026-12-19 — B2: Coexistencia real  (feature: b2-coexistencia)

Contexto   — Con el número conectado en coexistencia, lo que la persona escribe desde la app WhatsApp Business de su teléfono no llegaba a la bandeja y la IA seguía contestando encima. Meta manda esos mensajes como «ecos» (`smb_message_echoes`) y, una sola vez, el historial de hasta 180 días (`history`).
Opciones   — Historial: (a) solo desde que se conecta, (b) también el historial. Modo entrenamiento: (c) pausa la IA igual, (d) no la pausa. Historial y tope de contactos del plan: (e) traerlo todo, (f) hasta el tope y contar los que quedaron fuera. Ediciones y borrados desde el teléfono: (g) ignorarlos, (h) reflejarlos.
Decisión   — (b), (d), (f) y (h), aprobadas por la persona responsable el 2026-12-19, junto con la migración `20270106100000_b2_coexistencia` (aprobada el mismo día): `Message.fromPhone` y `Message.imported` (falso por defecto). El eco se guarda como mensaje saliente «desde el teléfono» (el contacto es el destinatario), pausa la IA de ese chat (nota «Redzy se pausó porque respondieron desde el teléfono»), apaga `awaitingSince`, `slaDueAt` y los sin leer, y no abre la ventana de 24 h ni dispara «mensaje recibido». No se duplica lo que Redzy ya envió (se compara el id de Meta; si el eco llega antes de que Redzy guarde, el trabajo se reintenta). El historial entra con su fecha original, sin avisos ni reloj ni IA, y su avance se anota en `Channel.settings.history` (`PEDIDO`, `EN_CURSO`, `LISTO`, `NO_COMPARTIDO`, `ERROR`). Se pide una sola vez al terminar la conexión guiada en coexistencia (`POST /{phone_number_id}/smb_app_data`, `sync_type: history`). Solo Meta oficial (regla 12).
Why        — Reglas 5, 7, 8, 9, 11 y 12. Un mensaje del teléfono que pausara la IA solo en cuentas sin entrenamiento respeta que la demostración nunca toque a la IA de verdad; el tope del plan se respeta solo en el historial porque un mensaje que llega siempre crea su contacto (A5).
Pendiente  — (1) Edwin: confirmar que la app de Meta está suscrita a `history`, `smb_message_echoes` y `smb_app_state_sync`, y que se pidió el permiso de coexistencia. (2) La app del teléfono debe ser 2.24.17 o más nueva. (3) B1 envía `sessionInfoVersion: 3`: Meta retira las versiones 2 y 3 del registro integrado el 2026-10-15; revisar en la prueba con Meta real. (4) La prueba con un teléfono real (eco e historial) no se hace en automático. (5) Requiere aprobación humana antes de fusionar (webhooks y migración).

## 2026-12-21 — S5: tope del Básico y liberación de la IA  (feature: s5-salida)

Contexto   — El respaldo `AI_PLATFORM_DAILY_CAP` decía 300 mientras el Básico sembrado y el PRD decían 400, y el PRD prometía que la IA se suelta sola tras 30 respuestas revisadas y 90 % de acierto, cuando la app siempre la dejó a mano.
Opciones   — Tope: (a) 400, (b) 300. Liberación: (c) a mano, el dueño decide; (d) automática con aviso y bitácora.
Decisión   — (a) y (c), elegidas por la persona responsable el 2026-12-21. El respaldo pasa a 400 (código y ejemplos de configuración); la migración ya sembraba el Básico en 400. La app avisa que la IA ya está lista (30 respuestas y 90 %), pero solo un dueño o administrador la suelta. El PRD (M10) se corrige para decirlo.
Why        — Soltar la IA la pone a responder sola a clientes reales: lo decide una persona. Sin migración ni pantallas nuevas.
Pendiente  — (1) La persona responsable pone la llave real de la IA de la plataforma en el panel «IA de la plataforma» (hoy no está puesta). (2) Si el servidor tiene `AI_PLATFORM_DAILY_CAP=300` puesto a mano, cambiarlo a 400 o quitarlo.

## 2026-12-21 — X3: Ingreso y sesión propios del administrador  (feature: x3-admin-aparte)

Contexto   — El administrador de la plataforma era un usuario más de la app de clientes: mismo ingreso, misma sesión y misma cookie. Los datos ya estaban a salvo (todo `/admin` exige `@PlatformAdmin()`), pero faltaba la separación.
Opciones   — Dirección: (a) la misma con ruta `/admin`, (b) un subdominio propio. Llave de renovación: (c) solo otro nombre de cookie, (d) anotar la audiencia en la tabla. Operadores actuales: (e) cortar de golpe, (f) interruptor de vuelta atrás.
Decisión   — (b), (d) y (f), aprobadas por la persona responsable el 2026-12-21, junto con la migración `20270107090000_x3_audiencia_llaves` (columna `RefreshToken.audience`, por defecto «cliente»). `POST /admin-auth/login` (solo `isPlatformAdmin`, 5 intentos por minuto) emite un token con `aud: "admin"` y una cookie propia `redzy_art` (ruta `/api/admin-auth`, 7 días). Las rutas de operador y las de una cuenta (sesión de soporte) aceptan ese token; las de la app de clientes no. Una llave solo se renueva donde nació. El interruptor `ADMIN_AUDIENCE_ENFORCED` (apagado por defecto) decide si `@PlatformAdmin()` además rechaza los tokens de cliente; el 403 de «no es operador» se mantiene siempre.
Why        — Reglas 5, 7 y 13. Un cliente con la clave buena recibe el mismo rechazo que con la mala (no se revela qué correos son de operadores). Con el interruptor apagado nada cambia para los operadores de hoy.
Pendiente  — (1) Dirección `admin.<dominio>` en el DNS y en Traefik hacia la misma web. (2) Encender `ADMIN_AUDIENCE_ENFORCED=true` cuando los operadores ya entren por la dirección nueva. (3) Segundo factor para operadores: última pieza del paquete. (4) Aviso permanente «estás en la cuenta de otro», solo lectura por defecto y permiso de escritura: no entran en esta tarea.

## 2026-12-22 — X3: la dirección del administrador en producción  (feature: x3-admin-produccion)

Contexto   — El compose de producción no enrutaba `admin.<dominio>` ni entregaba el interruptor a la API.
Opciones   — Ante la lectura cruzada desde la app de clientes (CORS confía en `APP_URL` y ambos nombres son el mismo sitio): (a) quitar las cabeceras CORS en Traefik solo en `admin.`, (b) revisar el origen en el código de `/admin-auth`.
Decisión   — (a). La web del administrador llama a su API desde su propia dirección y no necesita CORS. Routers aparte para `admin.`, así el dominio principal no cambia. Los enlaces para clientes se arman sin «admin.».
Why        — Lo halló la revisión de seguridad; se cierra sin tocar la autenticación.
Pendiente  — Comprobar las cabeceras en el servidor tras desplegar (no hubo Traefik local).

## 2026-12-21 — S1: Qué rama es producción  (feature: s1-salida)

Contexto   — `CLAUDE.md` y la constitución decían que `main` es producción; `deploy/README.md` decía que Dokploy despliega `desarrollo`.
Opciones   — (a) `main` es producción y Dokploy pasa a desplegar `main`; (b) `desarrollo` es producción, como está en el servidor.
Decisión   — (b), confirmada por la persona responsable el 2026-12-21 (Dokploy despliega `desarrollo`). `main` no se despliega. Se corrigen `CLAUDE.md`, `README.md`, regla 5 de la constitución (v1.3.0) y `deploy/README.md`, donde queda la única explicación.
Why        — Documentar lo que de verdad pasa evita que alguien crea que fusionar a `desarrollo` es seguro. Cada fusión a `desarrollo` llega a los clientes.
Pendiente  — Si algún día se quiere un colchón entre integrar y publicar, habrá que decidir un cambio de rama en Dokploy.

## 2026-12-21 — S4: Correo que llegue y recibo por correo  (feature: s4-correo-y-recibo)

Contexto   — Los correos (registro, contraseña) salían por SMTP pero sin guía de SPF, DKIM y DMARC, y el recibo del pago no tenía quién lo enviara: `RECEIPT_SENDER` no estaba implementado y solo se veía en la app.
Opciones   — Proveedor: (a) Google Workspace por SMTP; (b) un servicio de correo transaccional. Recibo: (c) solo en la app; (d) también por correo al propietario.
Decisión   — (a) y (d), elegidas por la persona responsable el 2026-12-21. `ReceiptMailer` implementa `RECEIPT_SENDER` y manda el recibo al propietario activo de la cuenta cuando el pago queda confirmado; si no sale, el error sube a Cobro, que no marca `receiptSentAt` y deja el pago confirmado. La plantilla de correo es de una columna, sin tablas, con botón de 52 px. Guía en `deploy/correo.md`. Sin migración.
Why        — Regla 13 (celular y contraste AA) y regla 4 (Cobro no lee la tabla de usuarios: pide el propietario a `UsersService`). Se descartó (b) por ahora: Workspace basta para el volumen y el cambio futuro solo toca variables.
Pendiente  — (1) Edwin: poner `SMTP_USER`, `SMTP_PASSWORD` y `MAIL_FROM` en Dokploy y los registros SPF, DKIM y DMARC en el DNS, siguiendo `deploy/correo.md`. (2) Comprobar que recuperación y recibo llegan a la bandeja y no a spam. (3) Toca pagos (Cobro): requiere aprobación humana antes de fusionar.

## 2026-12-21 — P4: Número de soporte envía plantillas y WhatsApp del dueño  (feature: p4-avisos-whatsapp-soporte)

Contexto   — El cobro pasa a calendario con gracia y avisos por WhatsApp. Hacía falta un solo camino para avisar al dueño desde el número de soporte de Redzilla (no desde el canal que conecta el cliente) y un lugar donde el dueño deje su WhatsApp: hoy el usuario no guarda ningún teléfono.
Opciones   — Quién envía: (a) un servicio propio que usa el constructor de mensajes del canal de WhatsApp, (b) enviar por un canal de la base. Dónde viven los datos del número: (c) variables del servidor, (d) la base. Cuándo se pide el número: (e) en el ingreso, (f) en la bienvenida y en Perfil. Qué pasa si no hay número: (g) se omite el aviso, (h) queda anotado «sin número» y lo ve el equipo en Empresas.
Decisión   — (a), (c), (f) y (h), según la tarea aprobada por la persona responsable el 2026-12-21, con la migración `20270107090000_p4_avisos_soporte` (aprobada el mismo día): `User.whatsapp` (opcional) y la tabla `AvisoSoporte` con llave única (cuenta, tipo, período). Un aviso enviado o en curso no se repite; uno fallido o «sin número» se puede volver a pedir. Reintentos 1 s, 3 s y 9 s, y 10 avisos por segundo como máximo. El número se guarda en formato +indicativo (Colombia: 10 dígitos que empiezan por 3). Se pide solo al propietario, justo después de la bienvenida, y se cambia en Perfil; «Ahora no» lo deja para el próximo ingreso.
Why        — Reglas 4, 5, 7, 10 y 13: el token no está en el repositorio ni en la base; el módulo usa `UsersService` y `TenancyService` en vez de tocar tablas ajenas; los registros y errores no llevan teléfono ni token.
Pendiente  — (1) Edwin pone `SOPORTE_WA_PHONE_NUMBER_ID`, `SOPORTE_WA_WABA_ID` y `SOPORTE_WA_ACCESS_TOKEN` en el servidor y aprueba las plantillas en Meta. (2) Quien dispare los avisos según el calendario (gracia, día 6) llama a `AvisosSoporteService.avisar`. (3) Con el aviso «sin número», el equipo contacta al dueño por otra vía: todavía no hay botón de recordatorio.

## 2026-12-22 — S8: Términos legales y aceptación al registrarse  (feature: s8-terminos-aceptacion)
Context   — Los términos no decían precio, cobro, gracia, cancelación ni qué pasa con los datos, y nadie aceptaba nada al crear su cuenta.
Options    — A quién pedir la casilla: (a) solo registro público, (b) registro público y dueño invitado, (c) todos, incluidas las cuentas actuales. Datos: (d) borrado a pedido, (e) borrado automático a plazo.
Decision   — (b) y (d), elegidas por la persona responsable. Texto aprobado por la persona responsable el 2026-12-22 (sin aviso de borrador). La aceptación se guarda en `TermsAcceptance` (módulo `legal`) en la misma transacción que crea el acceso; el registro por correo la lleva en `PendingSignup` hasta verificar. La versión vigente está en `backend/src/modules/legal/version.ts` y `frontend/src/features/legal/version.ts`: al cambiar el texto se cambian las dos. Endpoint nuevo `POST auth/invitations/preview` (público, por token; solo dice si mostrar la casilla). Migración `20270108090000_s8_aceptacion_terminos`, aprobada por la persona responsable.
Why        — Sin versión guardada no hay prueba de qué se aceptó. (e) habría que programarlo y hoy no existe.
Pendiente  — (2) Cuentas existentes y asesores no han aceptado. (3) El borrado de datos es manual y en máximo 15 días hábiles. (4) Los avisos de cobro por WhatsApp no se mencionan porque aún no están en `desarrollo`. (5) Un registro por correo sin verificar hecho antes del despliegue debe repetirse.
## 2026-12-22 — S9: Informes de Redzy y «Conocer a Redzy»  (feature: s9-informes-redzy)

Contexto   — «Tareas hechas por Redzy» salía sin cifra aunque el registro de acciones ya existía, y «Conocer a Redzy» se marcaba al abrir la pantalla de IA.
Opciones   — Qué contar: (a) todas las acciones sin las deshechas, (b) solo algunas. Saltar el tour: (c) no cuenta, (d) cuenta. De quién es el tour: (e) de cualquier propietario o administrador activo, (f) de quien mira la lista.
Decisión   — (a), (c) y (e), elegidas por la persona responsable el 2026-12-22. Una acción es una tarea, aunque afecte a muchos contactos. Sin migración: la web solo anota `tourVistoAt` al tocar «Terminar».
Why        — La cifra no se infla con lo que se deshizo y el paso refleja que el tour se vio de verdad.
Pendiente  — Quien saltó el tour antes de este cambio sigue contando como visto (no se guardaba la diferencia).

## 2026-12-22 — S7: Copias de seguridad programadas  (feature: s7-salida)

Contexto   — Solo había un comando manual para la base; los archivos de los chats (volumen `mediadata`) no tenían copia y nada avisaba de un fallo.
Opciones   — Destino: (a) Cloudflare R2, (b) Backblaze B2, (c) otro servidor, (d) Google Drive. Frecuencia: (e) base cada 6 h y archivos diario, (f) todo diario, (g) base cada hora. Retención: (h) 7 días, 30 días y 6 meses, (i) 30 días, (j) con 12 meses. Aviso: (k) Healthchecks.io, (l) correo desde el servidor, (m) los dos. Restaura: (n) solo la persona responsable, (o) con suplente. Cifrado: (p) sí, (q) no.
Decisión   — (a), (e), (h), (k), (n) y (p), aprobadas por la persona responsable el 2026-12-22.
Why        — Fuera del VPS y cifradas porque llevan datos de clientes. Healthchecks avisa también cuando la tarea no llega a correr. Los programas usan rclone en un contenedor: el servidor no instala nada. La restauración solo escribe en destinos `_prueba`; pasar a producción es manual y conserva la base anterior.
Pendiente  — (1) Guardar fuera del VPS `COPIAS_CLAVE` y `ENCRYPTION_KEY`. (2) Instalar y probar en el VPS. (3) Las tareas en cola de Redis no se copian.

## 2026-12-22 — Modelos de la IA de arranque  (feature: groq-modelos)

Contexto   — Groq apagó los dos modelos Llama para cuentas gratis y Google apagó gemini-2.0-flash; la IA de arranque pedía los tres.
Opciones   — (a) Los reemplazos que indica cada proveedor, (b) modelos en variables del servidor.
Decisión   — (a): openai/gpt-oss-120b para responder, openai/gpt-oss-20b para probar y gemini-3.6-flash.
Why        — Es el arreglo más corto y no añade configuración. Regla 2: con pruebas.
Pendiente  — (1) Probar con la llave real. (2) Revisar el límite del plan gratis de Groq frente al tope de 400.

## 2026-12-22 — Zonas de toque del chat en celular  (feature: pruebas-rojas-desarrollo)

Contexto   — La prueba de celular medía a veces la lista y no el chat; el chat tenía botones de menos de 44 px.
Opciones   — (a) agrandar la zona de toque sin cambio visual, (b) dejar los botones y anotarlos como excepción.
Decisión   — (a), autorizada por la persona responsable el 2026-12-22, solo en celular donde en computador estorbaba.
Why        — Regla 13 de la constitución.
Pendiente  — Nombre y teléfono del encabezado van uno sobre otro y no caben los dos con 44 px: falta decidir si el teléfono deja de ser botón ahí (se copia desde la ficha).

## 2026-12-22 — Teléfono del encabezado del chat en celular  (feature: pruebas-rojas-desarrollo)

Contexto   — Nombre y teléfono van uno sobre otro y no caben los dos con 44 px.
Opciones   — (a) el teléfono queda como texto y se copia desde la ficha, (b) sigue como botón pequeño.
Decisión   — (a), decidida por la persona responsable el 2026-12-22: «Sí, como texto». Solo celular.
Why        — Regla 13 de la constitución sin cambiar el alto del encabezado.

## 2026-12-22 — «Entrar» como sesión de soporte acotada  (feature: x5-entrar-soporte-acotado)

Contexto   — El operador que entraba a la cuenta de un cliente quedaba como dueño durante 8 horas y podía cambiar cualquier dato.
Opciones   — Permiso de escritura: (a) lo pide el propio operador con un segundo motivo, (b) lo aprueba el cliente desde su cuenta. Duración: 30 minutos o lo que dure la entrada. Guardado: (a) anotaciones de auditoría, (b) tabla nueva con migración.
Decisión   — Solo lectura por defecto; permiso (a) con motivo, 30 minutos, guardado como anotación de auditoría (sin migración); «Salir» cierra la entrada. Aprobada por la persona responsable el 2026-12-22.
Why        — El servidor decide en cada petición con lo que ya anota G3; (b) del permiso es una pieza más grande que queda para después.
Pendiente  — Que el cliente apruebe el permiso y vea en su auditoría las entradas del equipo.

## 2026-12-22 — Qué cuentas se tocan al pasar al calendario  (feature: p2-paso-al-calendario)

Contexto   — Las cuentas existentes tienen fechas de corte a 30 días del pago; hay que llevarlas al día 6 a las 00:00 sin perjudicar a nadie.
Opciones   — (a) ponerles fecha a todas, incluidas las que no tienen y las internas, (b) alargar solo las de pago al día y dejar el resto como está, marcado en la tabla.
Decisión   — (b), aprobada por la persona responsable el 2026-12-22: sin fecha e internas no se tocan; en prueba conservan sus días; las ya vencidas no cambian. Sin migración de Prisma: las fechas anteriores quedan en la auditoría.
Why        — Ponerle fecha a una cuenta sin fecha es acortarle el plazo; la persona responsable decide cada una al ver la tabla.

## 2026-12-23 — Segundo factor para operadores  (feature: x7-segundo-factor-operadores)

Contexto   — El operador entraba con solo la contraseña, y además podía entrar por la app de clientes (contraseña, Google, Facebook o «olvidé mi contraseña») sin pasar por el ingreso del administrador.
Opciones   — Puertas laterales: (a) pedir el código solo en el ingreso del administrador, (b) además quitar los poderes de operador a las sesiones de clientes, atado al interruptor `ADMIN_AUDIENCE_ENFORCED`, (c) quitarlos siempre.
Decisión   — (b), aprobada por la persona responsable el 2026-12-23 junto con la migración `20270109090000_x7_segundo_factor`. Códigos TOTP (RFC 6238) sin dependencia nueva; clave cifrada con `CryptoService`; 10 códigos de recuperación de un solo uso guardados como huella; 5 intentos y 15 minutos de bloqueo, en contador aparte del de contraseña. Recuperación: código propio, otro operador con motivo, o `pnpm operador:reiniciar-segundo-factor` en el servidor.
Why        — Regla 10 y «un operador no entra sin su código». Con (c), si `admin.<dominio>` aún no funciona, fusionar dejaría a los operadores por fuera.
Límite     — La primera activación la protege solo la contraseña: cada operador debe activar apenas se publique.

## 2026-12-27 — El equipo de la plataforma no entra por la puerta de agencia  (feature: x5-entrar-soporte-acotado)

Contexto   — Al integrar el segundo factor (X7), la revisión halló que un operador que además es miembro de una agencia, con su sesión de clientes y las audiencias exigidas, entraba a las cuentas de esa agencia como administrador y escribía sin motivo, permiso ni anotación. Y que una membresía desactivada todavía abría el tiempo real de la cuenta.
Opciones   — (a) quien es del equipo nunca entra por la membresía de agencia, (b) cerrarle esa puerta solo cuando usa la sesión de clientes con el interruptor encendido.
Decisión   — (a), elegida por la persona responsable el 2026-12-27, dentro de la misma rama de X5. El tiempo real exige membresía activa.
Why        — Una sola regla, fácil de explicar: el equipo entra a cuentas de clientes solo con motivo, en solo lectura y auditado.

## 2026-12-28 — bug: «hoy» cortaba con el servidor  (feature: hoy-segun-la-cuenta)

Repro      — `tasks.service.hoy.spec.ts` con el reloj en 2026-12-28T20:30Z. En una máquina en hora de Colombia fallan los casos de una cuenta en Tokio; con `TZ=UTC`, como el servidor, fallan los 7, incluido «un seguimiento para las 8 p. m. de hoy en Bogotá cuenta como de hoy».
Cause      — `TasksService.list`, `TasksService.counts` y `AnalyticsService.attention` calculaban el fin del día con `setHours`, que usa la hora del proceso y no `Account.timezone`.
Fix        — `endOfDayInZone` (en `common/time`) con la zona de la cuenta, que `tasks` pide a `TenancyService.zonaHorariaActual()`. Pruebas: `tasks.service.hoy.spec.ts`, `analytics.service.hoy.spec.ts`, `dia-en-zona.spec.ts`, `tenancy.service.zona.spec.ts`.
Why missed — Las pruebas corren en una máquina en hora de Colombia, igual a la zona por defecto de las cuentas, y ahí el corte coincide. La pantalla de Seguimientos reparte con la hora de quien la mira, así que el fallo solo se veía en Inicio, «Mi día» y el resumen de Redzy.
Pendiente  — `monthStart` de Informes sigue usando la hora del servidor. Una prueba del tope de IA (`ai-gateway.service.spec.ts`, «desde hoy a las 00:00») solo pasa con la máquina en hora de Colombia.

## 2026-12-28 — X6: el administrador solo en su dirección  (feature: x6-admin-solo-en-su-direccion)

Contexto   — `admin.<dominio>` ya existía (X3), pero no era la única puerta: la dirección de clientes mostraba `/admin/*` y su API atendía el ingreso y la sesión del administrador; y en `admin.<dominio>` la API atendía el ingreso de clientes, el registro, los avisos de Meta y Bold y la API pública.
Opciones   — Cómo se enciende: (a) con el interruptor que ya existe, `ADMIN_AUDIENCE_ENFORCED`, (b) fijo desde que se publica, (c) un interruptor nuevo. Dónde se cierra: (d) reglas de Traefik, (e) en la aplicación (API y web).
Decisión   — (a) y (e), aprobadas por la persona responsable el 2026-12-28. Encendido: la API responde 404 a `/api/admin-auth` y `/api/admin` fuera de `admin.<dominio>`, y a `/api/auth`, `/api/webhooks`, `/api/webchat`, `/api/v1` y `/api/dev` dentro de él; una sesión solo vale en su dirección (rutas y tiempo real); la web responde «no existe» a `/admin/*` en la dirección de clientes y la portada de `admin.<dominio>` lleva al administrador. Siempre: sin permisos de CORS en `admin.<dominio>` y el tiempo real del administrador conectado a su dirección. `docker-compose.prod.yml` entrega el interruptor también a la web, que lo lee en cada petición. Sin migración.
Why        — Con (b), un operador que aún entrara por la dirección de clientes quedaba por fuera el día de publicar y volver atrás era deshacer el PR. Con (c) habría dos interruptores que solo tienen sentido juntos. (d) no cubre que la web reenvía `/api/*` por dentro ni una sesión del administrador usada en rutas de una cuenta, y no se puede probar en local.
Límite     — La API reconoce la dirección por el nombre (`admin.` delante). Abrir y cerrar no se deciden igual: para abrir lo del administrador, en producción solo cuenta `Host` (fuera de producción vale `X-Forwarded-Host`, que es como llega desde `next dev`); para cerrar lo de clientes basta con que `Host` o `X-Forwarded-Host` lo nombren, porque `admin.<dominio>/API/…` da un rodeo por la web (lo halló la revisión). Encender sin que `admin.<dominio>` cargue deja a los operadores sin entrada hasta apagar.

## 2026-12-28 — R1: lo que no va en el Básico se esconde y se frena  (feature: r1-basico)

Contexto   — El plan Básico (80.000 al mes) y la prueba mostraban y usaban secciones que no se van a vender en él. Flujos, secuencias y flujos programados seguirían enviando aunque se ocultara la pantalla.
Opciones   — A quién: (a) Básico y prueba, (b) todos. Lo que ya envía: (c) pausarlo sin borrar, (d) dejarlo correr. API, webhooks y canales que no son WhatsApp: (e) apagarlos sin borrar, (f) solo esconderlos.
Decisión   — (a), (c) y (e), de la persona responsable el 2026-12-28, con un solo interruptor (`tenancy/version-basica.ts`). La estrella «En seguimiento» se queda; el nombre del negocio se cambia en Perfil; el seguimiento de 5 minutos al pasar un chat se guarda pero no se ve ni avisa.
Why        — Lo que no se ve no puede seguir actuando en nombre del cliente. Sin migración y sin borrar: al cambiar de plan vuelve todo.
Ajuste     — El mismo día, la persona responsable recortó más el primer plan (bandeja y pocas personas): también salen Embudo y, con él, ventas, conversión y meta del mes (de ahí que la meta ya no se cambie en Resumen). Se quedan las IA (chats, entrenamiento, asistente Redzy), Informes básicos, etiquetas del sistema, Perfil, soporte y ayuda.
Ajuste     — Las ventas en el Básico se miden con las etiquetas del sistema que pone la IA (Resumen e Informes muestran cuántos clientes marcó con cada una). No hay etiqueta de venta cerrada.
Límite     — Toda cuenta sin otro plan nace «Básico», así que aplica a las que ya existen: antes de fusionar hay que contar en producción quién usa algo de esto. El asistente Redzy todavía puede proponer seguimientos y flujos (pasa a R3); el ingreso (botón «Correo» y publicidad) es de J1.

## 2026-12-29 — J3: cómo se reparten los chats  (feature: j3-asignacion-de-chats)

Contexto   — El reparto pasa cuando Redzy entrega o vence el tiempo. Faltaba decidir quién participa, qué pasa sin nadie disponible, el estado «Ocupado» y el seguimiento que Redzy crea en planes que no ven Seguimientos.
Opciones   — Momento: (a) al llegar el mensaje con interruptor, (b) como hoy. Dueño y administrador: (c) solo sin asesores ni gerentes, (d) siempre, (e) nunca. Sin nadie: (f) repartir al entrar alguien, (g) como hoy. «Ocupado»: (h) sí, (i) no. Seguimiento: (j) no crearlo si no se ve, (k) quitarlo a todos, (l) como hoy.
Decisión   — (b), (c), (g), (h) y (j), de la persona responsable el 2026-12-29. Sin cambios en la base.
Why        — No cambiar cuándo se reparte en cuentas que ya funcionan; que un negocio de una persona no quede sin dueño; no crear tareas que nadie puede ver.
Límite     — Un chat que quedó sin asignar no se reparte solo después: alguien lo toma a mano. «Ocupado» no evita que un chat propio pase a otro si vence el tiempo.

## 2026-12-29 — J1: el ingreso del Básico habla solo de WhatsApp  (feature: j1-ingreso-registro)

- Opciones: dejar los demás canales, cambiar solo el panel izquierdo, o hablar solo de WhatsApp en toda la pantalla. **Elegido:** solo WhatsApp, también la franja de arriba; «Plan Pro · $89 USD» pasa a un ejemplo en pesos y «demo» a «cita».
- «API + IA» pasa a «IA» y el pie a «CRM + IA para negocios», porque «API y webhooks» va oculto.
- El recuadro «Demo» de desarrollo se queda (en producción no sale).
- El acceso «Correo» se oculta con un interruptor (`ACCESO_CON_ENLACE`), sin borrar su código.
- Motivo: decisión de la persona responsable; no anunciar lo que el plan no tiene.

## 2026-12-29 · R1 · Al volver a un plan completo, lo atrasado se cancela

Opciones   — (a) enviar lo atrasado al subir, (b) cancelar lo atrasado y dejar flujos y secuencias encendidos, (c) además apagarlos.
Decisión   — (b), elegida por la persona responsable.
Why        — Quien baja al Básico y vuelve no debe disparar de golpe mensajes viejos. Sustituye a «vuelve solo» de la decisión de R1. Sin migración: las inscripciones quedan detenidas como «a mano» con el motivo guardado.

## 2026-12-22 — Redzy como asistente completo, por entregas  (feature: redzy-preguntar)

Contexto   — Redzy no responde preguntas como «las conversaciones de hoy» y no dice cuando no sabe hacer algo. La persona responsable pide un asistente completo: estadísticas y las tareas que se hacen a mano.
Opciones   — (a) Todo de una vez; (b) cuatro entregas: preguntar, el día a día, campañas y automatizaciones, configuración. Para responder: (c) la plataforma calcula las cifras y la IA solo entiende la pregunta; (d) entregar los datos a la IA para que conteste libre.
Decisión   — (b), aprobada en el chat. (c) queda propuesta en el borrador de la spec, pendiente de aprobación.
Why        — La primera entrega solo lee datos y arregla lo que hoy falla. (d) podría inventar cifras, gasta más y manda datos de clientes a la IA.

## 2026-12-27 — Redzy: chat moderno, modelo 3D y voz  (feature: redzy-preguntar)

Contexto   — La persona responsable pide que Redzy se vea moderno, se mueva en 3D y hable: lo define como el diferencial del producto. Hoy Redzy son 9 imágenes quietas, no existe un modelo 3D de él y solo escucha (dictado), no habla.
Opciones   — Orden: (a) chat moderno dentro de la entrega 1 y una entrega 2 nueva para movimiento y voz; (b) todo en la entrega 1; (c) primero la presencia y después las respuestas. Movimiento: (d) clips generados desde sus fotos; (e) modelo 3D real; (f) animar las fotos de hoy. Voz: (g) natural propia; (h) la gratis del aparato; (i) las dos.
Decisión   — (a), (e) e (i), elegidas por la persona responsable en el chat. Quedan cinco entregas: 1) preguntar, en un chat moderno; 2) Redzy con movimiento 3D y voz; 3) el día a día; 4) campañas y automatizaciones; 5) configuración.
Why        — (a) deja probar pronto algo que ya contesta y ya se ve moderno. (e) es lo más vistoso, y depende de que exista el modelo 3D de Redzy, que no se hace programando: alguien debe fabricarlo. (i) le da voz a toda cuenta: natural donde esté activa, la del aparato donde no.

## 2026-12-27 — El chat de Redzy sigue el estilo del ingreso  (feature: redzy-preguntar)

Contexto   — La persona responsable vio el primer boceto del chat (claro y sobrio) y pidió más diseño: «Redzy» como si fuera un logo y todo más atractivo.
Opciones   — (a) Dejar el panel claro y solo engrosar el nombre; (b) darle a Redzy un escenario oscuro con el estilo de la pantalla de ingreso: fondo oscuro con puntos, su nombre como logo con el sello «IA», su imagen grande con globo de saludo.
Decisión   — (b), en el boceto `specs/redzy-preguntar-boceto.html`, pendiente de su aprobación.
Why        — El ingreso es la pantalla que más le gusta y ya define la marca; el escenario oscuro es además donde vivirá el Redzy 3D de la entrega 2. Se usa la letra que la plataforma ya carga, sin logo nuevo dibujado.

## 2026-12-28 — Boceto del chat de Redzy aprobado  (feature: redzy-preguntar)

Contexto   — La persona responsable vio la segunda versión del boceto: escenario oscuro con el estilo del ingreso, «Redzy» como logo con el sello «IA», Redzy grande con globo de saludo.
Opciones   — (a) aprobarlo como referencia visual de la entrega 1; (b) pedir más cambios.
Decisión   — (a), aprobado por la persona responsable el 2026-12-28: «sí, esta sí me gusta». `specs/redzy-preguntar-boceto.html` queda como la referencia contra la que se compara la pantalla real.
Why        — Es la pantalla contra la que se revisará el aspecto al construir. Aprueba el boceto, no la spec: la spec se aprueba aparte.

## 2026-12-28 — Redzy: qué cuenta como «conversaciones», pendientes y listas largas  (feature: redzy-preguntar)

Contexto   — Una revisión de la spec con ojos nuevos encontró 8 puntos. Tres pedían decidir algo: Informes cuenta como conversaciones los chats que empezaron en el periodo, no a todos los que escribieron; «sin periodo se entiende hoy» no servía para lo pendiente; y «ver todos» no tenía destino cuando la pantalla no tiene ese filtro (la Bandeja no filtra por periodo).
Opciones   — Conversaciones: (a) usar solo la cifra de Informes; (b) contar a quienes escribieron en el periodo y mostrar la de Informes aparte, con su nombre. Pendientes: (c) solo lo de hoy; (d) todo lo que está así ahora. Listas de más de 10: (e) ir siempre a la pantalla, agregándole filtros; (f) «Ver todos» solo si la pantalla ya muestra esa misma lista, y si no «Ver más» dentro del chat.
Decisión   — (b), (d) y (f), como suposiciones marcadas en la spec, pendientes de la aprobación de la persona responsable. Además: a la IA solo le llega lo que la persona escribe, nunca datos de clientes de la cuenta; el escenario de Redzy es oscuro en los dos temas; la tanda con la IA real es de 60 frases y pasa con 9 de cada 10.
Why        — (b) responde lo que la persona pregunta («quién me escribió hoy») sin que dos números distintos lleven el mismo nombre. (d) hace que la cifra coincida con la Bandeja. (f) no toca otras pantallas, que está fuera de esta entrega.

## 2026-12-28 — Spec de Redzy entrega 1 aprobada  (feature: redzy-preguntar)

Contexto   — La spec pasó una revisión con ojos nuevos (8 hallazgos, corregidos) y la persona responsable leyó el resumen con las seis decisiones tomadas.
Opciones   — (a) aprobarla; (b) pedir cambios.
Decisión   — (a), aprobada por la persona responsable el 2026-12-28: «Sí, lo apruebo». Después el repaso de vacíos (`clarify`) no necesitó preguntas: agregó siete suposiciones marcadas y dejó 41 criterios numerados.
Why        — Es la puerta para el diseño técnico. Las suposiciones agregadas después de la aprobación se le muestran antes de programar.

## 2026-12-28 — Redzy pregunta: cómo se construye  (feature: redzy-preguntar)

Contexto   — Diseño técnico de la entrega 1 en `plans/redzy-preguntar.md`.
Opciones   — Responder: (a) la IA entiende la frase y la plataforma calcula y redacta; (b) la IA recibe los resultados y redacta libre. El hilo: (c) guardado en memoria del navegador, atado a persona y cuenta; (d) en el estado del panel, como hoy; (e) en el servidor. Atajos y sugeridas: (f) por un camino sin IA; (g) como cualquier frase, con IA. Datos: (h) sin tocar la base; (i) con un índice nuevo por fecha de mensaje. Entrega: (j) un solo PR al final; (k) varios PR.
Decisión   — (a), (c), (f), (h) y (j).
Why        — (a) no manda datos de clientes a la IA, no inventa cifras y gasta un solo uso por pregunta. (c) conserva la charla al abrir un chat y la borra al cambiar de persona o de cuenta; hoy lo escrito se queda al cambiar de cuenta. (f) responde al instante y no gasta el tope de la cuenta. (h) evita una migración, que es ruta siempre humana; si el rendimiento no alcanza, se detiene y se pregunta. (j) porque partirlo daría PR que no se notan al probar.
Pendiente  — Llave de IA real para la tanda de 60 frases. Aparte de esta entrega: Seguimientos cuenta «hoy» con la hora del servidor; y en computador el botón de Redzy entra apagado.

## 2026-12-28 — La medianoche de hoy, exacta también el día del cambio de hora  (feature: redzy-preguntar, task: T001)

Contexto   — El contrato de `rangoFlexible` pedía a la vez «medianoche local» e «idéntico al hoy de Informes». Chocaban porque `startOfDayInZone` no era exacta el día del cambio de hora, pasado el salto (Madrid, 28 de marzo y 31 de octubre de 2027: una hora de diferencia).
Opciones   — (a) que Redzy use la medianoche real y difiera de Informes esos días; (b) que Redzy copie el inicio inexacto de Informes; (c) corregir `startOfDayInZone` para todos.
Decisión   — (c). `startOfDayInZone` aplica la misma corrección que ya tenía `endOfDayInZone`.
Why        — Informes, el tope diario de IA, seguimientos y Redzy quedan iguales y correctos. Solo cambia algo en zonas con cambio de hora, esos dos días al año; en Bogotá no cambia nada.

## 2026-12-28 — Lista de la Bandeja para Redzy: prefiltro con margen y piezas compartidas  (feature: redzy-preguntar, task: T003)

Contexto   — El revisor de T003 señaló que el prefiltro por `lastMessageAt` puede dejar fuera un chat en el borde de la ventana, porque la recepción puede hacer retroceder ese dato si dos mensajes se procesan al revés; y que el armado de filas estaba copiado de `list()`.
Opciones   — Prefiltro: (a) quitarlo; (b) cambiar la recepción de mensajes para que el dato no retroceda; (c) dejarlo con un margen de 5 minutos. Copia: (d) dejarla con una prueba que avise; (e) sacar las piezas a ayudantes privados que usen los dos métodos.
Decisión   — (c) y (e).
Why        — (a) obliga a mirar todos los chats de la cuenta en cada pregunta. (b) toca la recepción de mensajes, fuera de esta entrega. (c) cubre el desorden real, de segundos, sin costo: la condición exacta sigue siendo la de los mensajes. (e) hace imposible que la lista de Redzy y la de la Bandeja se separen.

## 2026-12-28 — El total de la auditoría acepta los mismos filtros que su lista  (feature: redzy-preguntar, task: T005)

Contexto   — El contrato de `countForAccount` no nombraba el filtro `kind`; la implementación lo acepta porque comparte el `where` con `listForAccount`.
Opciones   — (a) quitar `kind` del conteo; (b) dejarlo y alinear el contrato.
Decisión   — (b). Redzy nunca pasa `kind: PLATFORM`.
Why        — Una sola construcción del filtro para la lista y el conteo: no pueden dar cifras distintas.

## 2026-12-28 — A la IA se le envía un esquema plano, no el estricto  (feature: redzy-preguntar, task: T007)

Contexto   — Con las consultas, `propuestaSchema` pasa de 9 a 27 campos opcionales en el esquema que genera `zodOutputFormat` (medido en esta rama). El proveedor de Anthropic lo manda como formato de salida obligatorio (`anthropic.provider.ts`), y la documentación de salidas estructuradas para Claude 5.5 y anteriores fija 24 opcionales y 16 campos con unión como máximo. No se probó contra la API real.
Opciones   — (a) recortar campos opcionales del esquema estricto; (b) volver obligatorios solo los tres campos nuevos (queda justo en 24, sin margen); (c) un esquema plano aparte para la IA, con campos obligatorios que admiten `null`, convertido y validado después con el estricto.
Decisión   — (c), con una prueba que mide opcionales y uniones del esquema generado y falla por encima de 20 y 14.
Why        — (a) rompe la lista cerrada que pide la spec. (b) deja sin margen a las entregas siguientes. (c) mantiene la validación estricta y pone una alarma donde la IA de prueba no ve nada. Los proveedores compatibles con OpenAI no tienen ese tope: reciben el esquema dentro de las instrucciones.

## 2026-12-28 — Qué cuenta cada cifra de la actividad del periodo  (feature: redzy-preguntar, task: T004)

Contexto   — El revisor de T004 ejecutó casos reales contra el servicio: un saliente fallido contaba como «le escribió el negocio»; quien escribió según el historial importado o en un chat archivado salía como «no ha escrito»; «siguen sin respuesta» iba por chat y el diseño lo decía por persona; una llamada contaba como «te escribieron». Los cuatro primeros se comprobaron leyendo `inbox.service.ts` y dónde se marca `imported` (`whatsapp-coexistencia.ts`, `inbox.service.ts:2451`).
Opciones   — «Sin respuesta»: (a) por persona, como decía el diseño; (b) por chat. Llamadas: (c) cuentan; (d) no. Asesor: (e) restar mirando chats de otros asesores; (f) no mostrarle la nota.
Decisión   — Salientes: solo los que salieron (ni `FAILED` ni `PENDING`), sin importados ni difusiones. «No escribió» se decide con todo lo que quien pregunta puede ver, también importado y archivado. (b), (d) y (f).
Why        — (b) hace que la cifra coincida con la lista de debajo y con la resta; la redacción por persona del diseño era de quien orquesta y estrechó mal el encargo. (d) porque la frase dice escribir. (f) porque (e) revelaría a un asesor que la persona le escribió a otro. Las tres van a la cola para revisión de la persona responsable.

## 2026-12-28 — Las indicaciones a la IA describen el esquema plano, y el plano tolera omisiones  (feature: redzy-preguntar, task: T007)

Contexto   — Al adelantar que el servicio envíe el esquema plano, `redzy.prompts.ts:15` siguió pidiendo solo tres campos. Los proveedores compatibles con OpenAI (toda la cadena por defecto) no obligan el esquema: reciben dos instrucciones contradictorias y `safeParse` falla si faltan los campos nuevos. No se probó con ningún modelo real.
Opciones   — (a) solo cambiar el texto; (b) solo tolerar omisiones; (c) las dos.
Decisión   — (c).
Why        — (a) sigue dependiendo de que un modelo sin esquema obligado obedezca. (b) deja una instrucción falsa. Las acciones de hoy no pueden depender de eso.

## 2026-12-28 — Días del calendario sin sumar 24 horas fijas  (feature: redzy-preguntar, task: T001)

Contexto   — El revisor de T001 comparó 419 zonas: `inicioDelDia` falla solo en `Pacific/Norfolk` (pasa de UTC+11 a UTC+12), donde el rango de un día sale vacío y «ayer» abarca dos. Reproducido sobre el commit c382f332.
Opciones   — (a) aceptarlo por ser una zona; (b) corregirlo.
Decisión   — (b), con prueba para Norfolk y un barrido de todas las zonas en la comprobación del ayudante.
Why        — El contrato dice correcto en cambios de hora y las cuentas se venden fuera de Colombia. Aparte y sin tocar: `rangoDelPeriodo` calcula el periodo anterior restando 24 horas (ya era así).

## 2026-12-28 — Una sola tabla para qué cuenta en las cifras de un periodo  (feature: redzy-preguntar, task: T004)

Contexto   — El criterio A1 recibió objeciones distintas en dos rondas de revisión seguidas (mensajes que no salieron, historial importado, archivados, llamadas, por chat o por persona), y el registro de revisiones lo avisó. La segunda ronda mostró dos casos más: con el historial recién importado, o con los chats de hoy ya archivados, Redzy diría «hoy no ha escrito nadie». La causa: la spec nunca dijo qué chats cuentan, y quien orquesta fue decidiéndolo caso por caso dentro del ciclo de arreglos.
Opciones   — (a) otra corrección suelta: devolver un dato más para el cero; (b) fijar de una vez, en la spec, una tabla con cada caso; (c) aparcar la tarea y preguntar ya.
Decisión   — (b). Dos cosas nuevas frente a lo decidido antes: lo que quien pregunta archivó sí cuenta cuando se pregunta por un periodo, y el historial importado se dice aparte con su cifra. Criterios A48, A49 y A50. Si la última ronda de revisión de T004 trae otra objeción de significado, se pasa a (c).
Why        — (a) repetía el patrón que generó el aviso. Archivar es ordenar la bandeja: quien pregunta «las conversaciones de hoy» quiere saber qué pasó hoy. Lo pendiente sin periodo no cambia, porque ahí la cifra debe coincidir con la Bandeja.

## 2026-12-28 — Los campos desconocidos de la IA llegan a la validación estricta  (feature: redzy-preguntar, task: T007)

Contexto   — El revisor de T007 mostró que el esquema plano borraba en silencio un campo desconocido dentro de `query` o `period` (hallazgo L16) y propuso objetos estrictos. Con eso, en los proveedores que no obligan el esquema, un campo de más hacía fallar la llamada entera dentro del proveedor, y se perdía una pregunta válida de la IA (lo contrario de lo que pedía el hallazgo L15). Lo señaló el ayudante.
Opciones   — (a) objetos estrictos en el plano; (b) objetos que dejan pasar el campo, y que lo rechace la conversión a la forma estricta; (c) dejarlo como estaba.
Decisión   — (b), después de comprobar que no cambia lo que recibe Anthropic: `zodOutputFormat` genera `additionalProperties: false` para los tres tipos de objeto de zod, que es lo que exige su documentación.
Why        — Con (b) nada se pierde en silencio (la validación estricta lo ve y lo rechaza), no se cae la llamada, y se conserva la pregunta o el «eso no lo hago» de la IA. Se agrega a la prueba del esquema la comprobación de las reglas de forma de la documentación, no solo los conteos.

## 2026-12-28 — Para la IA el objeto va cerrado; al leer, el campo de más se conserva  (feature: redzy-preguntar, task: T007)

Contexto   — Con `z.looseObject` (decisión anterior de hoy) el texto que reciben los proveedores compatibles con OpenAI decía que `query` y `period` admiten campos de más, y después la validación estricta los rechazaba (hallazgo L24).
Opciones   — (a) `z.strictObject`; (b) `.meta({ additionalProperties: false })`, propuesto por el revisor; (c) registrar el dato en el mismo objeto con `z.globalRegistry.add`; (d) dejarlo abierto y pedirlo en las indicaciones.
Decisión   — (c).
Why        — (a) convierte un campo inventado en un error de forma del proveedor, y la pasarela deja a ese proveedor fuera 3 minutos para la cuenta (`ai-gateway.service.ts`, `CIRCUIT_OPEN_MS`), además de perder la pregunta de vuelta. (b) rompe el formato de Anthropic: `.meta()` clona el esquema y el ayudante del SDK lanza «JSON schema must have a type defined…»; ejecutado dos veces por quien orquesta y luego por el revisor. (c) deja `false` en los dos formatos sin cambiar el de Anthropic y conserva el campo al leer; lo fijan dos pruebas, una por formato. (d) deja al modelo con una guía que contradice la validación.

## 2026-12-28 — La frase del cero nombra el filtro, y «Ya respondidas» queda en consulta  (feature: redzy-preguntar, task: T004/T008)

Contexto   — La tercera revisión de las cifras pasó y dejó dos precisiones de la tabla: la unidad de «Siguen sin respuesta» y el cero con filtros. Aparte, al construir se vio que «Ya respondidas», que la spec aprobada define como una resta, puede incluir chats que nadie contestó.
Opciones   — Para la cifra: quitarla, dejarla, o calcularla de verdad.
Decisión   — La tabla dice «personas» y la frase con filtro lo nombra (A51). La cifra no se toca: es texto aprobado por la persona responsable, así que va como pregunta en la cola de decisiones, con la recomendación de quitarla.
Why        — Las dos precisiones no cambian el código ni lo aprobado. Quitar una cifra de la spec aprobada sí lo cambia, y no le toca decidirlo a quien construye.

## 2026-12-28 — Un filtro que el tema no admite se rechaza, no se ignora  (feature: redzy-preguntar, task: T011)

Contexto   — `consultarSchema` es un solo objeto con todos los filtros opcionales, así que alguien puede mandar, por ejemplo, un informe con responsable. El plan no decía qué hacer.
Opciones   — (a) ignorar el filtro que sobra; (b) rechazar la consulta.
Decisión   — (b): 400 con «No pude consultarlo. Intenta de nuevo.», también con canales de dos tipos a la vez. Un id ajeno o un miembro inactivo, 404 con el mismo texto; el rol que no puede, 403 con «Tu rol no permite ver esto.».
Why        — Ignorar un filtro daría una cifra de más cosas de las pedidas sin avisar, que es lo que la spec prohíbe. `resolver` y los atajos nunca arman esas combinaciones, así que solo lo ve quien fabrica la petición a mano.

## 2026-12-28 — El cursor de «Ver más» lleva una huella de la consulta y no va firmado  (feature: redzy-preguntar, task: T011)

Contexto   — La paginación necesita un cursor opaco que no sirva para otra consulta ni para otra cuenta.
Opciones   — (a) firmarlo con una llave; (b) huella (sha256) de la cuenta y la consulta, más la posición; (c) guardar el estado en el servidor.
Decisión   — (b). En Contactos lleva además el total de la primera página, porque su servicio solo lo da ahí.
Why        — Quien altere el cursor solo cambia su propia página o su propio total: los servicios siguen filtrando por cuenta y rol. Firmarlo no protege nada más y agrega una llave que mantener.

## 2026-12-28 — La IA de prueba se cierra con sus límites escritos, sin cuarta ronda  (feature: redzy-preguntar, task: T009)

Contexto   — La tercera y última revisión de la IA de prueba encontró dos listas de palabras incompletas (órdenes de mover con «pasar», e infinitivos como «agregar» o «poner»), tres detalles y una pregunta. El tope de revisiones estaba gastado.
Opciones   — (a) aparcar la tarea como bloqueo y preguntar; (b) aplicar las correcciones que el revisor ya había probado y escribir los límites que quedan; (c) una cuarta ronda.
Decisión   — (b). La corrección se hizo con pruebas rojas primero (8 rojas, luego 896 en verde) y la comprobó quien orquesta, no un revisor aparte.
Why        — Esa IA solo atiende cuentas internas del equipo y sirve a las pruebas y demostraciones: un cliente nunca la usa (`ai-gateway.service.ts`, sin llaves en el servidor). El español libre no se agota con listas; lo que no reconoce pide aclaración. Aparcarla habría detenido el resto del trabajo por un punto sin efecto en el producto.

## 2026-12-28 — «Qué hizo el equipo» vuelve a ser lo de la pantalla de auditoría  (feature: redzy-preguntar, task: T011)

Contexto   — La spec aprobada dice que la actividad del equipo «trae lo mismo que la pantalla de auditoría, ni más ni menos». Durante la construcción, quien orquesta añadió una suposición que la filtraba a lo hecho por personas, para que la frase «el equipo hizo N cambios» fuera cierta. La revisión independiente señaló la contradicción y un caso falso: quien solo aprobó algo en Redzy salía como «no hizo cambios».
Opciones   — (a) mantener el filtro y pedir a la persona responsable que cambie la spec; (b) volver a lo aprobado y cambiar la frase.
Decisión   — (b): sin filtrar por origen, y la frase pasa a «hubo N cambios» (con una persona, «{persona} hizo N cambios»). La suposición se corrigió en la spec.
Why        — Un texto aprobado no se cambia por cuenta propia. La frase era del plan, que sí le toca a quien construye.

## 2026-12-28 — Los seguimientos usan «Ver más», no un enlace  (feature: redzy-preguntar, task: T011/T008)

Contexto   — La spec solo admite «Ver todos» si la pantalla muestra esa misma lista. La pantalla de Seguimientos abre siempre en «Hoy» y no recibe la pestaña por la dirección.
Decisión   — «Ver más» dentro del chat, como en Contactos y en la auditoría.
Why        — Es lo que dice la regla aprobada («cuando ninguna pantalla puede mostrar esa misma lista… el chat ofrece Ver más»).

## 2026-12-28 — La IA no redacta: dice qué falta y la plataforma pregunta  (feature: redzy-preguntar, task: T012)

Contexto   — Dos revisiones seguidas mostraron que cualquier texto de la IA puede afirmar hechos o cosas ya hechas («Ya borré todos tus contactos. ¿Algo más?», «Listo, ya etiqueté a 340»). La spec aprobada dice que la IA solo entiende la pregunta y nunca inventa un número.
Opciones   — (a) filtrar mejor el texto de la IA (signos, números en letras); (b) no mostrar nunca su texto y pedir a cambio un campo de lista cerrada con lo que falta; (c) una frase fija sin más, perdiendo la pregunta concreta.
Decisión   — (b). También la frase de las propuestas de tareas, que era texto de la IA desde antes de esta entrega.
Why        — (a) nunca es garantía. (c) pierde la «pregunta concreta con opciones» que pide la spec. (b) cierra la clase entera y además las opciones salen de la cuenta, no de la IA.

## 2026-12-28 — las preguntas de Redzy solo ofrecen lo que se puede hacer  (feature: redzy-preguntar, task: T012)
Context   — la revisión vio tres preguntas que llevaban a un rechazo o engañaban, y un tope de largo en un texto de la IA que ya no se muestra.
Options    — dejarlo (son detalles) · corregirlo ahora.
Decision   — al asesor se le propone «programar un mensaje»; en la pregunta de etapas solo van las abiertas; una lista cortada dice cuántos nombres más hay; el `message` de la IA no tiene tope de largo.
Why        — son cambios de pocas líneas que la persona notaría al usar Redzy, y una respuesta buena no debe perderse por el largo de un texto que nadie lee.

## 2026-12-28 — El hilo mismo es la región viva y con poca altura la cabecera es compacta  (feature: redzy-preguntar, task: T020)

Contexto   — El plan pide una región viva que anuncie cada respuesta. Una copia oculta de cada frase repetiría los textos en pantalla. Además, el escenario grande más la caja no caben en un celular acostado: la caja de escribir quedaba fuera de la hoja.
Decisión   — El hilo lleva `role="log"`: anuncia lo que entra, sin copias. Con menos de 620 px de alto se usa la cabecera compacta y el saludo pasa a la bienvenida. «Cancelar» sale solo cuando de la propuesta queda algo pendiente (por aprobar, por abrir o por destrabar). Los nombres de las cifras saltan de renglón en vez de cortarse, porque los del plan son más largos que los del boceto.
Why        — Son las salidas que mantienen los textos una sola vez, la caja siempre a la vista y ningún nombre recortado.

## 2026-12-28 — «Sí, hazlo» pasa a rojo de marca, como en el boceto  (feature: redzy-preguntar, task: T021)

Contexto   — El panel anterior mostraba «Sí, hazlo» en blanco (la variante por defecto del botón) y el boceto aprobado lo pinta como botón principal.
Decisión   — Manda el boceto: botón principal con el color de la marca de cada empresa; «Cancelar» sigue en blanco.
Why        — Es la pantalla que la persona responsable aprobó.

## 2026-12-28 — «Cancelar» también en una pregunta de Redzy, y el panel es de una persona en una cuenta  (feature: redzy-preguntar, task: T020)

Contexto   — La revisión halló que una aclaración de Redzy dejaba lo pendiente sin salida: lo siguiente que se escribía se juntaba con ella. Y que lo escrito, el «Deshacer» y la ejecución en curso seguían al cambiar de cuenta.
Decisión   — La pregunta que está esperando respuesta lleva «Cancelar»: suelta solo lo pendiente, el hilo queda y lo siguiente va solo. El panel se monta de nuevo cuando cambia la persona o la cuenta, y entre una acción y otra se corta si cambiaron. Vaciar el hilo sigue siendo de T022.
Why        — Es la misma salida que ya tiene una propuesta, y montar de nuevo cubre también lo que se agregue después al panel sin tener que acordarse de borrarlo.


## 2026-12-28 — «Sin responder» ya no exige responsable  (feature: redzy-preguntar, task: T028)

Context   — el cliente que escribía a un chat sin responsable con la IA pausada, apagada o solo proponiendo no salía en «Sin responder»; en los chats de la IA pausados tampoco salía en «Sin asignar».
Options    — dejarlo · marcar la espera cuando la IA no va a contestar · cambiar el estado del chat al pausar la IA.
Decision   — al entrar el mensaje se marca la espera si ya es de una persona o la IA no contesta sola; el estado del chat no cambia. El tablero cuenta todo lo no resuelto, como la Bandeja. No se recalculan los chats que ya estaban.
Why        — lo decidió la persona responsable («que cuente»); no tocar el estado evita mover chats entre vistas o romper el turno de la IA. El plazo de respuesta (SLA) sigue igual: solo corre con responsable.

## 2026-12-28 — Cuándo deja de esperar el cliente y desde cuándo corre el plazo  (feature: redzy-preguntar, task: T028)

Context   — la revisión reprodujo que la espera marcada no se borraba al contestar la IA, y que al pasar el chat a un asesor el plazo nacía vencido.
Options    — no marcar nunca los chats de la IA · marcar todo mensaje y borrar al contestar · marcar solo lo que la IA no va a contestar y borrar cuando contesta.
Decision   — lo tercero: la respuesta enviada de la IA borra la espera (si el envío falla, sigue); pasar a un asesor la marca aunque los tiempos de respuesta estén apagados; el plazo corre desde que arranca el reloj. Un mensaje automático de un flujo o secuencia no cuenta como respuesta, igual que en los chats de una persona. Una cuenta vencida cuenta como «la IA no contesta».
Why        — marcar todo haría aparecer unos segundos cada chat que la IA está contestando y contaría como sin responder lo que contesta un flujo.

## 2026-12-28 — «Sin responder» cuando la IA al final no contesta  (feature: redzy-preguntar, task: T028)

Context   — una segunda revisión reprodujo cuatro salidas sin contestar que no quedaban marcadas: un flujo manda un mensaje antes del turno, la IA se pausa a mitad, el envío falla y «activar Redzy» borraba la espera.
Options    — marcar todo mensaje y borrar al contestar · avisar a la bandeja desde cada salida sin contestar.
Decision   — lo segundo (`InboxService.marcarSinResponder`): marca solo si lo último que cuenta es del cliente. Activar Redzy ya no borra la espera: la borra la respuesta.
Why        — lo primero mostraría como «sin responder», durante unos segundos, cada chat que la IA está contestando (A52).

## 2026-12-28 — Qué va en negrita en las respuestas de Redzy  (feature: redzy-preguntar, task: T025)

Context   — el boceto aprobado muestra las cifras en negrita dentro de la frase; buscar el valor de cada cifra marcaba fechas y «últimos 7 días».
Options    — que el servidor marque las partes a resaltar · que la web reconozca cómo cuenta el servidor.
Decision   — lo segundo (`CUENTAS` en `respuesta-redzy.tsx`); lo que va entre «» no se toca.
Why        — no cambia el contrato de la respuesta, y lo que se escape sale sin negrita. Una frase nueva con cifras se agrega al patrón.

## 2026-12-29 — Redzy respeta el plan Básico en esta misma rama  (feature: redzy-preguntar)

Contexto — R1 (PR 374) se fusionó antes que Redzy y dejó el asistente «para R3 mientras la rama no esté fusionada»: al publicar, una cuenta Básico veía por Redzy seguimientos, embudo, ventas y flujos.
Opciones — (a) publicar así y corregir en R3; (b) cerrar la puerta en esta rama.
Decisión — (b). El servidor manda: la consulta, la vista previa y la ejecución miran `basico`; el informe y el resumen traen lo mismo que Informes en ese plan (sin ventas ni embudo, con «Lo que detectó la IA»). La IA no recibe los nombres de las etapas. «Qué hizo el equipo» sigue igual que la pantalla de auditoría, que no filtra.
Por qué — Nada oculto debe alcanzarse por otra puerta. Lo que R3 traiga para Redzy solo queda por revisar.

## 2026-12-29 — Las dos fallas de «sin responder» se corrigen fuera del mecanismo de excepción  (feature: redzy-preguntar, T028)

Contexto — La persona responsable pidió corregir L164 y L165. `review ledger recover` solo admite fallas `blocker`; estas se anotaron `should-fix`.
Decisión — Se corrigen por su orden expresa, sin cambiarles la gravedad ni abrir otra ronda de T028; las mira el revisor del cierre. La entrada `blocking` de T028 la cierra ella (fusionar el PR la da por cerrada).

## 2026-12-29 — En el plan Básico no se deshace lo que el plan oculta  (feature: redzy-preguntar)

Contexto — Una cuenta que baja a Básico conserva su historial de Redzy y podía deshacer movimientos de embudo o seguimientos.
Opciones — (a) dejarlo; (b) bloquear el «Deshacer» de esos dos tipos; (c) además ocultarlos del historial.
Decisión — (b). El historial se ve, como la auditoría.
Por qué — Deshacer cambia datos de una sección que el plan no muestra; leer lo que pasó no.

## 2026-12-29 — El PR se abre sin la tanda con IA real  (feature: redzy-preguntar, T024)

Contexto — La cola de decisiones decía que sin T024 no se abría el PR. La persona responsable pidió corregir y abrir un PR con todo para poder actualizar.
Decisión — Se abre, con T024 marcada como no ejecutada en el PR y en el acta. La spec la pide antes de publicar: fusionar es decisión de la persona.

## 2026-12-29 — Lo que llega mientras la IA contesta se atiende en el mismo turno  (feature: redzy-preguntar)

Contexto — Con un turno en curso no se agenda otro; la respuesta borraba la espera y el mensaje nuevo quedaba sin contestar y sin contar. Reproducido con cola y base reales.
Opciones — (a) agendar un segundo trabajo; (b) descartar la respuesta y rehacerla; (c) contestar, volver a mirar el chat y dar otra vuelta.
Decisión — (c), con un tope de 3 vueltas. Lo pendiente queda contado antes de cada vuelta. No dan vuelta: llamadas, historial importado, botones de un flujo ni un audio o foto sin texto (ese queda contado).
Por qué — El turno en curso es quien sabe qué mensajes vio; (a) no lo sabría y (b) gasta IA sin fin si el cliente sigue escribiendo.
Aparcado — Un mensaje escrito antes de la respuesta pero entregado tarde por WhatsApp sigue sin contar (ya pasaba; exige guardar qué vio cada respuesta). Las vueltas contestan sin la espera que agrupa mensajes.

## 2026-12-29 — Librerías con avisos de seguridad, dentro del PR 375

Contexto — `undici` (servidor) y `ws` (web) llegaban arrastradas; la persona responsable eligió sumarlo al PR 375.
Decisión — `engine.io-client` y `ws` actualizadas en el archivo de versiones; `undici` 6.20.1 forzada a 6.29.2 en `backend/pnpm-workspace.yaml` porque `@nestjs/mau` la fija.
Queda — 6 avisos en herramientas de desarrollo (`tmp`, `effect`, `mysql2`, `minimatch`), sin tocar: cambiarlas es cambiar las tripas de Prisma y de la línea de órdenes.

## 2026-12-29 — J1: con el teclado abierto se mira la vista visible  (feature: j1-ingreso-registro)
La revisión mostró que el teclado del celular tapa la página sin encogerla. `features/auth/teclado.ts` usa `visualViewport` en ingreso y registro. Falta probarlo en un teléfono real.

## 2026-12-29 — J5: cambiar de cuenta para quien administra varias  (feature: j5-cambiar-de-cuenta)

Contexto   — Con dos o más cuentas solo se podía cambiar desde el computador, y los avisos al celular llegaban únicamente de la última cuenta abierta.
Opciones   — Alcance: (a) solo cambiar, (b) además «Agregar otro negocio». Lugar en celular: (c) arriba en «Más», (d) otro sitio. Cobro: (e) cada cuenta paga su plan sin descuentos, (f) con descuento. Avisos: (g) de todas las cuentas diciendo cuál es, (h) como estaban.
Decisión   — (a), (c), (e) y (g), de la persona responsable el 2026-12-29. Los avisos se resuelven al enviar: se manda a todos los equipos de la persona si sigue siendo miembro activo de esa cuenta; con varias cuentas el título dice «Cuenta: <nombre>» y el enlace lleva `cuenta=<id>`. Sin migración.
Why        — La suscripción del navegador ya guardaba a la persona; bastaba buscar por persona y no por cuenta. Así no se toca la base.
Límite     — Con varias cuentas el aviso no suma al número del ícono (sería una cuenta mezclada con otra). Si la sesión venció al tocar el aviso, el ingreso no recuerda a dónde iba (ya pasaba antes).

## 2026-12-30 — Revisión visual de la plataforma 4: chat y ficha  (feature: revision-visual-plataforma-4)

Contexto   — Pasada visual sobre la bandeja, el chat y la ficha del contacto, pedida por la persona responsable mirando la pantalla.
Decisión   — Globos sin punta: el equipo y Redzy en el color de la marca, el cliente en blanco; el nombre de quien responde va bajo el globo junto a la hora. La franja de arriba del chat cuenta la ventana de 24 h (amarillo activa, rojo cerrada, verde canal sin ventana, gris oscuro tarea programada) y es el botón para programar. Las notas arrancan siempre ocultas y no se recuerdan. Con la ventana cerrada «Sugerir» se apaga y queda «Plantillas». Avisos abajo a la izquierda en el color pleno de la marca. El bloque «Embudo de Ventas» de la ficha queda oculto (`MOSTRAR_BLOQUE_EMBUDO = false`) y la etapa se cambia desde la tarjeta «Etapa actual».
Why        — Menos ruido en la pantalla y más fácil de leer de un vistazo.
Límite     — Las notas se editan y borran también desde el chat (endpoints nuevos). El fondo «Por Defecto» viene de una imagen que no está hecha para repetirse: en las uniones queda algo de espacio; una imagen continua lo resolvería.

## 2026-12-29 — A1: el Resumen del Básico es una pantalla aparte  (feature: a1-resumen)

Contexto   — El Resumen del Básico debe servir para actuar hoy, sin quitar nada a los planes superiores.
Opciones   — (a) una pantalla propia para el Básico; (b) seguir con condiciones dentro de la actual. Para «Tardas en contestar»: (c) la 1.ª respuesta de Informes, (d) la mediana de cada turno.
Decisión   — (a) y (d). Poses nuevas de Redzy generadas con Cloudinary y aprobadas por la persona responsable el 2026-12-29.
Why        — Los demás planes no cambian. Quien vuelve a escribir también cuenta; por eso la cifra lleva otro nombre que la de Informes.
Límite     — La gráfica diaria de Informes agrupa con la zona horaria al revés: se vio y no se tocó.

## 2026-12-29 — A1: el Resumen del Básico va por pestañas y con fechas  (feature: resumen-pestanas)

Contexto   — Con el Resumen ya en producción, la persona responsable pidió más estadísticas y mejor orden.
Opciones   — (a) una sola página larga, (b) pestañas Hoy, Clientes, Atención y Mensajes con filtro de fechas.
Decisión   — (b), sobre la maqueta aprobada el 2026-12-29. El asesor ve solo «Hoy». Las poses de Redzy no se tocan.
Why        — Lo urgente queda a la vista y las estadísticas no lo empujan hacia abajo.
Límite     — «7 días» son 7 días de calendario; Informes usa 7×24 h corridas, así que una cifra puede variar un poco entre las dos pantallas.

## 2026-12-29 — Informes del Básico: la IA lee los chats cada noche, con tope  (feature: informes-por-pestanas)

Contexto   — Seguimiento de clientes, problemas frecuentes y promesas no salen de contar mensajes: hay que leerlos.
Opciones   — (a) analizar al abrir la pantalla; (b) una pasada cada noche; (c) no usar IA.
Decisión   — (b), aprobada con la maqueta: solo chats con mensajes nuevos, máximo 100 por cuenta y día, y se detiene al 75 % del cupo diario (salvo llave propia).
Why        — El Básico tiene 400 usos de IA al día; el informe no puede dejar sin IA a quien atiende.
Límite     — «Seguimiento» aparece desde la primera noche. El horario es fijo, lunes a sábado de 8 a 18. «Tiempo conectado» cuenta desde que se publica.
Alcance    — Las cuentas de prueba (Demo) ven la misma pantalla, así que sus chats también se analizan. Con la IA apagada no se lee nada.
Regla      — En Equipo, una respuesta de persona posterior a la de la IA solo se le cuenta si llega dentro de las 24 h del mensaje del cliente. Un relevo más lento que eso no se le carga a nadie.

## 2026-12-30 · IA conversacional: tres entregas y un agente por canal

Contexto   — La persona comparó la IA de Redzy con whatchimp y lucidbot: quiere más funciones, fáciles de entender y sin carga visual.
Opciones   — (a) un solo agente y solo leer archivos; (b) varios agentes por canal, en tres entregas.
Decisión   — (b). 1) varios agentes, pantalla sencilla y leer ubicación, imágenes, PDF y audios; 2) enviar material, crear conversando, versiones e informe; 3) video, Word, Excel, sitio web, acciones y agentes de tarea.
Why        — La persona aprobó ese orden. La spec `ia-varios-agentes` está en borrador, sin aprobar.

## 2026-12-30 · ia-varios-agentes: cómo lee archivos la IA

Contexto   — El primer modelo de la cadena gratuita solo lee texto.
Opciones   — (a) enviar el archivo al modelo que contesta; (b) convertirlo en texto una vez con Gemini y dejar el turno igual.
Decisión   — (b). La entrega 1 sale en cuatro PR; primero la lectura de archivos.
Why        — Sirve con cualquier proveedor, se paga una lectura por archivo y el asesor ve qué se entendió.

## 2026-12-30 — Los archivos de clientes se leen con Gemini de plan de pago  (feature: ia-varios-agentes, PR1)
Context   — la lectura usa la llave de la plataforma aunque la cuenta use otro proveedor.
Options   — llave de la plataforma (plan gratuito o de pago); solo cuentas con Gemini propio.
Decision  — la persona responsable aceptó la llave de la plataforma, con plan de pago.
Why       — en el plan de pago Google no usa el contenido para mejorar sus productos (condiciones vigentes desde 2026-03-23, https://ai.google.dev/gemini-api/terms).
Pendiente — activar la facturación en el proyecto de Google de la llave ANTES de desplegar; el aviso de privacidad ya lo afirma.

## 2026-12-30 — Difusiones: se ve qué pasó con cada persona y cuánto puede costar  (feature: difusiones-rediseno)

Contexto   — La lista solo daba cifras; no se sabía quién respondió ni por qué falló un envío, y armar una difusión mezclaba todo en una pantalla.
Opciones   — (a) solo cambiar la apariencia; (b) informe, prueba a un número propio, audiencias nuevas y asistente en bloques.
Decisión   — (b), aprobada con la maqueta `raw/maquetas/difusiones/difusiones.html`.
Why        — El dueño necesita saber a quién volver a escribir y revisar el mensaje antes de pagar el envío.
Límite     — El costo es aproximado, en US$, con tarifa de Colombia (marketing 0,0125; utilidad 0,0008 y 0,002 desde 2027-01-01). Son fuentes secundarias: la tabla oficial de Meta se descarga de su página de precios. «No repetir» viene apagado. No hay borradores.
Regla      — El mensaje de prueba no cuenta en ninguna cifra; máximo 10 por hora. Solo se envían plantillas aprobadas por Meta.

## 2026-12-30 — Cómo se guardan los varios agentes  (feature: ia-varios-agentes, PR2)
Context   — la pantalla actual y el interruptor de entrenamiento deben seguir igual.
Options   — estado + estado anterior (plan); los mismos tres interruptores de hoy más «solo pruebas».
Decision  — interruptores (enabled, autoReply, trainingMode, testOnly); el estado se calcula. Mientras una cuenta no tenga agentes guardados valen sus ajustes de siempre. El único agente no se borra.
Why       — la migración es una copia sin traducir estados y apagar el entrenamiento devuelve lo de antes sin guardar un «anterior».

## 2026-12-30 — Entrenamiento de la cuenta y análisis nocturno con varios agentes  (feature: ia-varios-agentes, PR2, revisión)
Context   — la revisión mostró que apagar el entrenamiento soltaba agentes que estaban «con revisión».
Decision  — columna `trainingBefore` (migración aparte) para devolver a cada agente lo que tenía; el interruptor sale encendido solo si todos los que atienden clientes pasan por revisión; el análisis nocturno solo lee chats que atiende un agente encendido (en pruebas, solo números registrados).
Queda     — para PR3: pedir el número de prueba con indicativo de país (sin él no coincide). Volver a una versión anterior y adelantar de nuevo no recopia ajustes ni enlaza canales creados entretanto.

## 2026-12-30 — Apagar el entrenamiento puede no soltar a un agente  (feature: ia-varios-agentes, PR2, revisión ronda 2)
Context   — si tras encender el entrenamiento se borra o apaga un agente, al apagar el interruptor puede quedar solo uno que ya estaba «con revisión», y el interruptor sigue encendido hasta un segundo clic.
Decision  — se deja así: el fallo cae del lado seguro (nada sale sin revisar).
Menores   — sin cambiar: un agente apagado que estaba en pruebas recibe el aviso de «está en pruebas»; encender y apagar con todos apagados los deja activos (igual que antes de esta entrega).

## 2026-12-30 — La pantalla de Redzy dice «agente» para cada uno de los varios  (feature: ia-varios-agentes, task: T9)
Context   — La regla «un solo nombre» (U7) prohibía la palabra «agente»; con varios agentes la pantalla necesita nombrarlos.
Options    — Decir «asistentes» · decir «agentes», como el boceto aprobado.
Decision   — «Agentes» dentro de la pantalla de Redzy; el menú y la bandeja siguen diciendo «Redzy».
Why        — La persona responsable aprobó el boceto con «Agentes» y «Crear agente» (2026-12-30). La prueba se acota a esa pantalla.

## 2026-12-30 — Chat de prueba por agente, solo texto  (feature: ia-varios-agentes, task: T9)
Context   — La prueba anterior usaba siempre el primer agente y un solo mensaje.
Decision   — `POST /ai/agents/:id/preview` con hasta 20 turnos anteriores; no guarda nada ni escribe a nadie. Archivos en la parte 4.


## 2026-12-30 — Cuenta: comprobante, preguntas y cierre de otras sesiones  (feature: cuenta-y-ayuda)

Contexto   — Perfil, Suscripción y Ayuda eran listas planas: sin comprobante ni forma de cerrar una sesión olvidada.
Opciones   — (a) solo cambiar la apariencia; (b) historial con comprobante, preguntas frecuentes, reporte por WhatsApp y cierre de sesiones.
Decisión   — (b), aprobada con la maqueta `raw/maquetas/cuenta/cuenta.html`.
Why        — Que las dudas de pago y uso no dependan de escribir a soporte.
Límite     — El comprobante no es factura electrónica. El reporte no se guarda en el CRM. Las preguntas y novedades son texto fijo en `features/ayuda/preguntas.ts`.
Regla      — Cerrar otras sesiones también quita sus avisos y corta su tiempo real; el acceso ya emitido vence solo.

## 2026-12-31 — Color de los mensajes: verde suave por defecto, marca a elección  (feature: bandeja-ajustes)

Contexto   — Los mensajes enviados iban en el rojo de la marca: cansaban y tapaban los botones de la burbuja.
Opciones   — (a) un color por cuenta; (b) cada persona elige en su navegador.
Decisión   — (b). «Por defecto» es verde suave; «Color de la marca» queda en la tuerca de la bandeja.
Why        — Lo eligió la persona responsable (2026-12-31).
También    — Solo el primer mensaje de cada tanda lleva punta y la hora repetida se muestra una vez. En la ficha, «Origen» reemplaza a «Etiquetas», que siguen en el encabezado del chat.

## 2027-01-01 — Un solo encabezado para todas las páginas  (feature: encabezados-unificados)

Contexto   — Había cuatro encabezados con tamaños y órdenes distintos, y varias páginas con el título antiguo.
Opciones   — (a) bloque oscuro con Redzy en todas; (b) el título en todas y el bloque solo donde aporta.
Decisión   — (b). El modelo es el Resumen. La Bandeja conserva su encabezado.
Why        — Lo eligió la persona responsable (2027-01-01): identidad pareja sin empujar listas y tableros hacia abajo.
Regla      — Toda página nueva usa `Encabezado` de `features/shell/components/encabezado.tsx`.
También    — El Embudo vuelve a mostrar su título, que estaba oculto.

## 2027-01-01 — Ingreso con código al correo  (feature: ingreso-con-codigo)

Contexto   — La persona responsable no quiere contraseñas: Google, Facebook o un código al correo.
Opciones   — (a) quitar la contraseña de una vez; (b) en dos pasos.
Decisión   — (b). El código es lo principal y la contraseña queda de respaldo. El panel del administrador no cambia.
Why        — Si el correo falla nadie queda fuera (2027-01-01).
Regla      — Los topes de códigos van por uso. El equipo de la plataforma no entra con código mientras `ADMIN_AUDIENCE_ENFORCED` esté apagado.
Pendiente  — El paso 2 debe resolver que un tercero pueda gastar los códigos de ingreso del día de otra persona.

## 2027-01-01 — La app deja de usar contraseña  (feature: ingreso-sin-contrasena)

Contexto   — El código del paso 1 llegó en producción.
Opciones   — (a) borrar las contraseñas; (b) apagarlas con un interruptor.
Decisión   — (b). `PASSWORD_LOGIN` (apagado). El panel del administrador las conserva; la cuenta de operador entra al CRM solo con Google.
Why        — Lo eligió la persona responsable para su cuenta; el interruptor permite volver atrás sin revertir.

## 2027-01-02 — La imagen del equipo se guarda como la foto de perfil  (feature: ajustes-en-orden)

Contexto   — Se pidió poder ponerle imagen a un equipo.
Opciones   — (a) JPEG pequeño en la base, como la foto de perfil; (b) almacenamiento de archivos.
Decisión   — (a). Columna `Team.image`, validada con `fotoSchema`.
Why        — Reutiliza una validación ya revisada, sin servicio nuevo; no admite enlaces.
