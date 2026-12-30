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

## T9 y T10 (parte 3, pantalla) — 2026-12-30
- status: complete (revisión: sin graves; corregidos 1-4 y 6; queda el 5 anotado)
- red: `e2e/ia-agentes.spec.ts` 8 de 9 fallaban antes de construir; la prueba del chat de prueba en `ia-agentes-conducta.e2e-spec.ts` daba 404
- green: 18 de 18 (1440 y 390); con las `ia-*`, `un-solo-nombre`, `version-basica`, `primeros-pasos` y `cabeceras-seguridad`, los 6 fallos de la primera tanda (3 casos) quedaron corregidos
- servidor: 5675 unitarias y 131 e2e `ia-*`
- risk: tier 1 — un revisor
- abierto: el fallo previo de `resumen.e2e-spec.ts` (ajeno) sigue sin diagnosticar; llamada real a Gemini pendiente

## T11 (parte 4) — 2026-12-30
- status: complete
- red: 2 e2e de servidor y 2 de pantalla fallaban antes de construir; AC4 ya pasaba
- risk: tier 1 — un revisor; 2 hallazgos corregidos
- controles: ver `verifications/ia-varios-agentes-parte-4-2026-12-30.md`
- con esto queda construida la entrega 1 (T1–T11); falta la prueba real con Gemini

## Cierre de la entrega 1 — revisión completa — 2026-12-30

- Riesgo nivel 2: tres revisores (funcionamiento, seguridad, pruebas), 3 rondas sobre la rama.
- Corregido: el tope de 20 páginas no contaba PDF comprimidos; la primera corrección permitía frenar el servidor con un PDF trucado y se reescribió con topes (16 MB, 500 bloques, sin releer bytes); pruebas que faltaban de agentes, canales, entrenamiento y análisis.
- Controles: unitarias 5687; e2e de IA 140; e2e completa antes del último arreglo 1020 pasan, 8 omitidas, 1 falla (resumen, PR 392).

## Decision queue

- **blocking** (cierre, nivel 2) — Chat en canal sin agente o agente en Pruebas: lo acordado dice «atiende el equipo», pero queda sin asignar y los asesores no lo ven (ya pasa hoy con la IA apagada). Opciones: dejarlo así (lo asigna dueño o gerencia) o asignarlo solo a un asesor. Recomendación: asignarlo. Decide la persona responsable.
- **review-after** — Con un solo agente, apagar el entrenamiento lo deja respondiendo aunque se haya elegido «Con revisión» durante el entrenamiento.
- **review-after** — Pruebas por añadir: PDF legítimo con muchos bloques o cabecera larga; resultado esperado ante un bloque dañado.
- **review-after** — Menores: un PDF armado a propósito puede saltarse el tope de páginas (queda el tope de 14 MB); entrenar despierta también borradores apagados; dos borrados a la vez podrían dejar la cuenta sin agentes.

- 2026-12-30 — **cerrada** la decisión de los chats sin agente o en Pruebas: la persona responsable respondió «Déjalo como está».
