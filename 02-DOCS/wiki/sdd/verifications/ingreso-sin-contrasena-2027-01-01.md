---
type: verification
title: Verification — ingreso-sin-contrasena — 2027-01-01
description: Evidencia del paso 2, la app de clientes sin contraseña.
tags: [sdd, verification, ingreso]
timestamp: 2027-01-01T23:50:00Z
topic: sdd
slug: ingreso-sin-contrasena
---

# Verification — ingreso-sin-contrasena — 2027-01-01

La persona responsable confirmó que el código del paso 1 llegó en producción.

## Controles
- Compilación del servidor, tipos y compilación de la web: sin errores. ESLint: 0 errores. oxlint: solo avisos.
- Unitarias del servidor: 5960 pasan. Punta a punta del servidor: pasan todas salvo un caso de `broadcasts-schema` que llama a `pnpm`, que no está; se corrió el mismo `prisma migrate diff` a mano, sin diferencias.
- Playwright en 1366 y 375 px: ingreso, sin contraseña, registro, Google, Facebook, Perfil, ficha, inicio y notas. Las fallas de una corrida fueron por datos usados, el tope de 10 ingresos por minuto y una prueba que leía el correo anterior (corregida).
- `ajustes-equipo` «canales por miembro» fallaba desde que coincidieron los PR 425 y 426 (aceptaba sin código): ajustada.

## Criterios
1, 2, 3, 5, 6, 7: `ingreso-con-codigo.e2e-spec.ts`, `codigo.service.spec.ts`. 4: `ingreso-sin-contrasena.spec.ts` (ingreso y Perfil; crear empresa por lectura del código y por el rechazo del servidor).

## Rollback
`PASSWORD_LOGIN=true` en Dokploy y volver a desplegar, o revertir el merge. Sin migración. Las contraseñas guardadas se conservan.

## Capas no ejecutadas
- **HERRAMIENTA-AUSENTE** — `pnpm audit`: pnpm no está. No se agregaron dependencias.
- **NO-APLICA** — correo real: falta mirar en producción.

## Hallazgos que se dejan
- Ningún ingreso sin sesión ofrece recuperar la contraseña del panel: un operador entra con Google y la cambia desde Perfil (`login-form.tsx`).
- El campo «Contraseña inicial» no vuelve con `PASSWORD_LOGIN=true`.
- El tope por correo pasa de 20 a 60 códigos al día (300 intentos, 0,03 % de acierto).

## Verdict: PASS
