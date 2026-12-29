---
type: feature
title: R1 · Ocultar lo que no va en el Básico
author: RedzyMaster
branch: feat/r1-basico
status: in-progress
timestamp: 2026-12-28T00:00:00Z
---

# R1 · Ocultar lo que no va en el Básico

## Intent
El plan Básico y la prueba no muestran ni usan Embudo (ni ventas), Seguimientos, Flujos, Secuencias, «Cuenta y marca», «API y webhooks» ni canales
distintos de WhatsApp. Nada se borra.

## Decisiones (de la persona responsable, 2026-12-28)
1. Solo Básico y prueba, con un único interruptor (`backend/src/modules/tenancy/version-basica.ts`). La web lo recibe en la sesión (`basico`).
2. Flujos, secuencias y flujos programados en un chat quedan en pausa, sin borrar, también los que van a mitad de camino.
3. Llaves de API, webhooks y canales que no son WhatsApp se apagan sin borrar. Antes de fusionar, contar en producción.
4. La estrella «En seguimiento» se queda.
5. El nombre del negocio se cambia en Perfil; lo demás de «Cuenta y marca» conserva su valor.
7. (Mismo día, más tarde) Fuera también Embudo, ventas, conversión y meta del mes. Dentro: IA de chats, entrenamiento, asistente Redzy, Informes básicos, etiquetas del sistema, Perfil, soporte y ayuda. 1 WhatsApp y 3 personas.
8. Las ventas se miden con las etiquetas del sistema: Resumen e Informes del Básico muestran «Lo que detectó la IA».
6. El seguimiento de 5 minutos al pasar un chat se guarda pero no se ve ni avisa como vencido.

## Scope
Fuera: el ingreso (`login-form`, `login-escena`, `login/page`, es de J1); el asistente Redzy (pasa a R3 mientras
`feat/redzy-asistente` no esté fusionada); `routing.service.ts` (J3).

## Checklist
- [ ] Servidor: interruptor y frenos (prueba: `vitest run`, `version-basica.spec.ts`)
- [ ] Configuración separada en un archivo por pestaña (prueba: `tsc`, `eslint`, Playwright de Ajustes)
- [ ] Pantallas y rastros ocultos (prueba: `version-basica.spec.ts` de Playwright a 375 y 1366)
- [ ] Nombre en Perfil; Resumen e Informes sin ventas (prueba: el mismo)
- [ ] PRD y tareas anotan que el Básico no promete seguimientos, flujos ni secuencias
- [ ] Controles de la constitución, revisión, capturas y PR contra `desarrollo`

## Antes de fusionar: contar en producción
Consulta de solo lectura (lista las cuentas Básico o de prueba que hoy usan algo que se va a frenar). Ejecutada sin error contra la base local de pruebas.

```sql
SELECT a.name AS cuenta, a.plan, x.que, x.cuantos
FROM (
  SELECT "accountId" id, 'Flujos encendidos' que, count(*) cuantos FROM "Automation" WHERE "isActive" GROUP BY 1
  UNION ALL SELECT "accountId", 'Flujos a mitad de camino', count(*) FROM "AutomationRun" WHERE status IN ('RUNNING','WAITING') OR "awaitingNodeId" IS NOT NULL GROUP BY 1
  UNION ALL SELECT "accountId", 'Secuencias activas', count(*) FROM "SequenceEnrollment" WHERE status = 'ACTIVE' GROUP BY 1
  UNION ALL SELECT "accountId", 'Flujos programados en chats', count(*) FROM "ScheduledReminder" WHERE kind = 'FLOW' AND status IN ('PENDING','SENDING') GROUP BY 1
  UNION ALL SELECT "accountId", 'Llaves de API', count(*) FROM "ApiKey" WHERE "revokedAt" IS NULL GROUP BY 1
  UNION ALL SELECT "accountId", 'Webhooks', count(*) FROM "WebhookSubscription" WHERE "isActive" GROUP BY 1
  UNION ALL SELECT "accountId", 'Canales que no son WhatsApp', count(*) FROM "ChannelConnection" WHERE type <> 'WHATSAPP' GROUP BY 1
) x
JOIN "Account" a ON a.id = x.id
WHERE translate(lower(btrim(a.plan)), 'á', 'a') IN ('basico', 'demo')
ORDER BY 1, 3;
```

## Evidence

## Next
Servidor.
