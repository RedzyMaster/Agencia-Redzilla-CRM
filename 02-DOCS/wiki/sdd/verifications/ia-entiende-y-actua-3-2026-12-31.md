---
type: verification
title: Verificación — ia-entiende-y-actua, parte 3 — 2026-12-31
description: Comandos ejecutados y resultados para las acciones del agente.
tags: [sdd, verification]
timestamp: 2026-12-31T18:05:00Z
topic: sdd
slug: ia-entiende-y-actua
source_state: 5c1030b9 (código); después solo documentación
---

# Parte 3: acciones del agente

## Controles
- Servidor: `pnpm lint` sin errores, `pnpm build` y `tsc` desde cero correctos.
- Servidor, unitarias: `pnpm test` 5841 de 5842; falla por tiempo `import-reader.spec.ts` B3 con el equipo cargado; sola pasa 110 de 110.
- Servidor, e2e de IA: `test/ia-` 182 de 183 (la que falló era una comprobación mal escrita); corregida, `test/ia-acciones` 22 de 22.
- Pantalla: `tsc` y `pnpm lint` sin errores (4 avisos); `pnpm build` correcto.
- Navegador, `e2e.ia-` en escritorio-1440 y movil-390: 265 pasan, 9 omitidas, 4 fallan (2 pruebas en dos tamaños).
  - `ia-acciones` «Deshacer»: corregida (las notas de Redzy quedaban ocultas); `e2e.ia-acciones` 6 de 6.
  - `ia-encabezado-y-volver` «quien habló va en negrita»: falla porque `df7622b5` (ya en `desarrollo`) quitó ese nombre en negrita. No es de este cambio y queda pendiente.

## Criterios de la parte 3
Cubiertos por `backend/test/ia-acciones.e2e-spec.ts`, `agent-actions.spec.ts` y `frontend/e2e/ia-acciones.spec.ts`: interruptor por acción apagado de fábrica, Activo con nota y deshacer, Con revisión en la propuesta, chat de prueba, aislamiento por cuenta, datos solo escritos por el cliente y en campos vacíos, solo etapas abiertas, un recordatorio pendiente.

## Capas no ejecutadas
- **SUSTITUIDA** — navegador: solo las pruebas de IA y en 2 de 6 tamaños; no detecta fallos en otras pantallas ni en 1366, 1024, 375 o 360.
- **SUSTITUIDA** — e2e del servidor: solo `test/ia-`; no detecta fallos en otros módulos.
- **HERRAMIENTA-AUSENTE** — modelo real: no se probó con Gemini; el modelo se simula. El responsable dejó esa prueba para el final.

## Vuelta atrás
Revertir la unión de la PR. La migración `20270113140000_ia_acciones` solo añade dos columnas; pueden quedarse.

## Decisiones de revisión
- No se ejecutó `finding-verifier`: cada hallazgo corregido tiene una prueba.
- Se dejan como están: un correo dicho en un chat, sin otro dato, sigue reconociendo al contacto; si un campo de `actions` viene mal, se descartan todas; rechazar la sugerencia de unión deja el correo en quien lo escribió.

## Pendiente (ronda 3, no corregido)
- Si una persona quita de la ficha un correo que anotó Redzy y el dato sigue en la conversación reciente, Redzy puede volver a anotarlo (`identity.service.ts`, `setEmail` y `llenarSiVacio`). Queda con nota y «Deshacer». Arreglo propuesto: no repetir un dato que ya tiene nota de acción en el contacto.
