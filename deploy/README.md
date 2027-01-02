# Despliegue en Dokploy (VPS Hostinger)

El VPS ya ejecuta Dokploy con Traefik en los puertos 80/443. Redzilla se despliega como una aplicación **Compose** más; no publica puertos en el host ni toca otros proyectos.

Servicios: `redzilla-db` (Postgres), `redzilla-cache` (Redis), `redzilla-backend` (NestJS) y `redzilla-web` (Next.js). Todos llevan prefijo propio porque los dos últimos se unen a la red compartida `dokploy-network`, donde el nombre del servicio es un alias DNS visible para los demás proyectos. Traefik enruta `https://<dominio>/api` y `/socket.io` al backend y el resto a la web, con certificado Let's Encrypt.

## Qué rama es producción
**`desarrollo` es producción.** Dokploy despliega esa rama (Provider → Branch = `desarrollo`). Cada pull request que se fusiona a `desarrollo` llega a los clientes en el siguiente Redeploy; con el auto-deploy activo, en cuanto GitHub avisa. `main` no se despliega: es solo un punto de regreso y no se toca sin que la persona responsable lo pida. Esta es la única explicación; `CLAUDE.md`, el README de la raíz y la constitución (regla 5) apuntan aquí.

Cómo se despliega: fusionar el PR a `desarrollo` → en Dokploy, **Deploy** (o esperar al auto-deploy) → comprobar `https://<dominio>/api/health` (200).

## Lista de variables (Environment de Dokploy)
Los nombres y su explicación están en `deploy/.env.production.example`. Los valores reales solo se ponen en Dokploy, nunca en git ni en el chat.

**Se incrustan al compilar la web → si las cambias hace falta Redeploy (reconstruir):**
- [ ] `DOMAIN` (de ahí sale `NEXT_PUBLIC_SOCKET_URL`; si cambia el dominio, hay que reconstruir).
- [ ] `NEXT_PUBLIC_SOPORTE_WHATSAPP`: número de asistencia con indicativo y solo números. Vacía, el botón de asistencia abre WhatsApp sin número.
- [ ] `NEXT_PUBLIC_LLAMADA_URL`: enlace https del calendario de la llamada gratis. Vacía, el botón escribe por WhatsApp.

**Se leen al arrancar la API → basta reiniciar/Redeploy de la API, sin recompilar la web:**
- [ ] Obligatorias (sin ellas no arranca): `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`, `WHATSAPP_VERIFY_TOKEN`, `META_APP_SECRET`, `BOLD_SECRET_KEY`.
- [ ] Meta (conexión guiada): `META_APP_ID`, `META_EMBEDDED_CONFIG_ID`. Sin ellas el botón «Conectar WhatsApp» queda apagado.
- [ ] Bold: `BOLD_IDENTITY_KEY` (y `BOLD_SECRET_KEY` de arriba). Paso a paso: `deploy/bold.md`.
- [ ] Correo: `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`. Sin ellas, el registro público queda apagado y la app entra con contraseña.
- [ ] Ingreso: la app entra con código al correo, Google o Facebook. `PASSWORD_LOGIN=true` devuelve la contraseña si el correo falla (volver a desplegar).
- [ ] Avisos push: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (las tres o ninguna).
- [ ] Solo para la semilla (una vez): `SEED_PASSWORD`.
- [ ] Opcionales: `API_RATE_LIMIT_PER_MINUTE`, `PUBLIC_API_DOCS`, llaves de IA, `GOOGLE_MAPS_API_KEY`.
- [ ] Administrador: `ADMIN_AUDIENCE_ENFORCED` (la leen la API **y la web** al arrancar; no se incrusta al compilar) y `ADMIN_LOGIN_PER_MINUTE`. Ver «Dirección propia del administrador».

## Requisitos
- Registro DNS `A` del dominio (`redzy.agenciaredzilla.cloud`) apuntando a la IP del VPS.
- Que el resolvedor de certificados de Traefik se llame `letsencrypt` (valor por defecto de Dokploy) y que exista la red externa `dokploy-network`.

## Primer despliegue (panel de Dokploy)
1. Proyecto nuevo → **Create Service → Compose**, tipo *Docker Compose*.
2. Origen: GitHub `ArquitectoIA/Agencia-Redzilla-CRM`, rama `desarrollo`, ruta del compose `./docker-compose.prod.yml`.
3. Pestaña **Environment**: pegar las variables de `deploy/.env.production.example` con valores reales (secretos con `openssl rand`). Mientras no se conecte Meta, `META_APP_SECRET` y `WHATSAPP_VERIFY_TOKEN` llevan valores de relleno (aleatorios): la API arranca y rechaza todo webhook sin firma válida.
4. **Deploy**. El backend aplica `prisma migrate deploy` al arrancar.
5. Comprobar `https://<dominio>/api/health`: debe responder 200 con `{"status":"ok","db":"ok","redis":"ok"}`. Si responde 503, el cuerpo dice qué parte falla (`db` o `redis`); el motivo exacto queda en los registros del contenedor `redzilla-backend`.
6. **Semilla de demostración** (una sola vez; si ya hay datos no hace nada): definir antes `SEED_PASSWORD` (privada, mínimo 12 caracteres) en Environment. Luego, en el contenedor `redzilla-backend`, desde la terminal de Dokploy: `prisma db seed`. Crea `operador@redzy.app` (administrador de plataforma) y otros usuarios, todos con la contraseña de `SEED_PASSWORD`. En producción la semilla se niega a correr sin ella: la contraseña pública `Redzy2026!` del repositorio nunca se usa. La app aún no tiene pantalla ni endpoint para cambiar contraseñas.

