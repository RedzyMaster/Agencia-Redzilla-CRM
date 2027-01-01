---
type: verification
title: Verification — equipo-rol-personalizado — 2026-12-31
description: Evidencia del rol Personalizado.
tags: [sdd, verification]
timestamp: 2026-12-31T00:00:00Z
topic: sdd
slug: equipo-rol-personalizado
---

# Verificación — Equipo, rol Personalizado

## Controles
- Servidor: compila, lint limpio, unitarias 5904/5904; e2e propias 11/11 y relacionadas (equipos, reparto, ajustes, ficha, auth, auditoría, contactos) en verde.
- Web: tipos y lint sin errores, build correcto, Playwright 156/156 (rol, equipos, reparto, ajustes, eliminar contactos, pestañas de Redzy).
- e2e completa del servidor: fallan archivos de IA, cobro Bold, difusiones-schema, cuenta bloqueada, preguntas con botones y sin responder, que ya fallaban sin este cambio.

## Criterios
- [x] AC1 a AC5: `backend/test/rol-personalizado.e2e-spec.ts` y `frontend/e2e/rol-personalizado.spec.ts`.

## Revisión
Seguridad, corrección y pruebas; sus hallazgos se corrigieron. Queda anotado, como ya pasaba con el asesor: `contacts/suggestions/:id` y `tags/persons/:id/:tag` no miran el alcance.

## Vuelta atrás
Revertir la fusión. La columna `permisos` puede quedarse; las personas personalizadas pasan a ser asesores normales.
