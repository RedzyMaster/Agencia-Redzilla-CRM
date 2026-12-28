---
status: reference
date: 2026-12-28
---

# VPS recomendado para el segundo servidor (Dokploy + app)

## Pregunta

Qué VPS de Hostinger sirve para poner Dokploy, desplegar la app en un VPS aparte y atender unos 100 usuarios, cada uno con unos 100 mensajes al día.

## Respuesta corta

**KVM 4 de Hostinger: 4 núcleos, 16 GB de memoria y 200 GB de disco.**

El KVM 2 (2 núcleos, 8 GB, 100 GB) alcanza para empezar, pero queda justo en dos puntos: la memoria mientras se publica una versión y el disco para las fotos y videos de los chats. El KVM 1 (4 GB) no sirve.

## Carga estimada

- 100 usuarios x 100 mensajes = unos 10.000 mensajes al día.
- Repartidos en 12 horas de trabajo son unos 14 mensajes por minuto. Con picos de diez veces eso, siguen siendo 2 o 3 por segundo.
- Para el procesador es una carga baja. Lo que manda en la elección no son los mensajes: es la memoria y el disco.

## Qué corre en el servidor

Según `docker-compose.prod.yml` y `deploy/README.md`:

| Pieza | Para qué | Memoria en reposo (estimada) |
|---|---|---|
| Dokploy y Traefik | El panel que publica la app y la puerta de entrada con https | 1 a 1,5 GB |
| `redzilla-db` (Postgres 16) | La base de datos | 0,5 a 1 GB |
| `redzilla-cache` (Redis 7) | Colas y datos temporales | 0,1 a 0,3 GB |
| `redzilla-backend` (NestJS) | La API, las colas y la compresión de video con ffmpeg | 0,4 a 0,8 GB |
| `redzilla-web` (Next.js) | Las pantallas | 0,3 a 0,5 GB |
| Sistema operativo | | 0,5 GB |

Total en reposo: entre 3 y 4,5 GB. Son estimaciones; no se midieron en producción.

## Por qué no basta con mirar los mensajes

1. **Publicar una versión se hace en el mismo servidor.** Dokploy compila la API y la web ahí mismo en cada Redeploy. Durante esos minutos se suman entre 2 y 4 GB de memoria y se ocupan los núcleos, con la app atendiendo a la vez. Con 8 GB cabe, sin mucho margen. Con 4 GB el servidor se puede quedar sin memoria.
2. **Los videos pesados se comprimen en la API** con ffmpeg. Cada compresión ocupa un núcleo entero mientras dura. Con 2 núcleos, dos videos a la vez frenan todo lo demás.
3. **Las fotos, audios y videos se guardan en el disco del servidor** (volumen `mediadata`). No hay almacenamiento externo para ellos. El disco se llena con el tiempo, no con los usuarios conectados.

## Cuánto dura el disco

Supuesto, sin medir: 1 de cada 10 mensajes trae un archivo de unos 300 KB de media.

- 1.000 archivos al día x 300 KB = unos 0,3 GB al día, cerca de 9 GB al mes.
- De cada plan hay que descontar unos 25 GB para el sistema, Dokploy, las imágenes de Docker y la base de datos.

| Plan | Disco | Libre para archivos | Dura aproximadamente |
|---|---|---|---|
| KVM 2 | 100 GB | unos 75 GB | 8 meses |
| KVM 4 | 200 GB | unos 175 GB | 19 meses |

Si los clientes mandan mucho video, estos plazos se acortan bastante. Conviene vigilar el disco desde el primer mes.

## Planes de Hostinger

| Plan | Núcleos | Memoria | Disco NVMe | Tráfico | Precio de entrada (24 meses) | Renovación |
|---|---|---|---|---|---|---|
| KVM 1 | 1 | 4 GB | 50 GB | 4 TB | unos 6,5 USD al mes | unos 12 USD al mes |
| KVM 2 | 2 | 8 GB | 100 GB | 8 TB | unos 9 USD al mes | unos 15 USD al mes |
| KVM 4 | 4 | 16 GB | 200 GB | 16 TB | unos 13 USD al mes | unos 29 USD al mes |
| KVM 8 | 8 | 32 GB | 400 GB | 32 TB | unos 26 USD al mes | unos 50 USD al mes |

Las características coinciden en todas las fuentes consultadas el 28 de diciembre de 2026. **Los precios son aproximados**: salen de páginas de comparación, no de la página oficial, y cambian con las promociones. Antes de comprar hay que mirar el carrito de Hostinger y presupuestar con el precio de renovación, no con el de entrada.

Dokploy pide como mínimo 2 GB de memoria y 30 GB de disco solo para él.

## Recomendación

- **KVM 4** si el servidor va a ser el de producción durante más de un año. Publicar versiones no afecta a los clientes, hay núcleos para comprimir video y el disco aguanta año y medio con el supuesto de arriba.
- **KVM 2** si se quiere gastar lo mínimo al empezar. Funciona con estas condiciones: publicar versiones fuera del horario de trabajo y revisar el disco cada mes. Antes de elegirlo, confirmar en Hostinger que el plan se puede subir después sin reinstalar.
- **KVM 8** no hace falta para esta carga.

## Qué vigilar después

- **Disco:** avisar al llegar al 70 %. Es lo primero que se va a acabar.
- **Memoria durante un Redeploy:** si el servidor se queda sin memoria al publicar, subir de plan o compilar las imágenes fuera del servidor.
- **Copias de seguridad:** `deploy/copias/` las manda cifradas a Cloudflare R2, fuera del servidor.
- **Si la carga crece mucho** (por ejemplo, diez veces más usuarios), el siguiente paso no es un servidor más grande: es sacar los archivos de los chats a un almacenamiento externo y la base de datos a un servidor propio.

## Fuentes

- Requisitos de Dokploy: <https://docs.dokploy.com/docs/core/installation>
- Planes de Hostinger (comparaciones de 2026): <https://hostingpickers.com/blog/hostinger-vps-plans>, <https://axelseo.com/blog/hostinger-vps-pricing/>, <https://www.techtransit.org/hostinger-vps-which-plan-to-buy/>