## Actualizar
Redeploy desde Dokploy (o activar el auto-deploy por webhook de GitHub).

## Cabeceras de seguridad (S6)
Son instrucciones que el servidor le da al navegador. Las pone la aplicación, no Traefik: no hay nada que configurar en Dokploy y se prueban en local (`frontend/e2e/cabeceras-seguridad.spec.ts`). La web las define en `frontend/cabeceras.ts`; la API, en `backend/src/common/security-headers.ts`.

| Cabecera | Valor | Para qué |
|---|---|---|
| `Strict-Transport-Security` | `max-age=31536000` | El navegador entra siempre por https durante un año. Sin `includeSubDomains` ni `preload`: solo afecta a este dominio. |
| `X-Frame-Options` | `DENY` | Nadie puede meter Redzy dentro de otra página para engañar con los clics. |
| `X-Content-Type-Options` | `nosniff` | Un archivo no se ejecuta como si fuera otra cosa. |
| `Referrer-Policy` | web `strict-origin-when-cross-origin`; API `no-referrer` | A otros sitios no les llega la dirección completa de la pantalla. |
| `Permissions-Policy` | cámara, pagos y USB apagados; micrófono y ubicación solo para la web de Redzy | Nadie de fuera los puede pedir. |
| `Content-Security-Policy` (CSP) | ver los dos archivos | Lista de sitios desde los que la app puede cargar cosas. |

**Si algo nuevo de fuera no aparece** (un video, un mapa, un programa de un tercero), casi siempre es la CSP de la web: en el navegador, la consola (F12) dice «Content Security Policy» y el sitio bloqueado. Se añade en `frontend/cabeceras.ts` y se vuelve a publicar. Hoy se permite, además del propio dominio: el asistente de Meta (`*.facebook.com`, `*.facebook.net`), los videos de YouTube (sin cookies) y Vimeo, el mapa de Google y las imágenes de cualquier sitio con https (fotos de anuncios y logos). El pago con Bold y el ingreso con Google o Facebook abren otra página: no necesitan permiso.

**Límite conocido:** la web permite los programas escritos dentro de la propia página (`'unsafe-inline'`), que Next.js necesita. Quitarlo obligaría a generar cada página en cada visita.

**Comprobar en producción** (tras el Redeploy): pegar `https://<dominio>` y `https://<dominio>/api/health` en <https://securityheaders.com> y marcar «Hide results».

## Webhook de WhatsApp (Meta)
URL: `https://<dominio>/api/webhooks/whatsapp`, con `WHATSAPP_VERIFY_TOKEN` como token de verificación. Con `NODE_ENV=production` la API exige `META_APP_SECRET` y rechaza webhooks sin firma.

## Conexión guiada de WhatsApp (B1)
El cliente toca «Conectar WhatsApp» (Ajustes → Canales) y sigue el asistente oficial de Meta; no pega ningún dato.
- **Variables (Environment, solo la API):** `META_APP_ID` (App ID de la app de Meta), `META_EMBEDDED_CONFIG_ID` (id de la configuración del asistente, «Embedded Signup») y el `META_APP_SECRET` de siempre. Las dos primeras no son secretas. La web las pide a la API al abrir la hoja, así que **no hay que recompilar la web** al cambiarlas: basta **Redeploy** de la API. Sin ellas la hoja avisa «todavía no está lista» y el botón queda apagado (la conexión se hace con el equipo).
- **En Meta (una sola vez):** la app necesita los permisos `whatsapp_business_management` y `whatsapp_business_messaging`, una configuración del asistente (con coexistencia habilitada para que sirvan los números que ya usan la app del teléfono) y el webhook de arriba apuntando a este servidor. Por cada cliente, el servidor suscribe la app a su cuenta de WhatsApp y registra su número: sin esos dos pasos se vería «Conectado» sin recibir mensajes.
- **Asistencia a la vista:** `NEXT_PUBLIC_SOPORTE_WHATSAPP` está en la lista de variables de compilación (arriba).
- **El cliente paga a Meta con su propio medio de pago** (lo pide el asistente de Meta); Redzy no factura mensajes.

