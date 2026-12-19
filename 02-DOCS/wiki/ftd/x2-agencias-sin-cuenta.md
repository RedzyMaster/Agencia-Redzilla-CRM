---
author: RedzyMaster
branch: feat/x2-admin-aparte
status: in-progress
---

# X2 · Agencias sin cuenta: pantalla neutra

## Intención
Quien es de una agencia y no tiene ninguna cuenta ve una pantalla clara y sencilla, sin el 403 de `/admin/empresas`, y puede cerrar sesión o escribir a soporte.

## Alcance
- Dentro: ruta `/sin-cuenta` fuera del menú de clientes; regla de entrada (`destinoDeEntrada`); desvío de quien sin cuenta ni rol de plataforma abre cualquier ruta de la app (incluida `/admin/...` a mano).
- Fuera: panel de agencias, dirección/cookie propias del administrador, segundo factor, sesión de soporte (otras piezas del trabajo del administrador). No toca el servidor, el diseño del ingreso ni hay migración.

## Decisiones
- «Escribir a soporte» reutiliza el número de asistencia y el enlace de la pantalla «cuenta en pausa» (decidido por la persona responsable).
- El desvío de `/admin` a mano está incluido (decidido por la persona responsable).
- Quien no tiene cuentas ni agencia sigue como hoy: se cierra su sesión y ve el mensaje del ingreso.

## Lista
- [ ] Regla de entrada: de agencia sin cuenta → `/sin-cuenta` — Playwright `sin-cuenta.spec.ts` (regla).
- [ ] Pantalla neutra con título claro, sin 403 ni menú — mismo archivo.
- [ ] Cabe en 375 px y 1366 px, sin desplazamiento, botones ≥ 44 px — mismo archivo.
- [ ] «Cerrar sesión» funciona; «Escribir a soporte» abre WhatsApp — mismo archivo.
- [ ] `/admin/...` a mano lleva a la pantalla neutra sin pedir nada al administrador — mismo archivo.
- [ ] El operador sigue entrando al administrador — mismo archivo.
- [ ] Controles de la constitución limpios; capturas 375/1366.

## Evidencia
(pendiente)

## Siguiente
Escribir la pantalla y la regla; correr las pruebas.
