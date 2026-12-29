# 2026-12-29 · R1 · Volver de plan y ajustes de pantalla

- Al volver del Básico a un plan completo se cancela lo atrasado (decisión de la persona responsable); compilado en sdd/specs/r1-basico.md y sdd/decisions.md.
- El barrido de etiquetas de las secuencias vuelve a leer la marca antes de buscar: el cambio de plan puede caer a mitad de la vuelta.
- Plantillas en pestaña propia, chispas en etiquetas del sistema, menú por módulos y nombre entero del plan.
- La suite completa de Playwright (6 tamaños) tarda horas en este equipo; para un cambio acotado, correr los archivos relacionados en 1366 y 375.
- Con datos acumulados en la base de pruebas fallan pruebas del chat (mensajes repetidos): usar una base recién sembrada antes de culpar al cambio.
- TaskStop sobre `next start` puede dejar vivo el proceso en el puerto: comprobarlo antes de volver a arrancar.
