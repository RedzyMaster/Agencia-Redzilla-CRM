---
type: verification
title: Verification — j1-ingreso-registro — 2026-12-29
description: Controles y criterios de J1 (ingreso y registro).
tags: [sdd, verification]
timestamp: 2026-12-29T17:00:00Z
topic: sdd
slug: j1-ingreso-registro
source_state: 9693fe41 + cambios de J1 sin confirmar al medir
---

# Verificación — J1 — 2026-12-29

## Controles
- backend: `pnpm lint` sin errores (solo avisos); `pnpm build` limpio; `pnpm test` 3990 de 3992 con las pantallas corriendo a la vez. Las 2 fallidas (`import-reader.spec.ts`, límite de tiempo) pasan solas (110/110). J1 no cambia el backend.
- frontend: `pnpm lint` 0 errores, 5 avisos; `pnpm build` limpio.
- Playwright, código final, 375 y 1366 px (Google, Facebook, registro, ingreso): 78 pasan, 4 se saltan, 0 fallan.
- Playwright, seis anchos (ingreso, términos, cuenta vacía, administrador): 329 pasan, 49 se saltan, 6 fallan. Las 6 son `ingreso-admin.spec.ts:175`, que recibe 429 (límite de intentos) tras las pruebas anteriores del archivo; sola, en 1366, pasa. Después de esta corrida se ajustó el ingreso con pantalla baja.

## Repetición tras integrar desarrollo (e1f9766d, con el PR 375)
- backend: `pnpm lint` sin errores (solo avisos); `pnpm build` limpio; `pnpm test` 5578 de 5578.
- frontend: `pnpm lint` 0 errores, 5 avisos; `next build` limpio.
- Playwright, 375 y 1366 px (Google, Facebook, registro, ingreso, términos, cuenta vacía): 145 pasan, 6 se saltan, 1 falla. La fallida (`inicio-cuenta-vacia.spec.ts:364`, escritorio-1366) pasa sola 3 de 3: intermitente.

## Revisión de tres revisores (errores, seguridad, pruebas)
- Sin bloqueantes. Corregido: el arreglo del teclado no servía en un teléfono real (ahora se mira la vista visible, no el alto de la página); «Plan Pro» y el canal anunciado no estaban vigilados por las pruebas (mutantes comprobados); 503 en inglés al ingresar; corrector del navegador sobre la contraseña visible; zoom e iPhone en el teclado.
- Quedan: en celular de lado, «Recupera tu acceso» puede abrir fuera de la vista (ya pasaba); un 503 en registro o recuperación muestra el texto del servidor (ya pasaba).
- Última corrida, 375 y 1366 px: 157 pasan, 13 se saltan, 0 fallan. El límite de registros obliga a reiniciar la API entre corridas seguidas.
- Sin probar en un teléfono real: el teclado se simula.

## Estándar de celular
- 375 y 1366 px: probado. Sin desplazamiento lateral ni botones de menos de 44 px (medido en ingreso, crear, verificar y contraseña nueva).
- Botón principal con pantalla de 460 px de alto: «Ingresar» termina en 438 y «Crear cuenta» en 455.
- Formularios en una columna; teclado de correo en el campo de correo.
- «Recupera tu acceso» sube desde abajo y se cierra con un botón.
- Sin barra inferior ni barra de chat en estas pantallas.
- Contraste AA: revisado a ojo; «o ingresa con» se oscureció. Menos de 400 ms: sin medición.

## Capas no ejecutadas
- **SUSTITUIDA** — tanda completa de Playwright (9858 pruebas): se corrieron las del ingreso y la cuenta. No detecta fallos en otras pantallas.
- **SUSTITUIDA** — Google, Facebook y correo: simulados. No detecta fallos de las cuentas reales, de la entrega del correo ni de su apertura en un teléfono.
- **HERRAMIENTA-AUSENTE** — teclado real de un teléfono: se simuló con una pantalla baja.

## Vuelta atrás
`git revert` del merge. Sin migración ni variables nuevas.

## Veredicto: criterios de J1 cumplidos en simulación; cierre INCOMPLETO
Falta la tanda completa de Playwright y la prueba en producción con un correo propio.
