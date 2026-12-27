---
author: RedzyMaster
branch: feat/p3-cobro-calendario
status: in-progress
---
# P3 · Pantallas de pago y cuenta bloqueada explicadas

## Intent
El servidor ya calcula el cobro por calendario (P1), pero las pantallas siguen mostrando «Pagar $80.000» y textos del sistema de
30 días. El cliente tiene que entender cuánto paga, por qué y hasta cuándo antes de ir a Bold; ver un aviso durante la gracia
(del 1 al 5) y, bloqueado, saber qué pagar para volver.

## Scope
- Dentro: el cálculo de P1 entrega además el desglose en renglones, la explicación en palabras sencillas, la fecha «activo hasta»
  y los días de gracia que quedan; pantalla de Suscripción, aviso fijo de gracia y pantalla de cuenta bloqueada los muestran.
- Fuera: la regla de bloqueo (`planVencido`), los montos y fechas de P1, los avisos por WhatsApp (P2), el cobro automático de
  Bold, el ingreso. Sin migración.
- Regla: la pantalla no calcula nada; todo sale de `GET /billing/subscription` → `cobro`.

## Checklist
- [x] Servidor: `calcularCobro` devuelve `desglose`, `explicacion`, `motivo`, `activoHasta` y `gracia` — prueba de Vitest roja y luego verde.
- [x] Suscripción: desglose, total y «activo hasta» a la vista antes del botón; el botón dice el total real — Playwright a 375 y 1366.
- [x] Aviso fijo de gracia del 1 al 5 con los días que quedan — Playwright a 375 y 1366.
- [x] Cuenta bloqueada: cortada por falta de pago, cuánto paga ahora y que puede desconectar sus canales — Playwright a 375 y 1366.
- [x] Estándar de celular revisado punto por punto.
- [x] Controles de la constitución: lint, tipos, pruebas y compilación.

## Evidence
- Promovida a la cadena con especificación: `rsc risk` dio nivel 2 (toca el cobro). Spec: `../sdd/specs/p3-pantallas-de-pago.md`; registro completo: `../sdd/verifications/p3-pantallas-de-pago-2026-12-22.md`.
- Servidor: la prueba nueva falló 12 de 39 sin el cambio; después `vitest run` 3795/3795 en la corrida limpia (con la máquina cargada, tiempos agotados en módulos ajenos: ver el registro), `nest build` y lint sin errores.
- Pantallas: Playwright en 6 anchos, 366 pasan y 18 saltadas por diseño (ninguna de P3). Web: tipos, lint y compilación sin errores.
- Tres revisores (corrección, seguridad, pruebas): hallazgos corregidos y 8 pruebas más; ronda de cierre con 2 arreglos menores y 7 pruebas más (2 de servidor, 5 de pantalla); revisión final con 0 hallazgos importantes.
- Capturas a 375 px y 1366 px: `p3-capturas/`.
- 2026-12-27 · «Ya estás al día» (pedido por la persona responsable): prueba del servidor roja (5 fallos) y luego 46/46; registro: `../sdd/verifications/p3-pantallas-de-pago-2026-12-27.md`.

### Estándar de celular
- 375 px y 1366 px probados: sí (más 1440, 1024, 390 y 360).
- Nada se desplaza de lado: sí, medido en cada pantalla.
- Toques de 44 px: sí («Pagar», «Pagar ahora», desconectar, asistencia), medido.
- Botón principal visible con el teclado abierto: estas pantallas no tienen campos, no abren teclado. En cuenta bloqueada «Pagar» queda siempre a la vista; en Suscripción se llega bajando, después del desglose.
- Formularios en una columna y teclado correcto: no aplica, no hay campos.
- Ventanas que suben desde abajo: la de desconectar ya lo hacía y no cambió (su prueba sigue pasando).
- Nada tapa la barra de abajo ni la de escribir: sí; el aviso no sale dentro de un chat, con prueba.
- Textos que no se cortan: sí, medido en el desglose y en el aviso.
- Contraste AA: mismos colores del aviso de la prueba; no medido con herramienta. Respuesta en menos de 400 ms: medida en el botón «Pagar».
- Prueba de Playwright en celular y en escritorio: sí.

## Next
Abrir el PR con base `desarrollo`; lo fusiona la persona responsable.
