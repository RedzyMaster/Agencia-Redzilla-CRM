---
type: verification
title: Verificación — X7 segundo factor para operadores — 2026-12-23
description: Evidencia de los controles y criterios de X7.
tags: [sdd, verification, auth]
timestamp: 2026-12-23T15:00:00Z
topic: sdd
slug: x7-segundo-factor-operadores
source_state: d18bf8fd + cambios sin confirmar (dirty)
---

# Verificación — X7 — 2026-12-23

## Controles
- backend: lint sin errores · `vitest run` 3820/3820 · `nest build` ok
- backend integración (base limpia, `BOLD_SANDBOX=true`): 842/843. La restante (`broadcasts-counters`, cuenta de avisos en vivo) pasó 19/19 dos veces sola: intermitente.
- frontend: lint sin errores (5 avisos) · `next build` ok
- Playwright 1366 y 375 (ingreso, administrador, menú, soporte, auditoría, segundo factor): pasan salvo 3 (abajo). Ingreso y segundo factor con el interruptor encendido: 40/40.

## Criterios
- [x] Un operador no entra sin su código — `segundo-factor.e2e-spec.ts`, `segundo-factor.spec.ts`
- [x] Activación guiada la primera vez — ídem, capturas en `02-DOCS/raw/capturas/x7-segundo-factor/`
- [x] Recuperación (código propio, otro operador, comando) — e2e; el comando se probó sin y con `--confirmar`
- [x] Todo auditado — e2e

## Seguridad (revisión propia, sin revisor aparte)
- Corregido: una sesión de administrador abierta solo con contraseña revivía al activar; ahora se borra (con prueba).
- Límite: la primera activación la protege solo la contraseña.
- Límite: con `ADMIN_AUDIENCE_ENFORCED` apagado, las puertas de la app de clientes siguen sin código.

## Vuelta atrás
`git revert` del merge. La migración solo añade columnas y una tabla: la versión anterior funciona sin tocarla.

## No ejecutado
- Batería completa de Playwright (unas 1.500 pruebas por ancho): solo las relacionadas.
- Auditoría de dependencias: NO-APLICA (no hay dependencias nuevas).
- Prueba con un teléfono y una aplicación de códigos reales.

## Fallos abiertos
- `auditoria-admin.spec.ts:183` (375): busca el botón «Perfil y más secciones», que no existe en `src/`.
- `ingreso-google.spec.ts:222` (375 y 1366): la ventana «Deja tu WhatsApp» tapa «Perfil».
No se repitieron sobre `desarrollo`.

## Veredicto: INCOMPLETO
Los criterios de X7 pasan. La regla 2 (batería completa limpia) no está cumplida.
