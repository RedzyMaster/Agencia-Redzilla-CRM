---
type: verification
title: Verification — equipo-reparto-seguro — 2026-12-31
description: Evidencia de la parte 1 de Equipo — reparto seguro, envíos por defecto y eliminar contacto.
tags: [sdd, verification]
timestamp: 2026-12-31T17:00:00Z
topic: sdd
slug: equipo-reparto-seguro
source_state: 5ecfdc94 (clean)
---

# Verification — equipo-reparto-seguro — 2026-12-31

## Controles
- Backend `nest build` → PASS. Vitest → 5745 de 5745 (en 352507f5; después solo se agregaron pruebas e2e).
- Backend e2e completo (en 352507f5) → 1062 pasan, 8 omitidas, 1 falla: `auditoria-admin` por datos que dejan otras pruebas en la misma base; sola, en base recién sembrada, 9 de 9.
- `reparto-chats` en 5ecfdc94 → 26 de 26.
- Frontend `tsc` y `next build` → PASS; `eslint` → 0 errores, 7 avisos.
- Playwright (ajustes-equipo, eliminar-contactos, ficha; 1440 y 390) → 73 pasan, 16 omitidas, 1 falla por una espera de la propia prueba; corregida, `eliminar-contactos` 16 de 16.

## Criterios
- [x] AC1 — «no deja asignar a un desactivado, a un observador ni a alguien de otra cuenta».
- [x] AC2 — pruebas de desactivar y pasar a observador, con todos los chats sin resolver.
- [x] AC3 — entrega de Redzy, mensaje real de un cliente, respuesta a difusión y respuesta del equipo.
- [x] AC4 — invitaciones y cambios de cargo probados; la actualización de los miembros actuales (migración) se aplicó en base de pruebas y no tiene prueba propia.
- [x] AC5 — `eliminar-contactos.spec.ts`: panel, página completa y sin permiso.

## Revisión
Tres revisores (corrección, seguridad, pruebas). Falla seria encontrada y corregida: un cliente antiguo que volvía a escribir quedaba con la persona desactivada.

## Capas no ejecutadas
- Batería completa de Playwright y anchos distintos de 1440 y 390: no ejecutada.
- `pnpm audit`: no ejecutado (no se cambiaron dependencias).
- `tsc` sobre las pruebas del backend: hay errores de tipos anteriores en archivos que esta rama no toca.

## Quedan abiertos
- Los chats de quienes ya estaban desactivados antes de publicar no se reparten solos.
- El responsable de un contacto (`ownerId`) se acepta sin validar (anterior a esta rama).
- El reloj de respuesta del chat soltado no se reinicia (igual que al reasignar a mano).

## Cómo se revierte
Revertir el merge del PR. La migración solo cambia datos (enciende permisos) y no se deshace sola: se apagan desde Equipo.

## Verdict: PASS
