---
type: verification
title: Verification — j3-asignacion-de-chats — 2026-12-29
description: Controles y criterios de J3 (reparto de chats y «Ocupado»).
tags: [sdd, verification]
timestamp: 2026-12-29T23:00:00Z
topic: sdd
slug: j3-asignacion-de-chats
source_state: 05287abf (clean salvo documentos)
---

# J3 — 2026-12-29

## Controles (con desarrollo ya integrado)
- backend build y lint: pasan.
- backend test: 5580 de 5581; `import-reader` (B3, de tiempo) falló una vez y pasa solo (110 de 110).
- backend test:e2e: 930 pasan, 9 fallan. 7 fallan igual con `backend/src` de desarrollo (`ia-mientras-responde`, `preguntas-botones`, `sin-responder`); `coexistencia` y `terminos-aceptacion` pasaron al repetirlas.
- frontend build y lint: pasan (5 avisos).
- Playwright, pantallas afectadas, 1366 y 375: 100 pasan, 22 se omiten.
- Antes de integrar: 542 pruebas de 42 archivos; los fallos eran de montaje (número de soporte falso) o heredados (`compositor.spec.ts:190`, igual sin estos cambios).
- `silenciar-favoritos` (tono, 1366 px): 3 fallan al hacer clic en `main`; 2 comprobadas sin estos cambios.

## Criterios
- [x] Dos asesores conectados reparten parejo — `reparto-chats.e2e-spec.ts`
- [x] Sin nadie disponible queda claro qué pasó — nota en el chat, mismo archivo
- [x] Se configura desde pantallas visibles — `ocupado.spec.ts`, `tiempos-de-respuesta.spec.ts`
- [x] Quien cerró la app no recibe — `realtime.gateway.ocupado.spec.ts`
- [x] Aviso de chat asignado — `push.listener.spec.ts`

## Vuelta atrás
`git revert -m 1` del merge del PR. Sin migración ni ajuste nuevo.

## Capas no ejecutadas
- **SUSTITUIDA** — Playwright completo (3272 pruebas, varias horas): solo las pantallas afectadas; no detecta roturas en otras. Los anchos 1440, 1024, 390 y 360 no se corrieron.
- **SUSTITUIDA** — contraste AA y respuesta en menos de 400 ms: revisados a ojo en capturas, sin medición.
- **HERRAMIENTA-AUSENTE** — teléfono real (aviso y teclado abierto).
- No ejecutado: revisión de un segundo agente y auditoría de dependencias.

## Veredicto
Los criterios de J3 pasan. La regla 2 no queda limpia del todo por fallos que ya trae desarrollo.
