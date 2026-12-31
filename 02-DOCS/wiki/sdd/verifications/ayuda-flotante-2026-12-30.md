---
type: verification
title: Verification — ayuda-flotante — 2026-12-30
description: Los botones de ayuda tapaban controles al final de una página.
tags: [sdd, verification]
timestamp: 2026-12-30T00:00:00Z
topic: sdd
slug: ayuda-flotante
source_state: origin/desarrollo a3360d11 + este arreglo
---

# Verification — ayuda-flotante — 2026-12-30

- Fallo confirmado antes del arreglo: `e2e/ia-entrenamiento.spec.ts:59` en escritorio-1440, sobre `desarrollo`.
- Después: build ✅ · lint ✅ (0 errores) · Playwright `ia-*`, barras-por-defecto, aviso-no-tapa, adjuntar-archivo y version-basica en escritorio-1440 y móvil-390: 293 ✅, 21 omitidas.
- Revisión (nivel 1, un revisor): sin defectos.
- Volver atrás: `git revert` del commit; sin base de datos ni variables.
- Queda: solo cubre las páginas con `PageContainer`; el embudo y el editor de flujos no se comprobaron. No se corrió la batería completa de Playwright.

## Veredicto: PASS para este arreglo
