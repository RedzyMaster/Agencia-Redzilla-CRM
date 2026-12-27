---
type: ftd
title: X7 · Segundo factor para operadores
author: RedzyIAjuanpablo
branch: feat/x7-admin-aparte
status: in-progress
timestamp: 2026-12-23T00:00:00Z
---

# X7 · Segundo factor para operadores

## Intent
Un operador de la plataforma no entra sin contraseña **y** código de una aplicación de códigos.

## Scope
- Ingreso en dos pasos, activación guiada (QR y 10 códigos de recuperación), cambio de teléfono, reinicio por otro operador y por comando del servidor, auditoría.
- Con `ADMIN_AUDIENCE_ENFORCED=true`, las sesiones de la app de clientes no llevan poderes de operador.
- Migración `20270109090000_x7_segundo_factor`. Plan y migración aprobados por la persona responsable el 2026-12-23.
- Fuera: contraseña larga exclusiva para operadores, aviso de soporte (X5), aspecto aparte (X4).

## Checklist
- [x] Sin código no hay sesión (Vitest e2e)
- [x] Activación guiada la primera vez (e2e y Playwright 375/1366)
- [x] Recuperación: código propio, otro operador, comando (e2e)
- [x] Todo auditado (e2e)
- [ ] Lint, pruebas y build limpios
- [x] Revisión de seguridad

## Evidence
Ver [verificación](../sdd/verifications/x7-segundo-factor-operadores-2026-12-23.md).

## Next
Revisión y fusión por la persona responsable; batería completa de Playwright pendiente.
