---
type: progress
title: Progreso — Redzy asistente, entrega 1
description: Bitácora de construcción de redzy-preguntar, tarea por tarea, con su evidencia y la cola de decisiones.
tags: [sdd, progress, redzy]
timestamp: 2026-12-28T00:00:00Z
topic: sdd
slug: redzy-preguntar
---

# Progreso — Redzy asistente, entrega 1

> Plan y tareas: [../plans/redzy-preguntar.md](../plans/redzy-preguntar.md) · Spec: [../specs/redzy-preguntar.md](../specs/redzy-preguntar.md)
> Modo: autopiloto, aprobado por la persona responsable el 2026-12-28 («Sí, empieza»). Rama `feat/redzy-asistente`, carpeta `.worktrees/redzy-asistente`.
> Esta bitácora solo crece: una tarea `complete` no se vuelve a hacer. Las correcciones van como entradas nuevas.

## Decision queue

- **blocking · T024 · nivel 1** — Llave de IA real para la tanda de 66 frases. *Pregunta:* ¿qué llave y qué modelo se usan? *Opciones:* (a) la llave de desarrollo que la persona indique; (b) la de la plataforma en producción, con su permiso. *Recomendación:* (a). *Efecto:* sin ella T024 queda **no ejecutada** y el PR no se abre.
- **review-after · entrega** — Un solo PR de unas 3.000 líneas. *Base:* la persona pidió PR solo con cambio que se note. Se le confirma antes de abrirlo.
- **review-after · plan** — El diseño técnico se aprobó en autopiloto, no punto por punto. La persona lo revisa después.

## Bitácora

## T027 — 2026-12-28
- status: complete
- hecho: `origin/desarrollo` (03c0740f, incluye el PR 371 del corte de «hoy») integrado en `feat/redzy-asistente` con el commit f97a9e7f. Un solo choque, en `decisions.md` (los dos lados agregaron al final): se conservaron ambas partes.
- comprobación: `git merge-base --is-ancestor origin/desarrollo HEAD` devuelve 0; `pnpm install --frozen-lockfile` terminó bien en `backend/` y `frontend/`; `vitest run src/modules/redzy src/modules/analytics src/common/time`: 5 archivos, 58 pruebas pasan.
- firmas ajenas releídas contra el código al día: `InboxService.list/counts`, `AnalyticsService.overview/team`, `IdentityService.list`, `TasksService.list/counts`, `AuditService.listForAccount`, `UsersService.listMembers`, `ChannelsService.list`, `TagsService.list`. Sin cambios frente al plan. Nuevo y útil: `TenancyService.zonaHorariaActual()` y `common/time/dia-en-zona.ts`; los bloques de T001 y T010 ya los nombran.
- risk: nivel 0 (documentos e integración).
- controls: pruebas ✅ · compilación: no ejecutada (no hay código nuevo) · seguridad: no aplica · trazabilidad ✅ (regla 5).
- entorno: `backend/.env` de prueba creado en esta carpeta, ignorado por git, sin apuntar a ninguna base real. No existe `.rsc/skill-registry.json`: las habilidades se eligen por nombre (`nestjs`, `nestjs-testing`, `nextjs`, `react`).
