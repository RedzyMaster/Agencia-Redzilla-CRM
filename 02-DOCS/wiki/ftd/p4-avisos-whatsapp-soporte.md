---
type: ftd
title: P4 · Número de soporte envía plantillas y WhatsApp del dueño
author: RedzyIAjuanpablo
branch: feat/p4-cobro-calendario
status: done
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
- [x] Validación del número (`whatsapp-dueno.spec.ts`, 8 pruebas)
- [x] Servicio: no repite, sin número, reintentos, límite, sin secretos en errores
- [x] Endpoint del dueño para guardar/quitar su WhatsApp
- [x] Endpoint del equipo para ver avisos sin número
- [x] Bienvenida / Perfil / Empresas a 375 px y 1366 px (Playwright)
- [x] Migración aprobada y aplicada en `redzy_e2e_p4`
- [x] lint, test, build de backend y frontend

## Evidence
- Backend: `pnpm test` 326 archivos / 3709 pruebas pasan; `pnpm build` y `pnpm lint` sin errores. e2e `whatsapp-dueno.e2e-spec.ts`: 7 de 7 (sin sesión 401, otra cuenta no entra, el aviso no se repite).
- Frontend: `pnpm lint` sin errores (5 avisos que ya existían), `pnpm build` pasa. Playwright `whatsapp-dueno.spec.ts`: 22 de 22 a 375 y 1366 px.
- Migración `20270107090000_p4_avisos_soporte` aplicada; `migrate diff` sin diferencias.
- Pruebas de pantalla de todo lo que usa al propietario, a 375 px, contra la versión compilada: 615 pasan, 30 se saltan, 4 fallan. Ningún fallo toca la hoja nueva:
  - `auditoria-admin`: la prueba busca el botón «Perfil y más secciones», que hoy se llama «Más».
  - `probar-numero`: el endpoint de simulación `/api/dev/simulate` responde 403 en el API de prueba.
  - `recorrido-celular` (Canales y bandeja): auditoría de toques en pantallas que este cambio no toca.
  - No se comparó contra `origin/desarrollo` limpio; se descarta por lectura del código y de las capturas.
- No se envió ningún mensaje real.
- Fusionada en `desarrollo` (PR 343, commit `40fa1472`). Dokploy desplegó ese commit en verde (3 min 12 s).
- Prueba manual en local (API y web de prueba, base `redzy_e2e_p4`): el dueño sin número ve la hoja «Deja tu WhatsApp»; `123` se rechaza con el mensaje de ayuda; `3001234567` guarda `+573001234567`.
- Sin comprobar: la hoja en producción (no hubo sesión de dueño) y un envío real con el token (no hay plantilla aprobada ni quien dispare el aviso).

## Next
Cerrada. Quedan fuera de P4: las plantillas aprobadas en Meta y la pieza del calendario, que debe llamar a `AvisosSoporteService.avisar`.
