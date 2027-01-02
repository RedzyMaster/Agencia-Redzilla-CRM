---
type: ftd
title: Equipo y perfil — ajustes pedidos el 2027-01-01
status: in_progress
timestamp: 2027-01-01
---

# Equipo y perfil: miembros, gerente, fotos, avisos y celular

## Pedido
Quitar la flecha de las pestañas; solo administrador o gerente invitan; foto de Gmail o Facebook; avisos del celular en el perfil; historial con scroll; vista de celular cuidada; «Miembros» en vez de «Personas»; canales por miembro; invitación por enlace con Facebook, Gmail o correo y código.

## En esta parte
- [x] Sin flecha en las pestañas de Ajustes y de la cuenta.
- [x] «Miembros», «Buscar miembros» y filtros en masculino.
- [x] El gerente invita solo asesores y cancela solo sus invitaciones. El rol Personalizado con «Invitar personas» sigue igual.
- [x] Foto de Facebook si la persona no tiene una (Google ya la traía).
- [x] «Avisos en tu celular» en el Perfil.
- [x] Historial de la ficha con scroll.

## Partes siguientes
- [ ] Invitación por enlace (el código al correo se hace en `feat/ingreso-con-codigo`).
- [ ] Canales permitidos por miembro (no existe hoy).

## Evidencia (2027-01-01, sobre fe98e8dd más esta rama)
- Servidor: 81 pruebas de integración (equipo, roles, Facebook, equipos, foto) y 69 unitarias de usuarios y Facebook.
- Pantalla: 155 pruebas en los seis anchos; `foto-perfil` falló una vez («Response has been disposed») y pasó al repetirla.
- Tipos sin errores; lint sin errores (2 avisos que ya estaban). `tsc` del servidor ya tenía errores en otras pruebas en `desarrollo`.
- Capturas a 360, 390 y 1440 px sin desplazamiento horizontal de la página.
- Seguridad: cambia quién puede invitar (gerente); cubierto por prueba. La foto de Facebook solo se baja de sus servidores por https.

**No comprobado:** Facebook real, un celular real, que producción tenga las claves de avisos (sin ellas la tarjeta lo dice) y revisor aparte.
**Cómo volver atrás:** revertir el merge; no hay migraciones.

## Ajustes sobre lo entregado (rama `feat/equipo-pendientes`)
- [x] En la ficha, «Todos los miembros» se ve como botón (ancho completo en celular).
- [x] Al invitar o reenviar, el enlace queda a la vista para copiarlo aunque también salga por correo. Para entrar sigue haciendo falta el código que llega al correo invitado.
- [x] Unirse con Google o Facebook desde la invitación (rama `feat/invitacion-google-facebook`, spec `sdd/specs/invitacion-google-facebook.md`).

Evidencia: servidor 5958 unitarias y 68 de integración (registro, equipo, rol personalizado, foto, difusiones); pantalla 66 de `ajustes-equipo` en los seis anchos y captura a 360 px. La prueba «canales por miembro» fallaba al juntarse canales con ingreso con código; se puso al día. No comprobado: celular real y producción.
**Cómo volver atrás:** revertir el merge; no hay migraciones.
