---
type: worklog
title: Ingreso sin contraseña, paso 2
timestamp: 2027-01-01T23:50:00Z
---

- La app de clientes deja de usar contraseña; vuelve con `PASSWORD_LOGIN=true` o sin correo en el servidor.
- El código de ingreso queda atado a una llave del navegador; topes por conexión (IPv6 por red /64) y por correo.
- La revisión encontró: el aviso «ya tienes cuenta» sin tope, la llave se perdía al recargar, IPv6. Corregidos.
- Tropiezo: las pruebas de punta a punta usan `PASSWORD_LOGIN=true`; lo de producción se prueba apagándola.
