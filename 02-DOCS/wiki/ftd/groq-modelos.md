---
author: RedzyMaster
branch: fix/groq-modelos
status: in-progress
---
# Modelos retirados de la IA de arranque

## Intent
La llave de Groq puesta en producción no respondía: la app pedía `llama-3.1-8b-instant`, que Groq apagó para las
cuentas gratis el 2026-08-16 (igual que `llama-3.3-70b-versatile`). `gemini-2.0-flash` se apagó el 2026-06-01.
Carril: FTD, cambio acotado sin migración ni pantallas.

## Scope
Dentro: cadena de arranque, modelo del botón «Probar», modelos sugeridos y `reasoning_effort: 'low'` para los
modelos que razonan antes de responder. OpenRouter no cambia: sus modelos siguen publicados.
Fuera: migrar los pasos que alguna cuenta tenga guardados con un modelo viejo (su respaldo es la cadena nueva).

## Fuentes (leídas el 2026-12-22)
- https://console.groq.com/docs/deprecations — reemplazos `openai/gpt-oss-20b` y `openai/gpt-oss-120b`.
- https://ai.google.dev/gemini-api/docs/deprecations — reemplazo `gemini-3.6-flash`.
- https://openrouter.ai/api/v1/models — los modelos `:free` en uso existen.

## Checklist
- [x] Nada pide un modelo retirado — `providers/modelos-vigentes.spec.ts`
- [x] Groq (gpt-oss) y Gemini 3 piden razonar poco — misma prueba
- [x] Una respuesta vacía pasa al siguiente proveedor — misma prueba
- [x] Lint, build y pruebas del backend limpios
- [ ] «Probar» responde con la llave real y una cuenta nueva recibe respuesta — lo hace la persona responsable

## Evidence
- Las 4 pruebas nuevas de modelo y razonamiento fallaron antes del cambio y pasan después.
- `pnpm lint` y `pnpm build` limpios; `vitest run` completo en verde.
- Revisión de corrección (riesgo 1): halló pruebas e2e con nombres viejos (corregidas, sin correr: Docker apagado) y la respuesta vacía dada por buena (corregida).
- Sin probar contra Groq ni Gemini reales: la llave solo está en el servidor.

## Next
Revisión, PR a `desarrollo` y prueba en el panel «IA de la plataforma» tras el despliegue.
