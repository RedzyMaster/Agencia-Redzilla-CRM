---
type: worklog
title: Ingreso con código al correo, paso 1
timestamp: 2027-01-01T22:00:00Z
---

- Entrar, aceptar invitación y registrarse con un código de 6 números; la contraseña queda de respaldo.
- La revisión encontró: el registro delataba si un correo tenía cuenta, y el tope diario compartido dejaba sin invitación a quien atacaran. Corregidos.
- Tropiezo: las pruebas de punta a punta completas necesitan `ENABLE_DEV_TOOLS`, `ALLOW_UNSIGNED_WEBHOOKS`, `BOLD_SANDBOX` y una base sin usar; Google falso pide el identificador `cliente-de-prueba.apps.googleusercontent.com`.
- Pendiente: paso 2 (quitar la contraseña) cuando se haya probado en producción.