## Avisos de WhatsApp desde el número de soporte (P4)
Redzilla avisa al dueño de cada cuenta (cobro, gracia, corte) con plantillas aprobadas por Meta, **siempre desde el número de soporte de Redzilla** y nunca desde el número que el cliente conectó. Los datos del número viven solo en el **Environment de la API**, no en el código ni en la base:
- `SOPORTE_WA_PHONE_NUMBER_ID`: identificador del número de soporte (en Meta → WhatsApp → Configuración de la API).
- `SOPORTE_WA_WABA_ID`: identificador de la cuenta de WhatsApp Business de ese número (referencia; hoy no se usa para enviar).
- `SOPORTE_WA_ACCESS_TOKEN`: token de acceso permanente de un usuario del sistema con el permiso `whatsapp_business_messaging`. **Es secreto**: solo en Environment.
- `docker-compose.prod.yml` las reenvía al contenedor de la API (sin valor; el valor real solo vive en el Environment de Dokploy).
- Tras cambiarlas, **Redeploy** de la API. Sin ellas la API arranca igual, pero cada aviso queda en el registro como «fallido» con el motivo «número de soporte sin configurar» y no se envía nada.
- Las plantillas (nombre, idioma `es`, variables del cuerpo) se crean y aprueban en Meta con el número de soporte; el nombre que se use al pedir el aviso debe ser el mismo.
- Cada aviso queda en la tabla `AvisoSoporte` (cuenta, tipo, período, estado, error). Un mismo aviso no se envía dos veces a la misma cuenta en el mismo período. Si Meta falla se reintenta 3 veces con espera (1 s, 3 s, 9 s) y el envío va a 10 avisos por segundo como máximo.
- Si el dueño no dejó su WhatsApp, el aviso queda como «sin número» y el equipo lo ve en el recuadro de **Empresas**.

### Coexistencia: campos del webhook (B2)
Además de `messages`, la app de Meta debe estar suscrita a `smb_message_echoes` (lo que se escribe desde el teléfono), `history` (el historial, una sola vez) y `smb_app_state_sync`. La app WhatsApp Business del teléfono debe ser 2.24.17 o más nueva. El servidor pide el historial al terminar la conexión en coexistencia.

## Meta en producción
Estado confirmado por la persona responsable el 21/12/2026. Esta sección no lleva ningún secreto: solo nombres de variables.

**Estado de cada paso**
| Paso | Estado |
|---|---|
| App de Meta «Redzy CRM» en modo **Activo** | Hecho |
| Verificación del negocio | Hecho |
| Coexistencia con la app WhatsApp Business del teléfono | Funcionando |
| Número de soporte (avisos de cobro) dentro de la plataforma | Hecho |
| Webhook configurado en Meta | Hecho |

**Datos exactos para Meta**
- **URL del webhook:** `https://redzy.agenciaredzilla.cloud/api/webhooks/whatsapp`. La misma dirección sirve para verificar (GET) y para recibir avisos (POST).
- **Token de verificación:** el valor de `WHATSAPP_VERIFY_TOKEN` en Dokploy. Meta lo pide al guardar el webhook; si no coincide responde 403.
- **Firma:** cada aviso trae la cabecera `X-Hub-Signature-256`, calculada con la clave secreta de la app (`META_APP_SECRET`). Si falta o no cuadra, la API responde 401 y no procesa nada. En producción no existe forma de saltarse esta revisión (`ALLOW_UNSIGNED_WEBHOOKS` va en `false`).
- **Campos suscritos:** `messages`, `smb_message_echoes`, `history` y `smb_app_state_sync`. Con ellos entran los mensajes, lo que se escribe desde el teléfono, el historial inicial y el estado de la app del teléfono.
- **Variables en Dokploy (la API):** `META_APP_SECRET` y `WHATSAPP_VERIFY_TOKEN` (secretas), `META_APP_ID`, `META_EMBEDDED_CONFIG_ID` y `META_GRAPH_VERSION` (no secretas). Los valores los pone solo la persona responsable en el servidor, nunca en git ni en chats.

**Suscripción de la app a la cuenta de WhatsApp de cada cliente (`subscribed_apps`).** No se hace a mano: al terminar «Conectar WhatsApp», el servidor suscribe la app a la cuenta del cliente y registra su número. Si faltara, el canal se vería «Conectado» pero no llegarían mensajes.

**Si algo falla, dónde mirar**
1. Meta no deja guardar el webhook → el token no coincide con `WHATSAPP_VERIFY_TOKEN` (403).
2. Meta dice que entrega, pero nada llega a la Bandeja → registros de la API: «Webhook de WhatsApp rechazado: firma inválida» indica que `META_APP_SECRET` no es el de la app activa.
3. Llegan avisos, pero no mensajes → en los registros, la línea «WhatsApp: … a encolar: N». Si Meta mandó más de lo que se encoló, el número no está conectado en Redzy.
4. Lo escrito desde el teléfono no aparece → falta el campo `smb_message_echoes` o la app del teléfono es anterior a la 2.24.17.
5. Responder falla con un error de permisos de Meta → al usuario del sistema le falta algún activo (la cuenta de WhatsApp o la de mensajes).

**Pendiente de otras tareas:** las 10 plantillas de aviso de cobro las entrega P5 y deben enviarse a aprobar en Meta; los avisos salen desde el número de soporte al número del dueño (P4).

## Bold en producción
Guía paso a paso, con el pago real de prueba y qué hacer si algo no cuadra: [`deploy/bold.md`](bold.md).

**La dirección que se registra en Bold** (panel de Bold → Integraciones → Webhooks): `https://<dominio>/api/webhooks/bold`.

**Las dos llaves** van en las variables de entorno de Dokploy, copiadas del panel de Bold (Integraciones → Llaves de integración, las de producción). Nunca en git, en el chat ni en un archivo.

| Variable | Qué es | Si falta |
|---|---|---|
| `BOLD_SECRET_KEY` | Llave secreta con la que Bold firma cada aviso de pago («Botón de pagos»; si no está activo, «API Datáfono») | La API no arranca en producción (regla 9) |
| `BOLD_IDENTITY_KEY` | Llave de identidad para pedir el enlace de pago al tocar «Pagar» | «Pagar» responde que el pago en línea aún no está disponible |

