# Poses nuevas de Redzy para el Resumen

Diseño de referencia: `diseno-resumen.html` (en esta carpeta). Las genera Claude con Cloudinary (decisión del 2026-12-29).

## Cómo generarlas

Con `generate-image-from-images` de Cloudinary (antes sirvió el modelo `nano-banana-3-edit`), usar como referencias `frontend/public/redzy/saluda.webp` y `frontend/public/redzy/atiende.webp`, el texto base y una línea de la tabla. Mirar el saldo de créditos antes. Las diez ya están generadas (2026-12-29): `surf` y `reloj` una por imagen; las otras ocho en dos hojas de cuatro (`redzy-resumen/hoja-1` y `hoja-2` en Cloudinary), recortadas por cuadrante. Hacerlo en hojas gasta mucho menos.

### Texto base

> Usa exactamente el personaje de las imágenes adjuntas: peluche 3D de dinosaurio bebé, rojo anaranjado, panza color crema con franjas, ojos grandes café oscuro, púas en cabeza y cola, textura de felpa. No cambies colores, proporciones ni cara. Sin ropa (solo el accesorio que pida la pose). Pose dinámica y expresiva, con movimiento. Cuerpo entero, centrado, iluminación suave de estudio, fondo transparente (si no puedes, blanco puro y liso), sin texto, sin logos, imagen cuadrada de 1024×1024. Pose:

| Archivo | Panel | Pose |
|---|---|---|
| `surf.webp` | Saludo en día tranquilo | surfeando feliz sobre un globo de chat blanco gigante, como si fuera una tabla, con los brazos abiertos |
| `malabares.webp` | Saludo con clientes esperando | haciendo malabares con cuatro globos de chat en el aire, lengua afuera de concentración, uno a punto de caerse |
| `reloj.webp` | Por responder | colgado con las dos manos de la manecilla de un reloj gigante, haciendo fuerza para que no avance |
| `pesca.webp` | Quieren comprar | pescando con una caña y sacando del agua una bolsa de compras roja que brilla, con cara de sorpresa |
| `telescopio.webp` | A qué hora te escriben | sentado sobre una luna creciente, mirando por un telescopio, con un sol pequeño al otro lado |
| `orquesta.webp` | Tu equipo ahora | dirigiendo una orquesta con una batuta, subido en una tarima, con tres globos de chat ordenados a su alrededor |
| `planta.webp` | Redzy y la IA | regando con una regadera una planta cuyas hojas son bombillos encendidos, orgulloso |
| `avion.webp` | Última difusión | volando montado en un avión de papel gigante y lanzando sobres blancos al aire |
| `enredo.webp` | WhatsApp desconectado | enredado de pies a cabeza en un cable, intentando unir un enchufe con su toma, con una chispa pequeña |
| `flotador.webp` | Todo al día | flotando boca arriba en un flotador inflable, con gafas de sol y una bebida con pitillo |

Cada escena lleva una sola acción y un objeto grande, para que se entienda aunque se vea pequeña.

## Antes de usarlas

- La persona responsable las aprueba comparándolas con las actuales.
- Se guardan en esta carpeta en WebP, con fondo transparente, máximo 560×560 y unos 60 KB.
- No reemplazan ninguna imagen existente.
