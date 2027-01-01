# Harness decisions

- Accepted plan `7a210810b92673fb131915bfe0889e656b8244e08ab0a94620be15fb07d948c1`.
- Project kind: software.
- SDD: selected.
- 2026-12-02 · Meta: las pruebas usan una app propia («Redzy CRM»), el número de prueba de Meta y un usuario del sistema separado (`redzy-crm-pruebas`). No se toca el usuario «Redzy» ni los activos de clientes. Detalle: `../ftd/conexion-meta.md`.
- 2026-12-03 · Plantillas de Meta en dos partes: primero traer y enviar; crear, editar y borrar después. Solo propietario o administrador actualiza la lista. Detalle: `../sdd/specs/plantillas-meta.md`.
- 2026-12-04 · Meta: el ID que Redzy necesita en el canal es el de la **cuenta de mensajes**, no el de la cuenta de WhatsApp. Detalle: `../ftd/canal-editar-cuenta.md`.
- 2026-12-04 · Plantillas, parte 2: permiso persona por persona; incluye imagen, video y documento; el estado se ve solo con «Actualizar plantillas». Detalle: `../sdd/specs/plantillas-gestion.md`.
- 2026-12-06 · Difusiones v2, archivo: una carga sin confirmar se puede descartar (DELETE); la confirmación se hace en fila de 3 a la vez y no es «todo o nada», es repetible sin duplicar. Detalle: `../sdd/progress/difusiones.md`.
- 2026-12-06 · Difusiones v2, archivo (cierre): M18 se queda como está; cargas sin confirmar vencen a las 24 h; fila de confirmaciones 3 en total y 2 por cuenta. Detalle: `../sdd/decisions.md` y `../sdd/progress/difusiones.md`.
- 2026-12-13 · Pruebas de pantalla: se corren por tandas (la sesión dura 15 minutos) y un fallo ajeno se confirma contra `desarrollo`. Detalle: `../ftd/c3-primer-contacto.md`.
- 2026-12-31 · Equipo: solo recibe chats quien está activo y no es observador; gerente y asesor tienen plantillas y difusiones por defecto. Detalle: `../sdd/specs/equipo-reparto-seguro.md`.
- 2026-12-31 · IA: un correo que un cliente solo escribe en un chat no sirve por sí solo para unir contactos; junto a un teléfono queda como sugerencia de unión para una persona. Detalle: `../sdd/specs/ia-entiende-y-actua.md`.
- 2026-12-31 · Equipo: el registro de conexiones se escribe en el tiempo real (entrar y salir). El nombre de una persona lo cambia otro solo si no está en otra cuenta, agencia ni plataforma. Detalle: `../sdd/specs/equipo-ficha-asesor.md`.

- 2026-12-31 · Reparto por cuenta (`Account.routingRules`). Con «el primero que responde» el asesor ve además los chats sin responsable que esperan a una persona; quien está fuera del reparto no.
- 2026-12-31 · Equipos: un chat tiene equipo por su canal o porque lo pasan (`Conversation.teamId`); los chats sin equipo cuentan para el equipo de quien los atiende. Un canal es de un solo equipo. Las rutas viven en el módulo de reparto.
- 2026-12-31 · Rol «Personalizado»: es un asesor (`role = ADVISOR`) con interruptores y alcance propios (`Membership.permisos`), no un rol nuevo. Nunca puede cambiar permisos. Si se revierte el código, esas personas quedan como asesores normales.

- 2027-01-01 · El historial guarda el nombre de los contactos eliminados (hasta 50) y quien no ve todos los contactos no lo recibe. El ingreso sin contraseña (código al correo) queda pendiente. [[equipo-ficha-historial]]