**Cómo se valida un aviso.** Bold manda la cabecera `x-bold-signature`. Redzy toma el cuerpo tal como llegó, lo pasa a base64 y calcula su HMAC-SHA256 en hexadecimal con `BOLD_SECRET_KEY`; compara en tiempo constante. Sin cabecera, con otra firma o sin llave, responde 401 y no hace nada. Solo un aviso con firma válida puede activar una cuenta; la vuelta del navegador nunca lo hace.

**Qué pasa con cada aviso firmado.**
- Aprobado y por el valor exacto del enlace: la cuenta queda activa hasta la fecha fijada al crear el enlace (día 6 a las 00:00 de Colombia), sale el recibo y el pago se ve en «Empresas» como «Aprobado».
- Aprobado por otro valor: el pago queda «Valor distinto», la cuenta no cambia y no sale recibo. El equipo lo ve en «Empresas» con su motivo.
- Repetido: no hace nada. Cada pago se aprueba una sola vez.
- Rechazado: queda anotado y la persona puede volver a pagar.
- El pago se reconoce por la referencia que mandó Redzy o por el código del enlace de Bold (`LNK_…`): la documentación de Bold nombra las dos.

**Comprobar que la dirección está viva y cerrada:** un `POST` sin firma a esa dirección responde 401 «Firma inválida».

**Mientras no exista la cuenta de Bold:** `BOLD_SECRET_KEY` lleva un valor aleatorio de relleno (`openssl rand -hex 24`). La API arranca y rechaza todo aviso, que es lo seguro.

**Modo de pruebas (`BOLD_SANDBOX=true`).** Solo para desarrollo local con llaves de prueba, donde Bold firma con secreto vacío. Nunca vale en producción: el sistema no arranca si está activo.

**Pendiente:** preguntar a Bold si la cuenta permite cobro recurrente con tarjeta guardada (el texto está en la guía). No bloquea la salida.

## Antes de activar el bloqueo automático (A4)
Al desplegar, el bloqueo por fecha corre solo: toda cuenta con `planVenceEl` igual o anterior a hoy queda bloqueada de golpe, y las cuentas sin fecha no se bloquean nunca. Revísalas antes con estas consultas (solo leen; no cambian nada):

```sql
-- Cuentas que quedarían bloqueadas al desplegar (cada una verá la pantalla de bloqueo).
SELECT id, name, plan, "planVenceEl" FROM "Account" WHERE "planVenceEl" <= now() ORDER BY "planVenceEl";
-- Cuentas sin fecha: nunca se bloquean. ¿Alguna de pago debería tener fecha?
SELECT id, name, plan, "internalTeam" FROM "Account" WHERE "planVenceEl" IS NULL ORDER BY name;
```

Para no bloquear a un cliente que sí pagó, corrige su fecha desde el panel de plataforma antes de desplegar. Para bloquear a mano a un cliente sin fecha, ponle una fecha pasada.

## Pasar las cuentas existentes al cobro por calendario (P2)
Las cuentas que ya pagaron con el sistema anterior tienen una fecha de corte a 30 días del pago. Este comando les pone la fecha del calendario (día 6 a las 00:00 de Colombia). Se corre **una sola vez**, a mano, dentro del contenedor de la API (en Dokploy: la aplicación de la API → «Terminal»). No corre solo al desplegar.

**Qué hace con cada cuenta**

| Cuenta | Qué le pasa |
|---|---|
| De pago, con fecha del sistema anterior (por ejemplo, vence el 14 de enero) | Se alarga al día 6 del mes siguiente (6 de febrero): se cuenta como pagada hasta el mes en que cae su fecha |
| Ya está en día 6 a las 00:00 | No cambia |
| En prueba (plan Demo) | No cambia: conserva sus días |
| Ya vencida (de pago o de prueba) | No cambia: ya estaba bloqueada |
| Sin fecha | No cambia: sigue sin bloquearse nunca |
| Interna del equipo | No se toca |

A nadie se le acorta el plazo y nadie queda bloqueado por el cambio: la fecha nueva siempre es igual o posterior a la que tenía.

**Paso 1 · Mirar la tabla (no cambia nada)**

```sh
pnpm cobro:calendario
```

Sale una fila por cuenta con su fecha actual y la nueva, en hora de Colombia, y al final un código. Revisa sobre todo las cuentas «Sin fecha» (¿alguna debería pagar?), las internas y las de plan Demo. Lo que haya que corregir a mano se corrige en el panel de plataforma y se vuelve a mirar la tabla.

**Paso 2 · Aplicar la tabla aprobada**

```sh
pnpm cobro:calendario --aplicar --codigo=<el código del paso 1>
```

Solo aplica exactamente la tabla que se vio. Si entre mirar y aplicar alguien pagó, llegó una cuenta nueva o venció una fecha, se niega y no escribe nada: se repite el paso 1. Al terminar dice el nombre de la **corrida** (por ejemplo `p2-2026-12-22-3f13a8`): guárdalo, es lo que se necesita para volver atrás. Cada cambio queda en el panel «Auditoría» del equipo como «Pasó la fecha de corte al calendario», con la fecha anterior y la nueva.

