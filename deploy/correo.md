# Correo de Redzy: que salga del dominio y llegue a la bandeja

Redzy manda tres correos: **crear cuenta**, **recuperar contraseña** y el **recibo del pago** (al propietario de la cuenta, cuando Bold confirma el pago). Esta guía deja el correo saliendo desde tu dominio con Google Workspace y comprueba que no caiga en spam.

No pegues contraseñas ni llaves en el chat ni en archivos del repositorio. Se escriben solo en **Environment** de Dokploy.

## Qué es cada sigla (una línea)

- **SPF**: lista de servidores que pueden enviar correo en nombre de tu dominio.
- **DKIM**: firma digital que prueba que el correo no se alteró y salió de tu dominio.
- **DMARC**: le dice al que recibe qué hacer si falla SPF o DKIM, y te manda reportes.

Gmail, Outlook y Yahoo mandan a spam (o rechazan) el correo que no pasa los tres.

## Antes de empezar

Necesitas: acceso de administrador a Google Workspace y acceso al DNS del dominio (donde está registrado, o en Cloudflare si allí está el DNS). Reemplaza `tudominio.com` por el dominio real.

## Paso 1 · Buzón que envía

1. Recomendado: un buzón propio, por ejemplo `no-responder@tudominio.com` (Admin de Google → Usuarios → Agregar). Así el remitente y el usuario del SMTP son el mismo y Gmail no lo reescribe.
2. Con ese usuario: activar la **verificación en dos pasos** y crear una **contraseña de aplicación** (cuenta de Google → Seguridad → Contraseñas de aplicaciones).
3. En Dokploy → **Environment** definir:
   - `SMTP_USER` = `no-responder@tudominio.com`
   - `SMTP_PASSWORD` = la contraseña de aplicación (16 letras)
   - `MAIL_FROM` = `Redzy <no-responder@tudominio.com>`
   - `SMTP_HOST` y `SMTP_PORT` no hace falta tocarlos: por defecto son `smtp.gmail.com` y `465`.
4. **Redeploy**.

Si prefieres un alias en vez de un buzón aparte: agrégalo en el usuario (Admin → Usuarios → Alias) y en Gmail de ese usuario → Configuración → Cuentas → «Enviar como». Si no, Google cambia el remitente por el del buzón.

## Paso 2 · SPF (DNS)

Crear un registro **TXT** en el dominio raíz (nombre `@`):

```
v=spf1 include:_spf.google.com ~all
```

Solo puede haber **un** registro SPF por dominio. Si ya existe uno (por ejemplo de otra herramienta), no crees otro: agrega `include:_spf.google.com` dentro del que ya está, antes de `~all`.

## Paso 3 · DKIM (Google + DNS)

1. Admin de Google → **Aplicaciones → Google Workspace → Gmail → Autenticar el correo electrónico**.
2. Elegir el dominio → **Generar nuevo registro** (longitud 2048, selector `google`).
3. Google muestra un nombre (`google._domainkey`) y un valor largo que empieza por `v=DKIM1;`. Crear en el DNS un registro **TXT** con ese nombre y ese valor, completo.
4. Esperar a que el DNS se propague (de 10 minutos a unas horas) y volver al paso 2 de Google → **Iniciar autenticación**. Debe decir «Autenticando el correo».

## Paso 4 · DMARC (DNS)

Crear un registro **TXT** con nombre `_dmarc`:

```
v=DMARC1; p=none; rua=mailto:dmarc@tudominio.com; adkim=s; aspf=s
```

- Empezamos en `p=none` (solo observar). Revisa los reportes unas 2 a 4 semanas.
- Si todo lo legítimo pasa, súbelo a `p=quarantine` y después a `p=reject`.
- `dmarc@tudominio.com` debe ser un buzón que lees (o un alias hacia ti).

## Paso 4.5 · Comprobar que el DNS quedó

En PowerShell (cambia el dominio):

```powershell
nslookup -type=TXT tudominio.com
nslookup -type=TXT google._domainkey.tudominio.com
nslookup -type=TXT _dmarc.tudominio.com
```

Debes ver el SPF, el DKIM (`v=DKIM1`) y el DMARC (`v=DMARC1`). Herramienta en línea: «Google Admin Toolbox → CheckMX».

## Paso 5 · Probar con correos reales a tu bandeja

1. **Recuperación de contraseña**: en la pantalla de ingreso, «¿Olvidaste tu contraseña?» con **tu propio correo**. Debe llegar en menos de un minuto.
2. **Mira que no esté en spam**: abre el correo en Gmail → ⋮ → **Mostrar original**. Arriba deben decir `SPF: PASS`, `DKIM: PASS` y `DMARC: PASS`.
3. **Puntaje**: en mail-tester.com te dan una dirección; manda ahí el correo de recuperación y revisa que el puntaje sea 9/10 o más.
4. **Recibo**: se envía solo cuando Bold confirma un pago. Haz tu propio pago (el de tu cuenta de prueba) y comprueba que llegue «Recibo de tu pago en Redzy» a la bandeja del propietario, con valor, fecha hasta la que cubre y botón «Ver mis pagos». Ábrelo también en el celular.

No uses correos de clientes reales para probar.

## Si algo falla

| Síntoma | Qué mirar |
|---|---|
| No llega nada y el ingreso dice «todavía no está disponible» | Faltan `SMTP_USER` o `SMTP_PASSWORD` en Environment, o falta el Redeploy. |
| Error de autenticación en el registro del servidor | La contraseña de aplicación está mal, o no está activa la verificación en dos pasos. |
| Llega a spam | Mira en «Mostrar original» cuál de SPF, DKIM o DMARC dice FAIL y vuelve a ese paso. |
| `SPF: FAIL` o `softfail` | Hay dos registros SPF, o falta `include:_spf.google.com`. |
| `DKIM: none` | Falta «Iniciar autenticación» en Google o el DNS no ha propagado. |
| El remitente sale con otra dirección | `MAIL_FROM` no coincide con `SMTP_USER` ni con un alias «Enviar como». |
| El pago se confirmó pero no llegó el recibo | El pago sigue válido y el comprobante está en la pantalla «Suscripción». En el registro de la API aparece «No se pudo enviar el recibo»; corrige el SMTP. |

Google limita el envío diario de cada buzón (unos 2.000 correos al día en Workspace). Para el volumen de Redzy basta; si algún día crece, se cambia a un servicio de correo transaccional (solo cambian `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` y `SMTP_PASSWORD`).
