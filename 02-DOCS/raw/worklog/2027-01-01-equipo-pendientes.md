---
type: worklog
title: Equipo — volver visible y enlace de invitación copiable
timestamp: 2027-01-01T23:25:00Z
---

- La ficha de un miembro tiene el botón «Todos los miembros» bien visible.
- `POST /members/invite` devuelve el enlace también cuando se envía por correo. Decisión: es seguro porque aceptar exige el código enviado al correo invitado.
- `ajustes-equipo.e2e-spec.ts` esperaba entrar con contraseña; desde el ingreso con código usa el código y la sesión que da la aceptación.
- Pendiente: botones de Google y Facebook en la página de invitación.
