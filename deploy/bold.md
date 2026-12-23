# Bold en producción: guía paso a paso

Esta guía deja a Redzy cobrando de verdad con Bold: registrar el aviso de pago, poner las dos llaves en el servidor y
hacer un pago real de prueba. No lleva ninguna llave escrita: las llaves solo se copian del panel de Bold a Dokploy.

**Antes de empezar necesitas:** el comercio aprobado en Bold, acceso al panel de Bold (`panel.bold.co`) y acceso a Dokploy.

## Cómo funciona, en corto

1. La persona toca «Pagar» en «Suscripción». Redzy le pide a Bold un enlace de pago por el valor exacto y la manda allá.
2. La persona paga en la página de Bold y vuelve a Redzy.
3. Bold le avisa a Redzy, por una dirección pública, que el pago se aprobó. Ese aviso viene firmado.
4. Redzy comprueba la firma y el valor. Si todo cuadra, activa la cuenta, manda el recibo y el pago aparece en «Empresas».

Lo único que activa una cuenta es el aviso firmado del paso 3. Volver del navegador no activa nada.

## Paso 1 · Copiar las llaves de producción

En el panel de Bold: **Integraciones → Llaves de integración**. Usa las de **producción**, no las de prueba.

| Variable en Dokploy | Qué es en Bold | Para qué la usa Redzy |
|---|---|---|
| `BOLD_IDENTITY_KEY` | Llave de identidad de «Botón de pagos» | Pedir el enlace de pago al tocar «Pagar» |
| `BOLD_SECRET_KEY` | Llave secreta de «Botón de pagos» | Comprobar la firma de cada aviso |

- Las dos van en **Dokploy → el proyecto → Environment**, igual que `META_APP_SECRET`. Se pegan directo del panel de Bold.
- Bold firma los pagos por enlace con la llave secreta de «Botón de pagos» si está activo en la cuenta; si no lo está, con
  la de «API Datáfono». Si los avisos llegan y se rechazan por firma (paso 4), es la otra llave.
- `BOLD_SANDBOX` no se pone: en producción queda en `false` y el sistema no arranca si alguien lo enciende.
- Después de guardar, **volver a desplegar** para que la API tome las llaves.

**Comprobar:** `https://<dominio>/api/health` responde bien después del despliegue. Si la API no arranca, falta `BOLD_SECRET_KEY`.

## Paso 2 · Registrar el aviso (webhook) en Bold

En el panel de Bold: **Integraciones → Webhooks → Configurar webhook**.

- **URL de punto de conexión:** `https://<dominio>/api/webhooks/bold` (con tu dominio real, con `https` y sin barra al final).
- Guardar con **Crear webhook**.

**Comprobar que la dirección existe y está cerrada.** Desde PowerShell, con tu dominio:

```powershell
curl.exe -i -X POST https://<dominio>/api/webhooks/bold -H "content-type: application/json" -d "{}"
```

Debe responder **401** con «Firma inválida». Eso es lo correcto: la puerta existe y no deja pasar a quien no firma.
Un 404 significa que la dirección está mal escrita; un 502, que la API no está arriba.

## Paso 3 · Pago real de prueba

Hazlo desde un **celular**, con una cuenta de prueba tuya que esté en la prueba gratuita o suspendida.

1. Entra a Redzy con el dueño de esa cuenta y abre **Suscripción**.
2. Toca **Pagar**. Se abre la página de Bold.
3. Revisa el valor que muestra Bold antes de pagar (tabla de abajo). Paga con tu tarjeta.
4. Bold te devuelve a Redzy. Verás «Confirmando tu pago con Bold…» y, cuando llegue el aviso, **«Pago recibido»**.
   Bold puede tardar hasta 10 minutos en avisar; no repitas el pago.

**Cuánto cobra el primer pago** (plan Básico, 80.000 al mes; se cuenta con la fecha de Colombia):

| Si pagas… | Se cobra | La cuenta queda activa hasta |
|---|---|---|
| Faltando más de 7 días para fin de mes | 80.000 × días que faltan (contando hoy) ÷ días del mes, redondeado hacia arriba | El día 6 del mes siguiente, 00:00 |
| Faltando 7 días o menos | Ese pedazo **más** 80.000 del mes siguiente | El día 6 del mes después del siguiente, 00:00 |