**Cómo volver atrás**

```sh
pnpm cobro:calendario --revertir=<corrida>              # solo muestra qué volvería
pnpm cobro:calendario --revertir=<corrida> --confirmar  # lo devuelve
```

Si la fecha anterior de una cuenta ya pasó, volver atrás la deja bloqueada en ese instante: el comando lo avisa con «QUEDARÍA BLOQUEADA» antes de confirmar. Por eso, si hay que volver atrás, mejor pronto.

Las fechas anteriores salen de la auditoría, no de un archivo. Solo vuelve la cuenta que sigue con la fecha que el cambio le puso: si pagó después (o el equipo le movió la fecha), no se toca, para no quitarle lo pagado. Si se perdió el nombre de la corrida, está en el detalle de la auditoría:

```sql
SELECT DISTINCT diff->>'corrida' FROM "AuditLog" WHERE action = 'account.plan_due_calendar';
```

Antes del paso 2 conviene tener una copia de seguridad reciente (ver «Copias de seguridad y restauración»).

## Avisos push de la PWA
Para que los asesores reciban avisos en el celular (conversación asignada, respuesta vencida):
1. Generar el par de claves: `npx web-push generate-vapid-keys`.
2. En **Environment** de Dokploy definir `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` (`mailto:` o `https://`). Van las tres o ninguna: con una a medias el backend se niega a arrancar. La privada es un secreto.
3. **Redeploy**. Se comprueba entrando como asesor, menú de usuario, «Avisos en este dispositivo»: no debe decir «servidor sin configurar».

Los avisos exigen HTTPS (lo da Traefik) y, en iPhone, la app instalada en la pantalla de inicio (iOS 16.4 o superior). No cambies las claves cuando ya haya dispositivos suscritos: esos dispositivos dejan de recibir avisos hasta que se vuelvan a activar.

## Ingreso con Google

1. En Google Cloud, crear un «ID de cliente de OAuth» de tipo «Aplicación web». En «URI de redirección autorizados» poner `https://<DOMAIN>/api/auth/google/callback`.
2. En **Environment** de Dokploy definir `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` (el secreto es una llave: no se sube a git). Sin los dos, «Continuar con Google» avisa que no está disponible.
3. **Redeploy** y probar con una cuenta de Google. Crear la cuenta con Google no depende del correo saliente: el correo ya lo verificó Google.

## Correo saliente (registro, recuperación de contraseña y recibo del pago)

Para que los correos salgan del dominio y lleguen a la bandeja (SPF, DKIM, DMARC) y para probarlos, sigue **[correo.md](correo.md)**. Resumen:

1. En la cuenta de Google Workspace que va a enviar: activar la verificación en dos pasos y crear una **contraseña de aplicación**.
2. En **Environment** de Dokploy definir `SMTP_USER` (el correo), `SMTP_PASSWORD` (la contraseña de aplicación) y, si se quiere, `MAIL_FROM`. Sin las dos primeras, «Crear cuenta» y «¿Olvidaste tu contraseña?» responden que todavía no están disponibles.
3. Volver a desplegar y crear una cuenta de prueba. El recibo del pago llega solo al propietario cuando Bold confirma el pago; si el correo no está listo, el pago sigue válido y el comprobante se ve en «Suscripción».

## Copias de seguridad y restauración

Programas en `deploy/copias/`. Corren en el VPS y solo necesitan Docker y `curl`.

| Qué | Cada cuánto | Cuánto se conserva |
|---|---|---|
| Base de datos (`pg_dump`) | cada 6 horas | todas las de 7 días, una diaria 30 días, una mensual 6 meses |
| Archivos de los chats (volumen `mediadata`) | cada día, 3:00 de Colombia | los actuales siempre; los borrados, 30 días más |

- **Dónde:** Cloudflare R2, fuera del VPS y **cifradas** antes de salir (nombres y contenido).
- **Aviso si falla:** Healthchecks.io escribe al correo si una copia falla o si no llegó a correr.
- **Quién restaura:** solo la persona responsable (o quien administre el servidor, con ella presente y su visto bueno).
- **Pérdida máxima:** 6 horas de base y 1 día de archivos.
- **No entran en la copia:** las tareas en cola de Redis y las variables de Environment de Dokploy.

### Guarda esto fuera del servidor (gestor de contraseñas)
1. La contraseña de cifrado de las copias (`COPIAS_CLAVE`): aleatoria y de 32 caracteres o más. Sin ella **las copias no se pueden abrir**.
2. `ENCRYPTION_KEY` de Redzilla. Sin la misma llave, la base restaurada no puede leer los tokens de WhatsApp ni las demás llaves guardadas.
3. El resto de variables del Environment de Dokploy y los datos de acceso a R2.

