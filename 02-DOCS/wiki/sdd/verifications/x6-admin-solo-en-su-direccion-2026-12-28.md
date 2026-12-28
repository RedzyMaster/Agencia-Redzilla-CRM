---
type: verification
title: Verificación — X6 · El administrador solo en su dirección — 2026-12-28
description: Evidencia de los controles, los criterios y la revisión de X6.
tags: [sdd, verification, auth, admin, deploy]
timestamp: 2026-12-28T15:00:00Z
topic: sdd
slug: x6-admin-solo-en-su-direccion
source_state: 52ccac42 (rama feat/x6-admin-aparte, con desarrollo 03c0740f integrado)
---

# Verificación — X6 — 2026-12-28

Pila propia de esta tarea: web en 3338, API en 4338, base `redzy_e2e_x6` (integración de la API en `redzy_e2e_x6_limpia`), Redis `/3`. No se tocó la base `redzy` ni los puertos 3000 y 4000.

## Controles

- backend: lint (`oxlint`) sin errores · `vitest run` 3943/3943 (344 archivos) · `nest build` ok
- backend integración (`vitest.config.e2e.ts`, base limpia `redzy_e2e_x6_limpia`, `BOLD_SANDBOX=true`): 859/860. La restante (`broadcasts-schema.e2e-spec.ts`, ajena a X6) llama a `pnpm` como comando y en esta máquina no está instalado así; con `pnpm` disponible ese archivo pasa 17/17.
- frontend: lint sin errores (5 avisos que ya estaban) · `tsc --noEmit` ok · `next build` ok
- `docker compose -f docker-compose.prod.yml config`: válido; la API y la web reciben `ADMIN_AUDIENCE_ENFORCED` (`false` por defecto).
- Playwright a 375 y 1366 px contra la web compilada (`next start`) y la API compilada:
  - **Encendido** (API y web con `ADMIN_AUDIENCE_ENFORCED=true`, `E2E_ADMIN_ENFORCED=true`): `admin-direccion`, `ingreso-admin`, `segundo-factor`, `cabeceras-seguridad` → 98 pasan, 0 fallan, 4 omitidas (las del bloque «apagado»).
  - **Apagado** (API y web con `ADMIN_AUDIENCE_ENFORCED=false`): las mismas más `admin-aparte`, `admin-celular`, `soporte-acotado`, `operador-sin-cuenta`, `auditoria-admin`, `soporte-admin` y `sin-cuenta` → 218 pasan, 0 fallan, 30 omitidas (las del bloque «encendido» y las que solo aplican a un tamaño).
- Capturas a 375 y 1366 px: `02-DOCS/raw/capturas/x6-admin-direccion/`.
- **Tras integrar `desarrollo` otra vez** (`03c0740f`: seguimientos y documentos; no toca la web ni los archivos de X6): `nest build` ok · lint sin errores · `vitest run` 3961/3962 (la restante es `import-reader.spec.ts`, que mide tiempos: falló por 9 ms con la máquina ocupada y sola pasa 110/110 tres veces) · Playwright encendido, `admin-direccion` e `ingreso-admin` a 375 y 1366 px: 72 pasan, 0 fallan. Las cifras de arriba son del commit `05978c51`, anterior a esa integración.

## Criterios

| # | Criterio | Evidencia |
|---|---|---|
| 1 | Encendido, la dirección de clientes responde 404 en `/admin`, `/admin/*`, `/api/admin-auth/*` y `/api/admin/*` | `direccion-admin.spec.ts` (todas las variantes y métodos) · `admin-direccion.spec.ts` «ya no muestra el administrador», «no atiende el ingreso ni las rutas» |
| 2 | Encendido, `admin.<dominio>` responde 404 en lo de clientes | `direccion-admin.spec.ts` (cinco prefijos, rodeo por la web en producción) · `admin-direccion.spec.ts` «no atiende lo de clientes» |
| 3 | Cada sesión en su dirección, en rutas y tiempo real | `jwt-auth.guard.direccion.spec.ts` (todas las clases de ruta, las dos sesiones, el rodeo) · `realtime.gateway.direccion.spec.ts` (con y sin cuenta) · `admin-direccion.spec.ts` «cada sesión en su dirección» |
| 4 | La cookie `redzy_art` solo en la dirección del administrador, sin `Domain` | `admin-direccion.spec.ts` «su cookie queda solo ahí» · `admin-auth.cookie.spec.ts` (sin cambios) |
| 5 | Sin CORS en `admin.<dominio>`; clientes igual | `direccion-admin.spec.ts` (CORS) · `realtime.gateway.direccion.spec.ts` (CORS del tiempo real) · `admin-direccion.spec.ts` «no da permisos de CORS» |
| 6 | La portada de `admin.<dominio>` lleva al administrador; ingreso completo a 375 y 1366 px | `admin-direccion.spec.ts` «la portada…», «el operador entra por su dirección, desde el celular también» |
| 7 | Sesión de soporte desde `admin.<dominio>` con el tiempo real en esa dirección | `admin-direccion.spec.ts` «la sesión de soporte funciona…» y CSP por dirección |
| 8 | Apagado, todo como antes; cambiar el interruptor no exige recompilar | Bloques «apagado» de las tres specs de la API · batería de pantallas con `ADMIN_AUDIENCE_ENFORCED=false` · prueba pura de `interruptorEncendido` · comprobación manual de abajo |
| 9 | La página «no existe» cumple el estándar de celular | `admin-direccion.spec.ts` «página «no existe»» · medición de abajo |
| 10 | `deploy/README.md` explica pasos, variable y vuelta atrás | Sección «Dirección propia del administrador (X3 y X6)» · `compose.admin.spec.ts` y `docker compose config` |
| 11 | Lint, build y pruebas limpios | Controles de arriba |

