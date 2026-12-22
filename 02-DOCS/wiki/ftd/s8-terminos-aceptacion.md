---
author: RedzyIAjuanpablo
branch: feat/s8-salida
status: in-progress
---

# S8 · Términos legales y aceptación al registrarse

## Intención
Antes de vender: los términos dicen precio, cobro, gracia, corte, cancelación y destino de los datos; nadie crea su acceso sin aceptarlos, y queda guardado quién, cuándo y qué versión.

## Alcance
- Dentro: textos de `/terminos` y `/privacidad` (borrador hasta revisión); casilla obligatoria en registro por correo, Google, Facebook y en la invitación de un dueño; guardar la aceptación (migración).
- Fuera: asesores invitados, cuentas que ya existen, botón de cancelar y borrado automático de datos. El diseño del ingreso no cambia.

## Decisiones (de la persona responsable, 2026-12-22)
- El borrador lo redacta la IA; la aprobación legal final es de la persona responsable.
- Precio final $80.000 al mes, 5 días de prueba, mes calendario, primer pago proporcional, enlace de Bold de un solo uso, sin cobro automático; aviso de 30 días si cambia el precio.
- Gracia del 1 al 5, corte el día 6 a las 00:00 (Colombia); la prueba no tiene gracia; los meses bloqueados no se cobran como deuda.
- Cancelar es no pagar (o pedir el cierre); sin devolución parcial, salvo obligación legal o cobro equivocado.
- Los datos no se borran solos; borrado a pedido en máximo 15 días hábiles, con copia de contactos antes si la piden.
- Contacto: WhatsApp de asistencia («Ayuda») y gerencia@agenciaredzilla.com; el borrado se pide por correo.
- Aceptan: quien se registra (3 caminos) y el dueño que entra por invitación.
- El párrafo de avisos de cobro por WhatsApp se quita: esos avisos aún no están en `desarrollo`.

## Lista
- [x] Términos y privacidad con el texto decidido, aprobados el 2026-12-22, sin aviso de borrador (375 y 1366 px).
- [x] Migración aprobada por la persona responsable (2026-12-22).
- [x] El servidor rechaza crear acceso sin aceptar y guarda quién, cuándo y versión (4 caminos).
- [x] Casilla obligatoria en las 4 pantallas, ≥ 44 px, sin desplazamiento lateral. La frase quedó «Acepto los términos y la privacidad» para que quepa en un renglón.
- [ ] Controles de la constitución limpios; capturas antes y después; PR a `desarrollo`.

## Evidencia
- `terminos.spec.ts` y `privacidad-mapas.spec.ts`: antes del cambio fallaban 4 de 6 en `terminos.spec.ts`; después, 8 de 8 en 1366 y 375 px.

## Siguiente
Playwright completo hecho: sin fallos de S8. El texto ya está aprobado; la persona responsable fusiona. Detalle: `sdd/verifications/s8-terminos-aceptacion-2026-12-22.md`.
