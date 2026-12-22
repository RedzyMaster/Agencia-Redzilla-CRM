# 2026-12-21 · P4 · Avisos de WhatsApp desde el número de soporte

Rama `feat/p4-cobro-calendario`, PR con base `desarrollo` (sin fusionar).

- Servicio que envía plantillas desde el número de soporte (datos en variables del servidor), registro `AvisoSoporte` con restricción única, reintentos con espera y límite de velocidad.
- Campo `User.whatsapp`: se pide en la bienvenida y se edita en Perfil. «Empresas» avisa de las cuentas sin número.
- Migración `20270107090000_p4_avisos_soporte` aprobada por la persona responsable.
- Lección: las pruebas de pantalla contra el servidor de desarrollo (`next dev`) dan tiempo agotado por lentitud; se usó la versión compilada (`next build` + `next start`) con `API_URL`, `NEXT_PUBLIC_SOPORTE_WHATSAPP` y `NEXT_PUBLIC_LLAMADA_URL` puestas al compilar.
- Lección: los tests de medidas deben esperar a que termine la animación de la hoja.
- Pendiente de otra pieza: quien dispare los avisos del calendario debe llamar a `AvisosSoporteService.avisar`.
