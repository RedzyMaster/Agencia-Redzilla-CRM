---
type: spec
title: Spec — J1 · Ingreso (login) y registro
description: Qué debe poder hacer una persona al entrar y registrarse en el plan Básico, y qué se oculta.
tags: [sdd, spec, ingreso]
timestamp: 2026-12-29T17:00:00Z
topic: sdd
slug: j1-ingreso-registro
status: approved
branch: feat/j1-basico
---

# Spec — J1 · Ingreso (login) y registro

> Escrita a partir del encargo y las respuestas de la persona responsable (2026-12-29), después de programar. Aprobada por la persona responsable el 2026-12-29.

## Qué puede hacer la persona
Crear su cuenta, verificar el correo, entrar, reenviar el correo, recuperar la contraseña y entrar con Google o con Facebook.

## Qué resultado obtiene
Entra sin ayuda. No ve el botón «Correo», otros canales ni «Plan Pro». El ingreso se ve como antes salvo lo pedido.

## Qué debe respetar
- Mismo diseño y animaciones; cambios mínimos.
- Ocultar, no borrar. «Continuar con Facebook» se queda.
- El registro no confirma si un correo ya existe.
- Estándar de celular de la etapa 01 (375 y 1366 px).
- Sin migración; el backend no cambia.

## Cómo lo demuestra
- `ingreso-basico.spec.ts`, `login-compacto.spec.ts`: sin «Correo», solo WhatsApp, sin «API», «Plan Pro» ni «demo»; errores en español; ojo de contraseña; «Ingresar» y «Recupera tu acceso» a la vista en celular.
- `registro.spec.ts`: crear, reenviar, verificar, recuperar y enlace vencido.
- `ingreso-google.spec.ts`, `ingreso-facebook.spec.ts`: entrar y permiso negado, con proveedores simulados.
- Capturas antes y después en `../../ftd/j1-capturas/`.

## Fuera de alcance
Precio y prueba gratis (J4), envío de correos en producción sin permiso, cambios en la autenticación del servidor.