### Instalación (una vez)
1. **Cloudflare:** crear cuenta → **R2** → crear un *bucket* privado (ej. `redzy-copias`). En **Manage R2 API Tokens**, crear un token con permiso *Object Read & Write* **solo para ese bucket**. Anota el *Access Key ID*, el *Secret Access Key* y el *endpoint* (`https://<id-de-cuenta>.r2.cloudflarestorage.com`, sin el nombre del bucket).
2. **Healthchecks.io:** crear cuenta y dos *checks*: `redzy-base` (Period 6 hours, Grace 1 hour) y `redzy-archivos` (Period 1 day, Grace 2 hours). Cada uno da su dirección `https://hc-ping.com/…`.
3. **En el VPS**, como `root`, copiar los programas desde la carpeta que Dokploy ya descargó (después de un Deploy con este cambio):
   ```bash
   find /etc/dokploy -type f -name copia.sh   # debe salir UNA sola línea, la de Redzilla
   mkdir -p /opt/redzy-copias
   cp <carpeta-de-esa-línea>/* /opt/redzy-copias/   # la ruta sin el «copia.sh» del final
   install -m 600 /dev/null /var/log/redzy-copias.log          # el registro, solo para root
   cp /opt/redzy-copias/copias.env.example /etc/redzy-copias.env
   chmod 600 /etc/redzy-copias.env
   nano /etc/redzy-copias.env    # completar las variables
   ```
   El nombre de la carpeta lo pone Dokploy (en el servidor actual empieza por `redzy-crm-`). Al cambiar estos programas en el repositorio hay que volver a copiarlos.
4. **Primera copia a mano:** `bash /opt/redzy-copias/copia.sh todo`. Debe terminar sin `ERROR` y los dos *checks* quedar en verde.
5. **Programarla:** `timedatectl` debe decir UTC (si no, ajustar las horas del archivo). Luego:
   ```bash
   cp /opt/redzy-copias/redzy-copias.cron /etc/cron.d/redzy-copias
   chmod 644 /etc/cron.d/redzy-copias
   ```
   El registro queda en `/var/log/redzy-copias.log`.
6. **Probar el aviso** forzando un fallo, con un contenedor que no existe (no daña nada). Debe llegar el correo de fallo:
   ```bash
   COPIAS_DB_CONTAINER=no-existe bash /opt/redzy-copias/copia.sh base
   ```
   Después, `bash /opt/redzy-copias/copia.sh base` deja el *check* en verde.

### Si llega un aviso de fallo
El motivo está en `/var/log/redzy-copias.log`. Si la copia de archivos dice que se superó el tope de borrados (`max-delete`, más de 500 en un día), primero confirmar que ese borrado fue a propósito; lo apartado no se pierde. Para dejarlo pasar una vez: `COPIAS_MAX_BORRADOS=100000 bash /opt/redzy-copias/copia.sh archivos`.

### Restaurar en una base de pruebas (no toca la real)
Hacerlo al instalar y repetirlo cada mes. Desde el VPS, como `root`:
```bash
cd /opt/redzy-copias
bash restaurar.sh listar
bash restaurar.sh base ultima redzy_prueba
bash restaurar.sh archivos redzy_media_prueba
bash restaurar.sh revisar redzy_prueba redzy_media_prueba   # cada archivo que nombra la base debe estar
```
El programa rechaza nombres que no terminen en `_prueba` y no pisa nada que ya exista. **No conectes una API a la base de pruebas:** tiene clientes reales y podría enviarles mensajes. Al terminar, borrar las pruebas:
```bash
docker exec <contenedor-redzilla-db> dropdb -U redzy redzy_prueba
docker volume rm redzy_media_prueba
```

### Recuperar la producción (desastre)
Solo la persona responsable. Primero se restaura en pruebas (arriba) y se revisa; lo que entró después de esa copia se pierde. Para elegir una copia anterior, cambiar `ultima` por un nombre de `listar` y, si la copia es vieja, restaurar los archivos con `--con-borrados`.

1. En el VPS, desactivar las copias mientras dura: `mv /etc/cron.d/redzy-copias /root/`.
2. Detener la API (`docker stop <contenedor-redzilla-backend>`).
3. Cambiar de base **sin borrar la anterior** (queda como respaldo):
   ```bash
   docker exec <contenedor-redzilla-db> psql -U redzy -d postgres -c 'ALTER DATABASE redzy RENAME TO redzy_anterior'
   docker exec <contenedor-redzilla-db> psql -U redzy -d postgres -c 'ALTER DATABASE redzy_prueba RENAME TO redzy'
   ```
4. Devolver los archivos que falten al volumen real (no borra ni reemplaza ninguno) y dárselos a la aplicación. El nombre del volumen se ve con `docker volume ls | grep mediadata`:
   ```bash
   docker run --rm -v redzy_media_prueba:/origen:ro -v <volumen-mediadata>:/destino rclone/rclone:1.76.1@sha256:62dae32d3bf7a5d665b6bdb184ae8a154f94a4ef3481de0172d9f25768166134 copy /origen /destino --ignore-existing
   docker run --rm -v <volumen-mediadata>:/destino --entrypoint chown rclone/rclone:1.76.1@sha256:62dae32d3bf7a5d665b6bdb184ae8a154f94a4ef3481de0172d9f25768166134 -R 1000:1000 /destino
   ```
5. Encender la API (`docker start <contenedor-redzilla-backend>`), comprobar `https://<dominio>/api/health`, entrar y abrir un chat con foto.
6. Volver a programar las copias: `mv /root/redzy-copias /etc/cron.d/`. Cuando todo esté revisado, borrar `redzy_anterior` y los volúmenes de prueba.

