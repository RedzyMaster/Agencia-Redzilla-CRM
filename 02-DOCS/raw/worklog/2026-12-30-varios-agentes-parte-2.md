# 2026-12-30 — Varios agentes de IA, parte 2

- Rama `feat/ia-agentes-p2` (sale de `feat/ia-agentes`, PR 389 sin unir). Sin publicar.
- Cada canal usa su agente; rutas `/api/ai/agents`; dos migraciones (`ia_varios_agentes`, `ia_entrenamiento_anterior`).
- Controles: unitarias 5675 ✅; e2e en base nueva 1006 ✅, 1 ❌ (`resumen.e2e-spec.ts` «por semanas», ya fallaba); pantallas `ia-*` 215 ✅, 1 ❌ (`ia-entrenamiento:59` a 1440: botones de ayuda tapan el interruptor; tarjeta propuesta aparte); build y lint ✅.
- Trampa: tras añadir una columna, `pnpm db:setup` no regenera el cliente de Prisma; correr `pnpm exec prisma generate`.
- Pendiente: parte 3 (pantalla nueva), parte 4; plan de pago de Gemini y prueba real antes de unir la PR 389.
