---
author: RedzyMaster
branch: fix/x3-admin-produccion
status: in-progress
---
# Dirección del administrador en producción (complemento de X3)

## Intent
X3 dejó el ingreso del administrador en el código, pero `docker-compose.prod.yml` no enruta `admin.<dominio>` ni
entrega `ADMIN_AUDIENCE_ENFORCED` a la API: en el servidor no se podía estrenar.

## Scope
- Dentro: rutas de Traefik para `admin.${DOMAIN}` (web, API, redirección a https), las dos variables de X3 en la API, guía y plantilla de variables.
- Fuera: el registro DNS, el despliegue y encender el interruptor (los hace la persona responsable). Sin cambios de código ni de base de datos.

## Checklist
- [x] Prueba que falla sin las rutas ni las variables y pasa con ellas.
- [x] `docker compose config` resuelve `admin.<dominio>` y el interruptor queda en `false` si no se define.
- [x] Guía y plantilla de variables al día.
- [x] Controles: lint, pruebas y compilación.

## Evidence
- Prueba nueva: 3 fallan antes del cambio; después `vitest run src/config` 61/61.
- `docker compose config` con `DOMAIN=ejemplo.test`: routers `admin.ejemplo.test` (web, api, http) e interruptor `"false"`.
- Backend: lint sin errores; `pnpm test` 3766/3766 (un primer pase tuvo 3 fallos intermitentes); `nest build` correcto.
- Sube a ASDD (riesgo 2): ficha `specs/x3-admin-produccion.md`.
- Frontend: sin cambios, sus controles no se ejecutaron. Traefik real: no probado.

- Revisión (3 lentes): corregidos CORS en `admin.`, enlaces de clientes creados desde `admin.` y la prueba del compose (las 7 alteraciones del revisor ahora fallan).
- Web: lint sin errores, compilación correcta, prueba de `origenClientes` pasa. La batería Playwright completa no se ejecutó.

## Next
Revisión y PR.
