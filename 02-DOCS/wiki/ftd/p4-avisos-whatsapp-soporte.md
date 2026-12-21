---
type: ftd
title: P4 · Número de soporte envía plantillas y WhatsApp del dueño
author: RedzyIAjuanpablo
branch: feat/p4-cobro-calendario
status: in-progress
---

# P4 · Avisos de WhatsApp desde el número de soporte

## Intent
Un solo camino para que Redzilla avise por WhatsApp al dueño de una cuenta, con plantillas de Meta, desde el número de soporte (nunca desde el canal del cliente). Pieza del cobro por calendario (ola 1).

## Scope
- Servicio de envío con reintentos con espera y límite de velocidad; datos del número en variables del servidor.
- Registro `AvisoSoporte` con restricción única (cuenta, tipo, período).
- Campo `User.whatsapp` (con indicativo), pedido en la bienvenida y editable en Perfil.
- Aviso «sin número» visible para el equipo en «Empresas».
- Fuera: quién dispara cada aviso según el calendario (otra pieza), cobro automático de Bold.

## Checklist
- [ ] Validación del número (`whatsapp-dueno.spec.ts`)
- [ ] Servicio: no repite, sin número, reintentos, límite, sin secretos en errores
- [ ] Endpoint del dueño para guardar/quitar su WhatsApp
- [ ] Endpoint del equipo para ver avisos sin número
- [ ] Bienvenida / Perfil / Empresas a 375 px y 1366 px (Playwright)
- [ ] Migración aprobada y aplicada en `redzy_e2e_p4`
- [ ] lint, test, build de backend y frontend

## Evidence
(se llena con lo observado)

## Next
Escribir las pruebas del servicio de avisos.