### Comprobación manual: el interruptor sin recompilar (criterio 8)

Un solo `next build`; después `next start` tres veces sobre esa misma compilación:

| Variable al arrancar | `/admin/empresas` en clientes | Portada de `admin.` |
|---|---|---|
| `ADMIN_AUDIENCE_ENFORCED=true` | 404 «Esta página no existe» | 307 a `/admin/empresas` |
| sin definir | 200 | 200 |
| `ADMIN_AUDIENCE_ENFORCED=false` | 200 | 200 |

### Medición: página «no existe» (criterio 9, reglas 13 y 14)

A 375 y a 1366 px, contra la web compilada: contraste del título 16,5 : 1, del texto 8,9 : 1 y del botón 4,57 : 1 (AA pide 4,5). Respuesta del servidor entre 12 y 46 ms y página lista entre 44 y 151 ms en ocho cargas (el tope es 400 ms). La primera carga tras arrancar, con la batería de pantallas corriendo a la vez, tardó 750 ms.

### Variantes de dirección probadas en vivo (interruptor encendido)

En la dirección de clientes, todas responden 404 o un 308 que termina en 404: `/admin/empresas`, `/%61dmin/empresas`, `/admin%2Fempresas`, `/Admin/empresas`, `/admin/`, `/admin`, `//admin/empresas`, `/./admin/empresas`, `/admin/../admin/empresas`, `/admin;x/empresas` y la petición interna de Next (`RSC`). En la API: `/api/%61dmin-auth/login`, `/api//admin-auth/login`, `/api/admin-auth%2Flogin`, `/api/./admin-auth/login`, `/api/x/../admin-auth/login`, `/api/admin-auth/login;x=1`.

## Revisión

Riesgo nivel 2 (`rsc risk`). Tres revisores independientes, de contexto limpio: corrección, seguridad y pruebas.

| Ronda | Commit | Hallazgos | Qué se hizo |
|---|---|---|---|
| 1 | `c0db602b` | Seguridad y corrección (el mismo, menor): en producción `admin.<dominio>/API/…` da un rodeo por la web y la API lo tomaba por la dirección de clientes. Corrección (menor): quien cambia su contraseña sin tener a dónde entrar caía en «no existe». Pruebas (2 bloqueantes de evidencia, 3 menores): el cruce de sesión y dirección no se probaba con cuenta en el tiempo real ni en toda clase de ruta; sin aserciones de la CSP, del valor `false` del interruptor ni del CORS del tiempo real | Para cerrar lo de clientes basta con que `Host` o `X-Forwarded-Host` nombren al administrador (`pudoLlegarPorElAdmin`); el respaldo pasa a `/sin-cuenta`; pruebas nuevas para todo lo señalado |
| 2 | `e48b9ac8` | Seguridad: 0. Corrección: 0. Pruebas: 1 menor (faltaba el caso «`Host` del administrador con lo reenviado de clientes») | Se añadió el caso |
| 3 | `05978c51` | Pruebas: 0. El código de producción es el mismo de la ronda 2 | — |

Los cambios malos que los revisores inventaron y que antes pasaban sin que ninguna prueba fallara (10 en la ronda 1 y 2 en la ronda 2) ahora hacen fallar la batería. En total se ejecutaron más de 60.

## Vuelta atrás

`ADMIN_AUDIENCE_ENFORCED=false` (o quitarla) en Dokploy y volver a desplegar. Sin migración. Para deshacer también lo que aplica siempre (CORS propio, tiempo real del administrador en su dirección, página «no existe»): `git revert` del merge.

## Límites y lo que no se ejecutó

- **Sin Traefik ni API en modo producción.** El rodeo por la web (`admin.<dominio>/API/…`) se prueba en Vitest con las mismas cabeceras que llegarían (`Host` interno y `X-Forwarded-Host` del administrador); no se reprodujo con un Traefik real.
- **Sin desplegar.** No se tocó Dokploy, el DNS ni ninguna variable del servidor. La comprobación en el servidor es la de `deploy/README.md`.
- **Sin teléfono real.** El celular es el de Playwright a 375 px.
- **Batería completa de Playwright** (unas 4.700 pruebas): no se corrió; solo los 11 archivos del administrador.
- **Pruebas inestables vistas con la máquina cargada** (dos baterías a la vez), ajenas a X6: `import-reader.spec.ts` (mide tiempos) y `auditoria-admin.spec.ts` «el selector de cuenta…» (consulta la auditoría antes de que termine de guardarse). Solas pasaron tres veces seguidas, y en las corridas finales pasaron.
- **Archivos estáticos.** El JavaScript de las pantallas del administrador se sirve desde las dos direcciones (`/_next/static`): no lleva datos y sin sesión del administrador no sirve de nada.
- **App instalada (PWA).** El `manifest` abre `/inicio` también en `admin.<dominio>`; viene de antes y no se probó instalada desde esa dirección.
- **Nombre de la dirección.** La API reconoce al administrador por el nombre (`admin.` delante). Un `X-Forwarded-Host` falsificado solo le cierra puertas a quien lo envía; nunca abre.
- Auditoría de dependencias: no aplica (no hay dependencias nuevas).