### Si el servidor se perdió por completo
En el servidor nuevo la base está vacía: **no ejecutar `copia.sh` hasta terminar**, porque esa base vacía pasaría a ser «la última copia».
1. Desplegar Redzilla con **las mismas variables** (sobre todo `ENCRYPTION_KEY`).
2. De «Instalación», hacer **solo el paso 3** (copiar los programas y escribir las variables).
3. `bash restaurar.sh listar` y elegir **por su nombre** una copia anterior al desastre (no `ultima`).
4. `bash restaurar.sh base <carpeta/archivo.dump> redzy_prueba`, `bash restaurar.sh archivos redzy_media_prueba` (añadir `--con-borrados` si la copia elegida es antigua) y `bash restaurar.sh revisar redzy_prueba redzy_media_prueba`.
5. Hacer los pasos 2 a 5 de «Recuperar la producción».
6. Ahora sí: pasos 4 a 6 de «Instalación» (primera copia, programar y probar el aviso).

### Probar los programas
`bash deploy/copias/probar.sh` (necesita Docker; tarda unos 5 minutos). Crea base, archivos y un almacenamiento de mentira, comprueba copia, restauración, rechazos, retención y avisos, y lo borra todo. No usa cuentas reales.

## Notas
- Qué variables se incrustan al compilar y cuáles no: ver «Lista de variables» al principio.
- `/api/health` revisa la base (conectada y migrada) y Redis (responde a un `PING` en menos de 2 s). Es la que usa el healthcheck del contenedor: si Redis cae, el contenedor se marca como no sano.
- Swagger de la API interna (`/api/docs`) no se sirve en producción: debe responder 404. Es una de las comprobaciones tras desplegar.
- La documentación de la **API pública** (solo las rutas `/v1`) sí se publica en producción, a propósito, para los integradores: la página en `/api/v1/docs` y el contrato en `/api/v1/openapi.json`, sin autenticación. Tras desplegar, ambas deben responder 200 y `/api/docs` seguir en 404. Para apagarla, `PUBLIC_API_DOCS=false` en Dokploy.
- El backend confía en un proxy delante (`trust proxy`) en producción, para que el límite de velocidad cuente por IP real.

## Ingreso con Facebook

Usa **una aplicación de Meta propia**, de tipo **Consumidor**, aparte de la de WhatsApp. La de WhatsApp es de tipo Negocios y usa «Inicio de sesión con Facebook para empresas»: ante este inicio de sesión sencillo, Meta responde «Parece que esta aplicación no está disponible. Necesita al menos un permiso admitido».

Variables nuevas, opcionales, en las variables de entorno de Dokploy: `FACEBOOK_LOGIN_APP_ID` (el identificador de la app; no es secreto) y `FACEBOOK_LOGIN_APP_SECRET` (la clave secreta; sí lo es). Van las dos juntas: con una sola, el ingreso queda sin configurar y no se mezcla con la aplicación de WhatsApp. Si no se ponen ninguna, el ingreso intenta con `META_APP_ID` y `META_APP_SECRET`.

1. En developers.facebook.com, **Crear app**, caso de uso **Autenticar y solicitar datos de usuarios con el inicio de sesión con Facebook**. Los permisos `public_profile` y `email` quedan en «Listo para la prueba».
2. En **Inicio de sesión con Facebook → Configuración**: activar «Inicio de sesión del cliente de OAuth» y «Inicio de sesión de OAuth web», y en «URI de redireccionamiento de OAuth válidos» poner `https://<DOMAIN>/api/auth/facebook/callback`.
3. En Configuración básica: URL de la política de privacidad `https://<DOMAIN>/privacidad`, URL de instrucciones para eliminar datos `https://<DOMAIN>/privacidad#eliminacion`, dominio de la app `<DOMAIN>`, una categoría y el ícono (1024 × 1024).
4. Copiar el identificador y la clave secreta de esa aplicación a `FACEBOOK_LOGIN_APP_ID` y `FACEBOOK_LOGIN_APP_SECRET`. **Redeploy** y probar con una cuenta de Facebook. El código de 6 números sale por correo: necesita el correo saliente (SMTP) configurado.
5. Con la aplicación en modo «Desarrollo» solo entran quienes tengan rol en ella (Roles de la app). `email` empieza con acceso estándar: para que cualquier persona entre con su correo hace falta pedir el acceso avanzado y pasar la aplicación a «Activo».
6. Dar permiso a Facebook y conectar WhatsApp siguen siendo dos permisos distintos, de dos aplicaciones distintas: no se pueden unir.

## Dirección propia del administrador (X3 y X6)

El administrador de la plataforma es otra plataforma: vive en `https://admin.<dominio>`, con su propio ingreso, su propia sesión y su propia cookie. Es la misma web y la misma API: `docker-compose.prod.yml` ya le pide a Traefik enrutar ese nombre (web, `/api` y `/socket.io`) con su certificado. El nombre es siempre `admin.` delante de `DOMAIN`; no hay una variable aparte para él.

### El interruptor `ADMIN_AUDIENCE_ENFORCED`

Una sola variable de Environment. La reciben la API y la web, y las dos la leen al arrancar: tras cambiarla basta volver a desplegar, sin recompilar nada a mano.

