---
type: ftd
title: Pruebas de pantalla que fallaban en desarrollo tras la PR 380
status: hecho
timestamp: 2026-12-29
---

# Pruebas de pantalla que fallaban en desarrollo (1366 y 375 px)

## Intención

Explicar cada falla (app, prueba o montaje), corregirla y dejar la tanda en verde con la base recién sembrada.

## Resultado por falla

| Prueba | De quién es | Causa | Arreglo |
|---|---|---|---|
| `admin-aparte:214` | Prueba | Fingía que una cuenta ajena era propia; el servidor respondía «falta el motivo» y la web volvía al administrador | Se le presta la cuenta y la sesión del gerente |
| `historial:84` (1366) | **App** | Con «Ayuda» encendida, los botones flotantes tapan «Ir al último» | El botón se corre a la izquierda (aprobado por la persona responsable) |
| `historial:95`, `historial:63` | Prueba | Actuaban antes de que llegaran las franjas que encogen el chat | Esperan a que quede quieto |
| `ia-agotada:36` (1366) | **App** | Los botones flotantes tapan «Conectar mi IA» | El aviso deja libre esa columna (aprobado) |
| `ingreso-admin:175`, `segundo-factor:106` | Montaje | El ingreso del administrador admite 5 intentos por minuto | `ADMIN_LOGIN_PER_MINUTE=100` (README del frontend) |
| `reenviar:264` | Prueba | La prueba terminaba con una petición simulada a medias | Se ignora esa petición |
| `un-solo-nombre:83` (375) | Prueba | Contaba como texto cortado la zona táctil invisible del botón | Se mide sin ella |
| `ingreso-facebook:236` | Prueba | Leía el código de un correo de una corrida anterior antes de que llegara el nuevo | Solo mira correos posteriores al clic |
| `ingreso-google:76`, `listas-etiquetas:57`, `silenciar-favoritos` | Montaje | Pasan sin tocar nada con los puertos y variables correctos | README del frontend |

## Lista

- [x] Reproducir: 12 fallas y 179 en verde en las 11 specs, a 1366 y 375 px.
- [x] Corregir pruebas y anotar el montaje: repetición de 6 specs, 108 en verde y 1 falla (`historial:84`).
- [x] Arreglar los botones de «Ayuda», con visto bueno.
- [x] Once specs con base recién sembrada: 189 en verde y 2 fallas (`ingreso-facebook:236`), corregidas; `ingreso-facebook` completa: 20 en verde.
- [x] `pnpm lint` (0 errores, 5 avisos) y `pnpm build`.
- [x] Tras integrar `desarrollo` (PR 376 y 381), las once specs con base nueva: 191 en verde, 7 omitidas por ancho.
- [x] PR con base `desarrollo`.
