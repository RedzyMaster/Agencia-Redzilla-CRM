---
author: RedzyIAjuanpablo
branch: feat/j3-basico
status: in-progress
---

# J3 · Asignación automática de chats

## Intent
Que los chats se repartan parejo entre quienes pueden atender, y que quede claro qué pasó cuando no hay nadie.

## Decisiones
Ver `../sdd/decisions.md`, 2026-12-29 (J3).

## Scope
Dentro: quién recibe, notas del chat, estado «Ocupado», explicación de la regla en «Tiempos de respuesta».
Fuera: cambiar tiempos guardados, asignar al llegar el mensaje, base de datos.

## Checklist
- [x] Reparto parejo, equipo vacío, nadie disponible, notas y seguimiento — `backend/test/reparto-chats.e2e-spec.ts`
- [x] «Ocupado» sobrevive a conectar y desconectar — `realtime.gateway.ocupado.spec.ts`
- [x] Botón «Ocupado» a 375 y 1366 px — `frontend/e2e/ocupado.spec.ts`
- [x] Regla explicada en «Tiempos de respuesta» — mismo archivo
- [x] Aviso de chat asignado — `push.listener.spec.ts` (sin probar en un teléfono real)
- [x] Controles (ver `../sdd/verifications/j3-asignacion-de-chats-2026-12-29.md`) y PR a `desarrollo`

## Evidence
- Antes del cambio: 6 de 10 casos del reparto fallaban; la entrega pareja y «ocupado/desconectado no reciben» ya pasaban.
- Después: 10 de 10. Pantalla: 16 de 16 (`ocupado` y `tiempos-de-respuesta`, 1366 y 375).
- `silenciar-favoritos` (tono, 1366 px): 3 casos fallan al hacer clic en `main`; dos se repitieron sin estos cambios y fallan igual.
- Capturas en `j3-capturas/`.

## Next
Revisión y fusión del PR por la persona responsable.
