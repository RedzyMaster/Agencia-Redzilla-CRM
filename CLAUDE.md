# Redzilla CRM

## Git (obligatorio)

- Todo el trabajo se integra en `desarrollo`. Las ramas de trabajo salen de `origin/desarrollo` actualizado y vuelven a `desarrollo` por pull request.
- `desarrollo` es producción: Dokploy despliega esa rama. Cómo se despliega y qué variables lleva: `deploy/README.md` (sección «Qué rama es producción»).
- `main` no se despliega. No se hace commit, merge ni push a `main` salvo que la persona responsable lo pida expresamente.
- Al dar el texto o el enlace de una PR, indicar siempre: base `desarrollo`.
- Commits con gitmoji, sin firma ni pie de IA.
- Antes de la PR pasan limpios los controles de la constitución.

## Dónde mirar

- Reglas del proyecto: `02-DOCS/wiki/sdd/constitution.md`.
- Cómo se revisa un cambio: `REVIEW.md`.
- Arquitectura: `docs/arquitectura.md`. Despliegue: `deploy/README.md`.
- La persona responsable habla español y no es técnica: explicar sencillo.
