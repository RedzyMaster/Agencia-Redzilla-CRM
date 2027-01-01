---
type: verification
title: Verification — ingreso-con-codigo — 2027-01-01
description: Evidencia del paso 1 del ingreso con código al correo.
tags: [sdd, verification, ingreso]
timestamp: 2027-01-01T22:00:00Z
topic: sdd
slug: ingreso-con-codigo
---

# Verification — ingreso-con-codigo — 2027-01-01

## Controles
- Compilación del servidor y tipos de la web: sin errores. ESLint: 0 errores. oxlint: solo avisos que ya estaban.
- Pruebas del servidor: 5936 unitarias pasan.
- Pruebas de punta a punta del servidor: todas pasan repitiendo en base limpia y con `ENABLE_DEV_TOOLS`, `ALLOW_UNSIGNED_WEBHOOKS` y `BOLD_SANDBOX` de prueba las que en la primera corrida fallaron por el entorno. `broadcasts-schema` tiene un caso que llama a `pnpm`, que no está: se corrió el mismo `prisma migrate diff` a mano, sin diferencias.
- Playwright, en 1366 y 375 px: ingreso, registro, Google, Facebook, invitación, términos, Redzy, cambiar de cuenta, ficha, notas e inicio. Las fallas de datos ya usados pasan en una base limpia.

## Criterios
1–7 y 9: pruebas en `ingreso-con-codigo.e2e-spec.ts`, `registro.e2e-spec.ts`, `ingreso-basico.spec.ts` y `registro.spec.ts`. 8: las suites de contraseña, Google, Facebook y administrador.

## Rollback
Revertir el merge. La migración solo crea `AccessCode` y quita un NOT NULL: puede quedarse. Quien se creó sin contraseña la crea con «¿Olvidaste tu contraseña?».

## Capas no ejecutadas
- **HERRAMIENTA-AUSENTE** — `pnpm audit`: pnpm no está disponible en la copia de trabajo. No se agregaron dependencias.
- **NO-APLICA** — envío real de correos: se prueba con la carpeta y el buzón de pruebas; falta probar en producción.

## Hallazgos que se dejan
- Con el tope de registros pendientes lleno, el cuarto intento en 15 minutos muestra la casilla sin enviar código (`signup.service.ts`, `register`): se espera 15 minutos.
- El código de invitación se gasta antes de la transacción: un error ahí obliga a pedir otro.
- Si falla la consulta inicial de la invitación, la pantalla muestra contraseña hasta recargar.

## Verdict: PASS