| | Apagado (`false` o sin definir) | Encendido (`true`) |
|---|---|---|
| Pantallas del administrador (`/admin/...`) | Se ven en las dos direcciones | Solo en `admin.<dominio>`. En la dirección de clientes: «Esta página no existe» |
| Portada de `admin.<dominio>` | La de la app de clientes | Lleva al administrador (a su ingreso si no hay sesión) |
| Ingreso y sesión del administrador (`/api/admin-auth`, `/api/admin`) | Responden en las dos direcciones | Solo en `admin.<dominio>`. En la de clientes: 404 |
| Ingreso de clientes, registro, avisos de Meta y Bold, API pública (`/api/auth`, `/api/webhooks`, `/api/webchat`, `/api/v1`) | Responden en las dos direcciones | Solo en la dirección de clientes. En `admin.<dominio>`: 404 |
| Una sesión del administrador usada en la dirección de clientes, o una de cliente en `admin.<dominio>` | Vale | Se rechaza (403), también en el tiempo real |
| Rutas de operador con una sesión de la app de clientes | Valen | Se rechazan: solo vale la sesión que pasó por el ingreso propio y su código |

Siempre, encendido o apagado: en `admin.<dominio>` nadie de fuera puede leer respuestas (la API no da permisos de CORS allí y Traefik, además, los quita), la cookie del administrador (`redzy_art`) vale solo en la dirección que la entregó, y el tiempo real del administrador se conecta a `admin.<dominio>`.

### Pasos, en este orden

1. **DNS.** Registro `A` de `admin.<dominio>` hacia la IP del VPS (con el dominio `redzy.agenciaredzilla.cloud`, el nombre del registro en la zona es `admin.redzy`).
2. **Deploy** en Dokploy y comprobar `https://admin.<dominio>`: debe mostrar el ingreso del administrador («Ingreso de operadores») con candado válido. **No sigas si esto falla.**
3. **Cada operador entra una vez por `admin.<dominio>`** y activa su segundo factor (más abajo).
4. **Encender:** agregar `ADMIN_AUDIENCE_ENFORCED=true` en Environment y volver a desplegar.
5. **Comprobar**, desde el computador y desde el celular:
   - `https://admin.<dominio>` lleva al ingreso; se entra con contraseña y código y se ve «Empresas».
   - En «Empresas», «Entrar» a una empresa con su motivo: aparece la franja «Estás en la cuenta de…». Escribirle un mensaje a esa empresa desde un teléfono: debe aparecer sin recargar (es el tiempo real).
   - `https://<dominio>/admin/empresas` muestra «Esta página no existe».
   - `https://<dominio>/api/admin-auth/me` responde 404 con `"message":"No existe"`, y `https://admin.<dominio>/api/auth/me` también.
   - `https://<dominio>/api/health` y `https://admin.<dominio>/api/health` responden 200.
   - Un cliente entra por `https://<dominio>` como siempre.

### Volver atrás

Quitar `ADMIN_AUDIENCE_ENFORCED` (o ponerlo en `false`) y volver a desplegar. Todo responde como con el interruptor apagado (primera columna de la tabla): los operadores vuelven a poder entrar por el ingreso de clientes. No hay migración ni datos que deshacer, y las sesiones abiertas siguen valiendo.

### Cuidado

- **No enciendas el interruptor sin haber comprobado el paso 2.** Encendido, el ingreso del administrador no existe en la dirección de clientes: si `admin.<dominio>` no carga (DNS o certificado), los operadores no tienen por dónde entrar hasta que se apague.
- **Meta, Bold, Google y Facebook usan siempre la dirección principal.** Nunca registres `admin.<dominio>` como dirección de avisos (webhook) ni de regreso de un ingreso: con el interruptor encendido responde 404.
- Los enlaces para clientes (invitación de dueño, conectar WhatsApp) salen con la dirección de clientes aunque se creen desde `admin.<dominio>`.
- Si el equipo va a usar «Conectar WhatsApp» desde una sesión de soporte en `admin.<dominio>`, hay que añadir esa dirección a los dominios permitidos de la app de Meta.
- `ADMIN_LOGIN_PER_MINUTE` (por defecto 5) limita los intentos del ingreso del administrador; no hace falta tocarlo.

### Segundo factor de los operadores (X7)

Al entrar en `admin.<dominio>`, además de la contraseña se pide un código de una aplicación de códigos.

1. Apenas se publique, **cada operador entra una vez y lo activa** (mientras no lo haga, su cuenta la protege solo la contraseña). Debe guardar sus 10 códigos de recuperación.
2. Después, encender `ADMIN_AUDIENCE_ENFORCED=true` (paso 4 de arriba). **Hasta entonces un operador todavía puede entrar por la app de clientes sin código.**
3. Si alguien pierde el teléfono: usa un código de recuperación; si no le quedan, otro operador lo reinicia en «Operadores».
4. Si no hay otro operador, en la terminal del contenedor de la API:

```
pnpm operador:reiniciar-segundo-factor correo@dominio.com
pnpm operador:reiniciar-segundo-factor correo@dominio.com --confirmar
```

El primero solo muestra a quién afectaría. Todo queda en «Auditoría».

Volver atrás: apagar el interruptor no quita el código del ingreso de `admin.<dominio>`; para eso hay que revertir el cambio. La migración solo añade columnas y una tabla: la versión anterior funciona sin tocarla.
