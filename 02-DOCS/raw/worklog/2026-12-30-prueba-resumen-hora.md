# 2026-12-30 — Prueba del Resumen que fallaba según la hora

- Qué pasaba: «un contacto anterior al rango no sale como nuevo» fallaba entre las 15:00 y las 24:00 UTC. La cuenta de la prueba usa Tokio y el margen de un día no alcanzaba. El programa estaba bien.
- Arreglo: el rango empieza un miércoles fijo y el contacto se crea una hora antes, en la misma semana.
- Evidencia: fallaba antes; 15/15 después; con la regla quitada del servicio a propósito, vuelve a fallar. Unitarias 5604 de 5605 en una pasada; la que falló (import-reader, difusiones, ajena) pasa sola (110/110).
- Revisión: nivel 1, un revisor; su único hallazgo quedó corregido.
