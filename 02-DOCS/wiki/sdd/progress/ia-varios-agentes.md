## PR1 (la IA lee archivos y ubicaciones) — 2026-12-30
- status: programada, sin publicar
- commits: 7a59ce1c, 7dc3138e, 1f77f07a, 7bb504c2
- risk: tier 2 (migración) — 3 revisores; aprobación humana obligatoria
- review: ronda 1 (3 revisores) y ronda 2 (1 revisor, sin bloqueos); hallazgos corregidos. Sin consolidar ni verificar en el ledger.
- controls: unitarias IA 981 ✅ · unitarias backend 5660 ✅ (antes de 7bb504c2) · e2e backend 977 ✅ 1 ❌ (resumen.e2e-spec «por semanas», código no tocado, causa sin confirmar) · pantallas: tanda de chat e IA en 2 anchos; suite completa NO ejecutada (este equipo no la aguanta) · llamada real a Gemini NO ejecutada

## Decision queue
- blocking · PR1 · tier 2: aprobar antes de push/PR a `desarrollo` (producción).
- blocking · PR1: los archivos de clientes van a la llave de Gemini de la plataforma aunque la cuenta use otro proveedor. ¿Se acepta? Recomendación: aceptarlo solo con plan de pago de Gemini y el aviso de privacidad revisado.

## Corrección a la cola — 2026-12-30
- cerrado por la persona responsable: llave de Gemini de la plataforma, con plan de pago (ver decisions.md). Queda activar la facturación antes de desplegar.
- sigue abierto: aprobación para push/PR.

## PR2 (agentes por canal, T6–T8) — 2026-12-30
- status: programada, en revisión, sin publicar; rama feat/ia-agentes-p2 (sale de feat/ia-agentes)
- controls: unitarias backend ✅ · e2e backend en base nueva 995 ✅ 1 ❌ (resumen «por semanas», ya fallaba) · pantallas ia-* 215 ✅ 1 ❌ (ia-entrenamiento:59 en 1440: los botones de ayuda tapan el interruptor; web sin cambios en PR2; no comprobado en desarrollo)
- nota: la guarda del proyecto bloqueó una prueba que borraba filas dentro de una transacción; se reescribió sin borrar.

## PR2 — revisión, 2026-12-30
- panel de 3 (correctness/security/tests): fallos confirmados leyendo el código y con pruebas en rojo; corregidos en bedebab3; segunda ronda sobre ese cambio
- controls: unitarias 5675 ✅ · e2e base nueva 1006 ✅ 1 ❌ (resumen «por semanas») 8 omitidas, y ia-* 130 ✅ tras el último ajuste · build ✅ · lint ✅
- sin hacer: publicar la rama (sale de feat/ia-agentes, PR 389 sin unir); aprobación humana (tier 2: migraciones)
