---
type: verification
title: Verification — equipo-ficha-historial — 2027-01-01
description: Resultado de las comprobaciones de la ficha del equipo y su historial.
tags: [sdd, verification]
timestamp: 2027-01-01T18:00:00Z
topic: sdd
slug: equipo-ficha-historial
---

# Verificación — equipo-ficha-historial — 2027-01-01

## Controles

- Servidor: compila (`tsconfig.build.json`), 5935/5935 pruebas unitarias, oxlint solo avisos ajenos.
- Servidor e2e (bases `redzy_e2e_*`): ficha-asesor, rol-personalizado, ajustes-equipo, equipos, auditoría, contactos e identidad pasan; con base reusada hubo lentitud y datos viejos, repetidos en limpio o con más tiempo.
- Web: tipos, lint (solo avisos) y `next build` bien; Playwright 147 pasan, 3 se saltan (equipo, reparto, equipos, rol, auditoría de cuenta).
- Pantallas miradas en 1440 y 390.

## Criterios

AC1–AC5: pruebas de pantalla y de servidor. AC6: `audit-describe.spec.ts` y `audit.service.spec.ts`.

## No ejecutado

Batería e2e completa del servidor y de pantalla; `auditoria-admin.spec.ts` de pantalla (apunta al puerto 4000, apagado); calendario nativo real (se comprobó que se pide con `showPicker`).

## Rollback

Revertir el merge. Sin migración.

## Revisión

Un revisor (seguridad), dos pasadas. Corregido: chats resueltos que volvían a quien se eliminó, pestañas abiertas, invitaciones hechas por esa persona (se vencen, no se borran), nombres en el historial viejo y reintento del historial. Queda: un segundo corte de conexión antes de 30 s no reintenta hasta recargar.
