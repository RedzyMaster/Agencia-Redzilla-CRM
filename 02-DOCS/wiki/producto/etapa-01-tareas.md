# Tareas · Etapa 01 · Plan Básico de Redzy

Actualizado el 28 de diciembre de 2026. Versión visual, por persona: [etapa-01/tareas.html](etapa-01/tareas.html). Qué se construye y por qué: [PRD](etapa-01-prd.md).

> Este archivo se genera desde `etapa-01/datos.mjs`. Para cambiarlo, editar ese archivo y correr `node 02-DOCS/wiki/producto/etapa-01/generar.mjs`.

Son 9 tareas y 0 arreglos. Cada una es un PR hacia `desarrollo` y se da por hecha solo cuando cumple su criterio, probada en computador y en celular.

## Orden

| Tanda | Qué deja funcionando | Tareas |
| --- | --- | --- |
| 6. Cierre para abrir al público | Bold y los pagos de punta a punta, y la prueba final antes de abrir al público. | S3, S10 |
| 5. Para salir a vender | El entorno aparte del administrador (aspecto, soporte acotado, subdominio y segundo factor), y las pantallas y avisos programados del cobro por calendario. | X4, X5, X6, X7, P2, P3, P5 |


## Quién lleva qué

| Persona | Frente | Tareas | Arreglos | Total |
| --- | --- | --- | --- | --- |
| Edwin | Entorno aparte del administrador, pantallas y avisos del cobro por calendario, y la salida a vender | 9 | 0 | 9 |

## Estándar de celular que cumple cada tarea

- Se prueba a 375 px de ancho (celular) y a 1366 px (computador) antes de cerrar el PR.
- Nada se desplaza de lado: tablas anchas pasan a tarjetas o a una lista.
- Todo botón o enlace táctil mide al menos 44 px de alto.
- El botón principal queda visible aunque el teclado esté abierto.
- Los formularios van en una columna y cada campo abre el teclado correcto (correo, número, texto).
- Las ventanas emergentes en celular suben desde abajo y se cierran deslizando o con un botón claro.
- Nada tapa la barra inferior ni la barra de escribir del chat.
- Los textos no se cortan ni se montan; si no caben, bajan de línea.
- Contraste AA y respuesta visible en menos de 400 ms (reglas 13 y 14 de la constitución).
- Cada pantalla trae su prueba de Playwright en tamaño de celular además de la de escritorio.

## Edwin

**Frente:** Entorno aparte del administrador, pantallas y avisos del cobro por calendario, y la salida a vender

**Módulos que toca:** M2 Prueba, suscripción y pago · M15 Administrador

### Edwin · Tanda 6: Cierre para abrir al público

#### S3 · Bold y pagos de punta a punta

**Tarea** · Plataforma · Módulo M2 · Sin dependencias

**Qué se construye**

