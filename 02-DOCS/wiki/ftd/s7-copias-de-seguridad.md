---
author: RedzyIAjuanpablo
branch: feat/s7-salida
status: in-progress
---
# S7 · Copias de seguridad programadas y restauración probada

## Intención
Que la base de datos y los archivos de los chats tengan copia automática fuera del VPS, con aviso si falla, y una restauración probada.

## Alcance
Programas en `deploy/copias/` y guía en `deploy/README.md`. Sin cambios en backend, frontend ni base de datos. Decisiones en `02-DOCS/wiki/sdd/decisions.md` (2026-12-22).

## Lista
- [x] Copia de base y archivos, cifrada, con retención 7 días / 30 días / 6 meses — `probar.sh` secciones 1, 5 y 6.
- [x] Aviso si una copia falla — `probar.sh` sección 7.
- [x] Restauración solo sobre pruebas, rechaza lo real — `probar.sh` secciones 2, 3 y 4.
- [x] Restauración de punta a punta con la aplicación real — ver Evidencia.
- [x] Guía escrita — `deploy/README.md`, «Copias de seguridad y restauración».
- [ ] Copias programadas en el VPS (la persona responsable, guiada).
- [ ] Restauración de prueba en el VPS (la persona responsable, guiada).

## Evidencia (2026-12-22)
- `bash deploy/copias/probar.sh`: 83 de 83 comprobaciones bien (almacenamiento S3 simulado con rclone; no se usó Cloudflare real).
- Con las migraciones y la semilla reales: archivo subido por la API a un chat, copia, restauración en `redzy_prueba`, mismas cifras (2 cuentas, 5 personas, 17 mensajes), pasos manuales de recuperación ejecutados tal como están en la guía (vaciando antes el volumen) y la API, sobre ese volumen, devolvió el mismo archivo byte por byte.

## Sigue
Fusionar el PR, desplegar e instalar en el VPS (pasos 1 a 6 de la guía).
