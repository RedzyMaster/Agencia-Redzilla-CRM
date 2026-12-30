---
type: worklog
title: Perfil, Suscripción y Centro de ayuda
timestamp: 2026-12-30
---

# Perfil, Suscripción y Centro de ayuda

- Rama `feat/cuenta-y-ayuda`. Spec `wiki/sdd/specs/cuenta-y-ayuda.md`; maqueta `raw/maquetas/cuenta/`.
- La persona aprobó la maqueta y pidió además «Centro de ayuda» antes de «Soporte» en el menú.
- El botón «Pagar» quedó bajo el detalle del cobro y no en el bloque de arriba como en la maqueta: la regla P3 pide ver el detalle antes de pagar.
- Cerrar otras sesiones: las llaves se borran (revocarlas haría que la cerrada, al renovarse, cerrara también la propia).
- Revisión (correctness, security, tests): los avisos al celular y el tiempo real seguían llegando a los aparatos cerrados; corregido. Huecos de pruebas, corregidos.
- Límite conocido: un aparato cerrado conserva su acceso hasta que vence (unos 15 minutos). En ese rato, un programa hecho a propósito podría reabrir el tiempo real o volver a pedir avisos, y le durarían más. Cerrarlo del todo pide una marca de sesión que se revise al conectar; queda anotado.
- Las otras pestañas de este navegador se reconectan solas tras el corte.
- Pruebas de pantalla: calendario e ingreso con Google fallan sin sus variables de prueba; con ellas pasan.