- Mirar en el código el webhook de Bold (backend/src/modules/billing: bold-signature, bold-event) y decirme la URL exacta que debo registrar en Bold (https://<dominio>/api/webhooks/bold) y cómo se valida la firma.
- Revisar con pruebas que un pago con monto distinto al esperado (MISMATCH) queda anotado y no activa la cuenta, y que un pago repetido no cobra dos veces; si falta alguna prueba, agregarla.
- Escribirme una guía sencilla para registrar el webhook y las llaves en el servidor y para hacer un pago real de prueba del monto proporcional.
- Acompañarme en ese pago real: ver que la cuenta queda activa hasta la fecha correcta (el día 6 a las 00:00 de Colombia), que sale el comprobante y que el equipo lo ve en «Empresas».
- Anotar en deploy/README.md la sección «Bold en producción» sin secretos.

**Se da por hecha cuando:** El webhook está registrado y probado, un pago real activa la cuenta hasta la fecha correcta, un monto distinto queda anotado sin activar, y la guía está escrita sin secretos.

**En celular:** Probar el pago real desde un celular: el botón de pagar queda visible y se vuelve a Redzy.

**Ojo:** Antes de ejecutar, la ventana te hace estas preguntas: ¿Ya tienes las llaves reales de Bold y el comercio aprobado para cobrar? ¿Ya le preguntaste a Bold si la cuenta permite cobro recurrente con tarjeta guardada? (No bloquea la salida; decide si más adelante se automatiza.) Toca plata: necesita aprobación humana antes de fusionar cualquier cambio. No pongas llaves en el repositorio ni en el chat.

#### S10 · Prueba final antes de abrir al público

**Tarea** · Plataforma · Módulo M15 · Depende de S3, P5, X6

**Qué se construye**

- Recorrer con una cuenta nueva real, paso a paso y con capturas: registro propio, bienvenida, tour, conectar un WhatsApp real y ver la bandeja, Redzy, y el fin de la prueba con su bloqueo.
- Pagar con el monto proporcional y ver que la pantalla explica el cálculo y la cuenta queda activa hasta la fecha correcta.
- Verificar la gracia del 1 al 5 y el corte del día 6 con fechas simuladas si no se puede esperar, y que llegan los avisos por WhatsApp desde el número de soporte al del dueño.
- Verificar que un cliente no entra al administrador (por su dirección y por la de clientes) y que el administrador entra por su ingreso propio y no ve la bandeja.
- Todo el recorrido del cliente, del registro al pago, en un celular real (375 px) sin pantallas cortadas.
- Entregarme un informe con lo que pasó, lo que falló y la lista de comprobación final de salida marcada.

**Se da por hecha cuando:** Una cuenta nueva completa todo el recorrido sin errores, el cobro y los avisos funcionan en sus fechas, los dos entornos están separados, y el informe final queda en mi mano con la lista de salida marcada.

**En celular:** El recorrido completo del cliente se hace en un celular real sin pantallas cortadas.

**Ojo:** Antes de ejecutar, la ventana te hace estas preguntas: ¿Tienes un número de WhatsApp de prueba y un celular real para la prueba final? ¿En qué dirección está el entorno de pruebas finales (producción o uno igual)? No uses cuentas ni números de clientes reales. Nunca envíes avisos reales a personas que no sean mi número de prueba. Si algo falla, anótalo y arma la lista: no lo arregles aquí sin preguntarme.

### Edwin · Tanda 5: Para salir a vender

#### X4 · Entorno visual aparte del administrador

**✔ Terminada** · **Tarea** · Plataforma · Módulo M15 · Sin dependencias

**Qué se construye**

- Mover las cinco pantallas (Empresas, Consumo IA, IA de la plataforma, Soporte, Auditoría) de frontend/src/app/(app)/admin/* a un grupo de rutas propio con su layout y menú (AdminShell), sin bandeja ni menú de cliente.
- Quitar el bloque del administrador del menú del cliente, del menú móvil «Perfil» y de la paleta de comandos (sidebar.tsx ~301, mobile-nav.tsx ~49, command-palette.tsx ~20-32, navigation.ts PLATFORM_NAV).
- Guarda de pantalla: quien no sea operador es sacado de ahí (hoy solo se esconden los enlaces).
- Su propio aspecto, para que no se confunda con la app de clientes.

**Se da por hecha cuando:** El administrador se ve y se navega como una plataforma aparte, sin nada de la app de clientes; un cliente que escribe una dirección de administrador es sacado; el menú del cliente ya no muestra nada del administrador.

**En celular:** Todo el entorno del administrador se usa completo en 375 px con su propio menú móvil.

**Ojo:** Cambia muchas pantallas: no cambies lo que hacen, solo dónde viven y cómo se enmarcan. Coordina con X5 y X6: tocan archivos cercanos; parte de origin/desarrollo.

#### X5 · «Entrar» como soporte acotado

**✔ Terminada** · **Tarea** · Plataforma · Módulo M15 · Sin dependencias

**Qué se construye**

- Hoy «Entrar» deja al operador como dueño (OWNER) de la cuenta del cliente (backend account.guard.ts ~61-69; frontend entrar-a-cuenta.tsx ~43-46) y puede escribir en datos del cliente.
- Pasa a ser una sesión de soporte acotada: el motivo obligatorio sigue como hoy; un aviso permanente y visible «estás en la cuenta de otro» con botón para salir; solo lectura por defecto; la escritura pide un permiso explícito y queda auditada (el motivo ya se audita en modules/audit/entrada-de-operador.ts).
- El permiso caduca como hoy (VIGENCIA_DE_ENTRADA_MS).
- El tiempo real (realtime.gateway.ts ~74) respeta lo mismo.

**Se da por hecha cuando:** Un operador que entra a una cuenta ve siempre el aviso, no puede escribir sin permiso explícito, y cada entrada y cada escritura queda auditada y caduca.

**En celular:** El aviso y el botón de salir se ven y se usan en 375 px sin tapar la barra de escribir.

**Ojo:** Toca permisos y auditoría: necesita aprobación humana antes de fusionar. Probablemente crea migración (permiso de escritura): necesita mi aprobación.

#### X6 · Subdominio y despliegue del administrador

**Tarea** · Plataforma · Módulo M15 · Depende de X4

**Qué se construye**

- El subdominio propio en el despliegue (Dokploy / Traefik), con CORS y cookies solo para esa dirección (hoy un solo origen, backend main.ts ~20).
- El entorno del administrador se sirve únicamente desde ahí; la app de clientes ya no lo sirve.
- Variables y pasos documentados en deploy/README.md, con la forma de volver atrás.

**Se da por hecha cuando:** En el despliegue, admin.<dominio> sirve solo el entorno del administrador con su propia cookie; la dirección de clientes ya no lo muestra; la guía de despliegue lo explica paso a paso.

**En celular:** Se ingresa al subdominio desde el celular y todo funciona.

**Ojo:** Toca el despliegue: no despliegues tú; deja los pasos escritos y las pruebas en local. No toques variables reales del servidor; los ingresos y llaves los hago yo.

#### X7 · Segundo factor para operadores

**✔ Terminada** · **Tarea** · Plataforma · Módulo M15 · Sin dependencias

**Qué se construye**

- Al ingresar como operador, además de la contraseña, se pide un código de una aplicación de códigos.
- Activación guiada la primera vez, con un QR y códigos de recuperación.
- Recuperación segura si se pierde el teléfono (otro operador o la persona responsable).
- Todo queda auditado: activación, ingreso con código, recuperación.

**Se da por hecha cuando:** Un operador no entra sin su código; la primera vez lo activa con una guía; si pierde el teléfono hay una forma segura de recuperar; todo queda auditado y con pruebas.

**En celular:** La activación y el ingreso con código se usan completos en 375 px.

**Ojo:** Toca autenticación: necesita aprobación humana antes de fusionar. Crea migración: necesita mi aprobación. No guardes secretos en texto plano; usa lo que ya cifra el proyecto.

#### P2 · Pasar las cuentas existentes al calendario

**✔ Terminada** · **Tarea** · Plataforma · Módulo M2 · Sin dependencias

**Qué se construye**

- Un comando que primero solo muestra (sin cambiar nada) una tabla con cada cuenta: nombre, fecha de corte actual y fecha de corte nueva por calendario.
- Regla de seguridad: a nadie se le acorta el plazo por el cambio; la fecha nueva es la mayor entre la actual y la del calendario. Las cuentas en prueba conservan sus 5 días.
- Sólo después de que yo apruebe la tabla, un segundo paso la aplica, anotando en el registro de auditoría el cambio de cada cuenta.
- Dejar escrito cómo volver atrás (guardar las fechas anteriores antes de cambiar).
- Revisar con cuidado las cuentas Demo y las del equipo (cuentas internas que no cuentan como clientes).

**Se da por hecha cuando:** Ninguna cuenta existente queda bloqueada ni con menos plazo por el cambio; cada una tiene su fecha por calendario; existe la tabla previa, el registro de cambios y la forma de revertir.

**En celular:** No hay pantalla en esta tarea.

**Ojo:** Toca datos reales y necesita migración: necesita mi aprobación antes de aplicarla. Nunca la corras contra la base redzy de la persona ni en producción: solo en tu base de pruebas; la aplicación real la hago yo. Revisa las cuentas existentes antes de desplegar.

#### P3 · Pantallas de pago y cuenta bloqueada explicadas

**✔ Terminada** · **Tarea** · Plataforma · Módulo M2 · Sin dependencias

**Qué se construye**

- La pantalla de pago muestra cuánto, por qué y hasta cuándo, en palabras sencillas. Ejemplo: «Pagas 7 días de diciembre ($18.067) más enero completo ($80.000) = $98.067. Tu plan queda activo hasta el 5 de febrero». Con el desglose a la vista antes de ir a Bold.
- Del 1 al 5 de cada mes aparece un aviso fijo en la app: «Ya empezó tu mes. Paga antes del 5 para no perder el servicio», con los días que quedan.
- La pantalla de cuenta bloqueada dice que se cortó por falta de pago, cuánto debe pagar ahora y recuerda que puede desconectar sus canales.
- Los textos salen de lo que devuelve calcularCobro (backend/src/modules/tenancy/cobro-calendario.ts); no se calcula nada en la pantalla.

**Se da por hecha cuando:** El cliente entiende cuánto paga y por qué antes de pagar; durante la gracia ve un aviso con los días que le quedan; bloqueado ve qué pagar para volver.

**En celular:** Todo se ve completo a 375 px: desglose, aviso de gracia y botón de pagar siempre visible con el teclado abierto.

**Ojo:** Usa los textos en español sencillo de la app; nada de «prorrateo» a la vista del cliente: se dice «los días que faltan del mes». No cambies el diseño del ingreso.

#### P5 · Avisos de cobro por plantillas de WhatsApp

**Tarea** · Plataforma · Módulo M2 · Sin dependencias

**Qué se construye**

- Un proceso programado todos los días a las 8:00 (hora de Colombia), que usa el programador que ya existe (@Cron), mira cada cuenta y envía el aviso que toque con AvisosSoporteService (backend/src/modules/avisos-soporte). Una cuenta se mira solo una vez por aviso y período.
- Prueba: al día 3, el último día y el día del bloqueo.
- Cada mes: el 25 («se acerca el corte»), el 1 («ya puedes pagar, tienes hasta el 5»), el 4 («te quedan 2 días»), el 5 («último día de gracia») y el 6 si no pagó («tu cuenta se cortó, paga para reactivarla»). Los avisos de cobro no se envían a quien ya pagó el mes.
- Pago: confirmación al pagar (se engancha al evento PAGO_CONFIRMADO que ya existe) y aviso si Bold rechaza (PAGO_FALLIDO).
- Los textos de las 10 plantillas se entregan listos para que yo los mande a aprobar a Meta (categoría Utilidad), con sus variables ({{1}} nombre, {{2}} cuenta, {{3}} enlace de pago, monto y fecha) y ejemplos. La aprobación de Meta tarda días y no depende del código: ten los textos escritos desde el primer día.
- Mientras una plantilla no esté aprobada, el aviso queda en espera y no falla la tarea.
- El equipo ve el historial de avisos de cada cuenta en «Empresas».

**Se da por hecha cuando:** Cada cuenta recibe en su día el aviso que le toca, una sola vez, por el número de soporte y al WhatsApp del dueño; quien ya pagó no recibe avisos de cobro; las 10 plantillas están redactadas para Meta; el historial se ve en Empresas; hay pruebas de cada fecha con un reloj simulado.

**En celular:** El historial de avisos en Empresas se ve completo a 375 px.

**Ojo:** Toca mensajes a personas: necesita aprobación humana antes de fusionar. Nunca envíes avisos reales durante las pruebas: reloj y envío simulados. Las plantillas son de Utilidad; nada de tono de promoción.