Ejemplos: el 22 de diciembre faltan 10 días → 80.000 × 10 ÷ 31 = **25.807**, activa hasta el **6 de enero a las 00:00**.
El 26 de diciembre faltan 6 días → 15.484 + 80.000 = **95.484**, activa hasta el **6 de febrero a las 00:00**.

> Mientras no esté publicada la tarea P2, el botón de «Suscripción» dice «Pagar $ 80.000» aunque el primer pago sea
> proporcional. El valor que vale es el que muestra la página de Bold, y debe coincidir con la tabla.

### Qué revisar después del pago

- [ ] En **Suscripción**: «Pago recibido», el plan dice **Básico** y la fecha de renovación es el día 6 que toca.
- [ ] En **Tus comprobantes**: el pago con su valor y «Pagado».
- [ ] En el **correo del dueño**: llegó «Recibo de tu pago en Redzy».
- [ ] En **Empresas** (equipo de Redzy) → «Ver pagos» de esa cuenta: el pago como **Aprobado**, con su valor y período.
- [ ] En el celular: el botón «Pagar» se veía sin buscarlo y Bold te devolvió a Redzy.

## Paso 4 · Si algo no cuadra

| Lo que ves | Qué pasó | Qué hacer |
|---|---|---|
| «Pagar» dice que el pago en línea no está disponible | Falta `BOLD_IDENTITY_KEY` o no se volvió a desplegar | Ponerla en Dokploy y desplegar |
| «No pudimos abrir el pago» | Bold rechazó la llave de identidad (¿es la de prueba?) | Usar la de producción de «Botón de pagos» |
| Pagaste y sigue «Confirmando…» más de 10 minutos | El aviso no llegó o se rechazó | Mirar los registros de la API (abajo) |
| Registro: «Aviso de Bold rechazado: firma inválida» | `BOLD_SECRET_KEY` no es la llave con la que Bold firma | Probar la secreta de «API Datáfono»; desplegar. Bold reintenta solo |
| Registro: «…con una referencia que no es de ninguna cuenta» | Bold mandó una referencia que Redzy no reconoce | Avisar al equipo técnico con esa línea del registro |
| En «Empresas» el pago sale **Valor distinto** | Bold cobró un valor que no es el del enlace | La cuenta no se activó. Revisar el pago en Bold y activar a mano desde «Empresas» si corresponde |
| En «Empresas» el pago sale **Sin terminar** | La persona abrió Bold y no pagó, o el aviso aún no llega | Esperar; si Bold lo muestra aprobado, revisar los registros |

**Registros de la API:** Dokploy → el servicio de la API → Logs, y buscar «Bold». Nunca muestran llaves ni datos de tarjetas.

Bold reintenta un aviso que falló (a los 15 minutos, 1, 4, 8 y 24 horas). Redzy procesa cada pago una sola vez: un aviso
repetido no suma tiempo ni cobra de nuevo.

## Lo que protege el cobro

- **Firma:** un aviso sin firma válida se rechaza. Sin `BOLD_SECRET_KEY` la API no arranca en producción.
- **Valor exacto:** si lo pagado no es exactamente lo que pedía el enlace, el pago queda «Valor distinto» y no se activa nada.
- **Una sola vez:** cada pago se aprueba una vez, aunque Bold avise varias.
- **Fecha fija:** la fecha hasta la que queda activa se decide al crear el enlace; pagar más tarde no regala días.
- **Redzy no guarda tarjetas:** el pago ocurre en la página de Bold.

## Pendiente: cobro recurrente con tarjeta guardada

Hoy cada mes se paga con un enlace nuevo. Para automatizarlo más adelante hay que saber si la cuenta de Bold lo permite.
Texto para enviarle a Bold:

> Hola. Tenemos un comercio aprobado y cobramos una suscripción mensual con la API de enlaces de pago. ¿Nuestra cuenta
> puede hacer cobros recurrentes con tarjeta guardada (tokenización), sin que el cliente vuelva a escribir la tarjeta
> cada mes? Si sí: ¿cómo se activa, qué documentación técnica aplica, qué costo tiene y qué medios de pago lo soportan?

No bloquea la salida: es solo para decidir si se automatiza después.
