---
author: RedzyIAjuanpablo
branch: feat/j1-basico
status: ready-for-pr
---

# J1 · Ingreso (login) y registro

## Intención
Una persona nueva crea su cuenta, verifica el correo y entra sin ayuda; el ingreso solo ofrece lo que el plan Básico tiene.

## Alcance
- Dentro: ocultar «Correo», dejar el ingreso hablando solo de WhatsApp, errores claros en español, ojo para ver la contraseña, recorrido completo en 375 y 1366 px.
- Fuera: precio y prueba gratis (J4); «Continuar con Facebook» no se toca.
- Sin migración. Nada se borra: se oculta.

## Decisiones (persona responsable, 2026-12-29)
- Franja de logos, bandeja de ejemplo, frases y avisos: solo WhatsApp; «Plan Pro · $89 USD» pasa a un ejemplo en pesos y «demo» pasa a «cita».
- «API + IA» pasa a «IA», y el pie a «CRM + IA para negocios».
- El recuadro «Demo» de desarrollo se queda.

## Lista
- [x] Sin botón «Correo»; Google y Facebook en dos columnas y apilados — `ingreso-basico.spec.ts`, `login-compacto.spec.ts`.
- [x] Ingreso sin otros canales, sin «API», sin «Plan Pro» ni «demo» — `ingreso-basico.spec.ts`.
- [x] Errores en español y sin cortarse (demasiados intentos, sin conexión) — `ingreso-basico.spec.ts`.
- [x] Ojo para ver la contraseña en crear cuenta, verificar y contraseña nueva — `ingreso-basico.spec.ts`.
- [x] Recorrido con correos, Google y Facebook **simulados** — `registro.spec.ts`, `ingreso-google.spec.ts`, `ingreso-facebook.spec.ts`.
- [x] Estándar de celular revisado (ver Evidencia).
- [ ] Tanda completa de Playwright (no corrida; ver la verificación).

## Fallos que había y quedan corregidos
- Con demasiados intentos salía «ThrottlerException: Too Many Requests».
- Sin conexión salía «Failed to fetch».
- En celular «Recupera tu acceso» se abría fuera de la pantalla.
- Con el teclado abierto, «Ingresar» podía quedar fuera de la vista.

## Evidencia
Ver [la verificación](../sdd/verifications/j1-ingreso-registro-2026-12-29.md). Capturas en `j1-capturas/` (antes y después).
